import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { db } from "@/lib/supabase";

import { vandaag } from "./afspraak";
import {
  AGENDANAAM,
  AGENDA_TERUG,
  BEREIK_AGENDA,
  BEREIK_BEZET,
  KLUIS_GOOGLECLIENT,
  TIJDZONE,
  alsAfspraak,
  gegevenBereik,
  hoortInAgenda,
  kluisnaamVoor,
  leesBezet,
  leesToestemming,
  planRonde,
  type Afspraak,
  type Agendaitem,
  type Bezet,
} from "./agenda";
import { GEHEUGEN } from "./geheugen";
import { lijstKaarten } from "./geheugen-opslag";
import { bewaarGeheim, leesGeheim, wisGeheim } from "./kluis";
import { lijstDragers, lijstPersonen } from "./opslag";
import { plus } from "./signalen";
import { dragerVan } from "./week";

/**
 * De koppeling met Google Agenda: de toestemming vragen en bewaren, de agenda
 * "Gezin" bijhouden, en vragen wanneer iemand bezet is. Elke oproep naar
 * Google staat hier, in vaste code.
 */

// Enkel voor een proefopstelling wijken deze af van de echte adressen van Google.
const PROEF = (process.env.GOOGLE_PROEF_URL ?? "").trim().replace(/\/+$/, "");
const TOESTEMMING = PROEF ? `${PROEF}/auth` : "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = PROEF ? `${PROEF}/token` : "https://oauth2.googleapis.com/token";
const INTREKKEN = PROEF ? `${PROEF}/revoke` : "https://oauth2.googleapis.com/revoke";
const API = PROEF ? `${PROEF}/calendar/v3` : "https://www.googleapis.com/calendar/v3";

const boodschap = (fout: unknown) => (fout instanceof Error ? fout.message : String(fout));

/* ------------------------------------------------------------------ */
/* De client                                                           */
/* ------------------------------------------------------------------ */

interface Client {
  id: string;
  geheim: string;
}

/** Waarmee de app zich bij Google bekendmaakt: wat in de kluis staat, anders de client van het aanmelden. */
async function client(): Promise<Client | null> {
  const bewaard = await leesGeheim(KLUIS_GOOGLECLIENT);
  if (bewaard) {
    try {
      const ruw = JSON.parse(bewaard) as { id?: unknown; geheim?: unknown };
      if (typeof ruw.id === "string" && typeof ruw.geheim === "string" && ruw.id && ruw.geheim) return { id: ruw.id, geheim: ruw.geheim };
    } catch {
      // Onleesbaar: val terug op de omgeving.
    }
  }
  const id = process.env.AUTH_GOOGLE_ID?.trim();
  const geheim = process.env.AUTH_GOOGLE_SECRET?.trim();
  return id && geheim ? { id, geheim } : null;
}

/** Het adres waar Google naartoe terugkeert; null als de app geen vast adres heeft. */
export function terugadres(): string | null {
  const basis = (process.env.AUTH_URL ?? "").trim().replace(/\/+$/, "");
  return /^https?:\/\//.test(basis) ? `${basis}${AGENDA_TERUG}` : null;
}

export async function koppelenKan(): Promise<boolean> {
  return (await client()) !== null && terugadres() !== null;
}

/* ------------------------------------------------------------------ */
/* De toestemming                                                      */
/* ------------------------------------------------------------------ */

export interface Aanvraag {
  /** Waar de browser naartoe moet. */
  adres: string;
  /** Wat de hub moet onthouden tot Google terugkeert. */
  staat: string;
  controle: string;
}

/**
 * Bereidt de vraag om toestemming voor. De hub vraagt enkel: een eigen agenda
 * maken en beheren, en (als die persoon dat wil) zien wanneer die bezet is.
 */
export async function maakAanvraag(wat: { bezet: boolean; adres: string }): Promise<Aanvraag> {
  const wie = await client();
  const terug = terugadres();
  if (!wie || !terug) throw new Error("Koppelen met Google is op de server nog niet ingesteld.");
  const staat = randomBytes(24).toString("base64url");
  const controle = randomBytes(48).toString("base64url");
  const vraag = new URLSearchParams({
    client_id: wie.id,
    redirect_uri: terug,
    response_type: "code",
    scope: ["openid", "email", BEREIK_AGENDA, ...(wat.bezet ? [BEREIK_BEZET] : [])].join(" "),
    access_type: "offline",
    // Altijd het scherm tonen: enkel dan geeft Google een blijvende toestemming terug.
    prompt: "consent",
    include_granted_scopes: "false",
    state: staat,
    code_challenge: createHash("sha256").update(controle).digest("base64url"),
    code_challenge_method: "S256",
    login_hint: wat.adres,
  });
  return { adres: `${TOESTEMMING}?${vraag.toString()}`, staat, controle };
}

interface Tokenantwoord {
  access_token?: string;
  refresh_token?: string;
  scope?: string;
  id_token?: string;
  error?: string;
}

async function vraagToken(velden: Record<string, string>): Promise<Tokenantwoord> {
  const wie = await client();
  if (!wie) throw new Error("Koppelen met Google is op de server nog niet ingesteld.");
  const antwoord = await fetch(TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: wie.id, client_secret: wie.geheim, ...velden }),
    signal: AbortSignal.timeout(20_000),
  });
  const ruw = (await antwoord.json().catch(() => ({}))) as Tokenantwoord;
  if (!antwoord.ok && !ruw.error) throw new Error(`Google antwoordde niet zoals verwacht (${antwoord.status}).`);
  return ruw;
}

/** Het adres uit het bewijs van aanmelding dat Google meestuurt. Het komt rechtstreeks van Google; niemand anders kon het aanraken. */
function adresUit(idToken: string | undefined): string {
  try {
    const inhoud = JSON.parse(Buffer.from((idToken ?? "").split(".")[1] ?? "", "base64url").toString("utf8")) as { email?: unknown };
    return typeof inhoud.email === "string" ? inhoud.email.slice(0, 320) : "";
  } catch {
    return "";
  }
}

/**
 * Rondt het koppelen af met de code die Google teruggaf: wisselt ze om voor
 * een blijvende toestemming, bewaart die versleuteld in de kluis, en noteert
 * de koppeling. Geeft terug wat die persoon echt toeliet.
 */
export async function rondKoppelenAf(persoonId: string, code: string, controle: string, door: string): Promise<{ bezet: boolean; account: string }> {
  const terug = terugadres();
  if (!terug) throw new Error("Koppelen met Google is op de server nog niet ingesteld.");
  const tokens = await vraagToken({ grant_type: "authorization_code", code, code_verifier: controle, redirect_uri: terug });
  if (tokens.error || !tokens.access_token) throw new Error("Google gaf geen toestemming terug. Probeer het opnieuw.");
  const bereik = gegevenBereik(tokens.scope);
  if (!bereik.agenda) {
    await trekIn(tokens.refresh_token ?? tokens.access_token);
    throw new Error("Zonder de toestemming om een agenda te maken kan de hub niets doen. Laat dat vakje aangevinkt bij Google.");
  }
  if (!tokens.refresh_token) throw new Error("Google gaf geen blijvende toestemming. Probeer het opnieuw.");
  const account = adresUit(tokens.id_token);
  await bewaarGeheim(kluisnaamVoor(persoonId), JSON.stringify({ vernieuw: tokens.refresh_token }), { zichtbaar: account, door });
  const { error } = await db()
    .from("gezin_koppelingen")
    .upsert({ persoon_id: persoonId, account, leest_bezet: bereik.bezet, staat: "actief", laatste_fout: null, updated_at: new Date().toISOString() }, { onConflict: "persoon_id" });
  if (error) throw new Error(`De koppeling bewaren mislukt: ${error.message}`);
  return { bezet: bereik.bezet, account };
}

async function trekIn(token: string): Promise<void> {
  await fetch(INTREKKEN, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }), signal: AbortSignal.timeout(15_000) }).catch(() => undefined);
}

class Verlopen extends Error {}

/** Een toegang van een uur voor deze persoon. Weigert Google de toestemming, dan staat de koppeling daarna op verlopen. */
async function toegang(persoonId: string): Promise<string> {
  const toestemming = leesToestemming(await leesGeheim(kluisnaamVoor(persoonId)));
  if (!toestemming) {
    await zetStaat(persoonId, "verlopen", "De toestemming is niet meer te lezen. Koppel opnieuw.");
    throw new Verlopen("De toestemming is niet meer te lezen.");
  }
  const tokens = await vraagToken({ grant_type: "refresh_token", refresh_token: toestemming.vernieuw });
  if (tokens.error === "invalid_grant") {
    await zetStaat(persoonId, "verlopen", "Google aanvaardt de toestemming niet meer. Koppel opnieuw.");
    throw new Verlopen("Google aanvaardt de toestemming niet meer.");
  }
  if (tokens.error || !tokens.access_token) throw new Error("Google gaf geen toegang. De hub probeert het straks opnieuw.");
  return tokens.access_token;
}

async function zetStaat(persoonId: string, staat: "actief" | "verlopen", fout: string | null): Promise<void> {
  const { error } = await db().from("gezin_koppelingen").update({ staat, laatste_fout: fout?.slice(0, 300) ?? null, updated_at: new Date().toISOString() }).eq("persoon_id", persoonId);
  if (error) console.error("Gezin: de staat van een koppeling bewaren mislukt:", error.message);
}

/* ------------------------------------------------------------------ */
/* Koppelingen                                                         */
/* ------------------------------------------------------------------ */

export interface Koppeling {
  persoon_id: string;
  account: string;
  agenda_id: string | null;
  leest_bezet: boolean;
  staat: "actief" | "verlopen";
  laatste_ronde: string | null;
  laatste_fout: string | null;
  wacht: number;
  created_at: string;
}

const VELDEN = "persoon_id, account, agenda_id, leest_bezet, staat, laatste_ronde, laatste_fout, wacht, created_at";

export async function lijstKoppelingen(): Promise<Koppeling[]> {
  const { data, error } = await db().from("gezin_koppelingen").select(VELDEN).order("created_at");
  if (error) throw new Error(`De koppelingen lezen mislukt: ${error.message}`);
  return (data ?? []) as Koppeling[];
}

export async function zoekKoppeling(persoonId: string): Promise<Koppeling | null> {
  const { data, error } = await db().from("gezin_koppelingen").select(VELDEN).eq("persoon_id", persoonId).maybeSingle();
  if (error) throw new Error(`De koppeling lezen mislukt: ${error.message}`);
  return (data as Koppeling | null) ?? null;
}

export async function telAgendaitems(persoonId: string): Promise<number> {
  const { count, error } = await db().from("gezin_agenda_items").select("kaart_id", { count: "exact", head: true }).eq("persoon_id", persoonId);
  if (error) throw new Error(`De afspraken tellen mislukt: ${error.message}`);
  return count ?? 0;
}

/**
 * Maakt de koppeling los: trekt de toestemming in bij Google en wist alles wat
 * de hub erover bijhield. Met `agendaWeg` verdwijnt ook de agenda "Gezin" uit
 * dat Google-account; anders blijft ze daar staan, zoals ze was.
 */
export async function ontkoppel(persoonId: string, agendaWeg: boolean): Promise<{ agendaGewist: boolean }> {
  let agendaGewist = false;
  const koppeling = await zoekKoppeling(persoonId);
  const toestemming = leesToestemming(await leesGeheim(kluisnaamVoor(persoonId)));
  if (toestemming) {
    if (agendaWeg && koppeling?.agenda_id) {
      try {
        const token = await toegang(persoonId);
        const antwoord = await fetch(`${API}/calendars/${encodeURIComponent(koppeling.agenda_id)}`, { method: "DELETE", headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
        agendaGewist = antwoord.status < 300 || weg(antwoord.status);
      } catch (fout) {
        console.error("Gezin: de agenda bij Google wissen mislukt:", boodschap(fout));
      }
    }
    await trekIn(toestemming.vernieuw);
  }
  await wisGeheim(kluisnaamVoor(persoonId));
  const { error } = await db().from("gezin_koppelingen").delete().eq("persoon_id", persoonId);
  if (error) throw new Error(`De koppeling wissen mislukt: ${error.message}`);
  return { agendaGewist };
}

/* ------------------------------------------------------------------ */
/* De ronde                                                            */
/* ------------------------------------------------------------------ */

async function google(token: string, methode: string, pad: string, inhoud?: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  const antwoord = await fetch(`${API}${pad}`, {
    method: methode,
    headers: { authorization: `Bearer ${token}`, ...(inhoud ? { "content-type": "application/json" } : {}) },
    ...(inhoud ? { body: JSON.stringify(inhoud) } : {}),
    signal: AbortSignal.timeout(20_000),
  });
  const json = antwoord.status === 204 ? {} : ((await antwoord.json().catch(() => ({}))) as Record<string, unknown>);
  return { status: antwoord.status, json };
}

const weg = (status: number) => status === 404 || status === 410;

/** Van elke kaart die niet meer geldt: welke kaart het overnam, als er een is. */
async function opvolgers(ids: string[]): Promise<Map<string, string>> {
  const uit = new Map<string, string>();
  let zoek = new Map(ids.map((id) => [id, id]));
  for (let stap = 0; stap < 20 && zoek.size > 0; stap += 1) {
    const { data, error } = await db().from("gezin_kaarten").select("id, opgevolgd_door").in("id", [...zoek.keys()]);
    if (error) throw new Error(`De kaarten lezen mislukt: ${error.message}`);
    const volgende = new Map<string, string>();
    for (const rij of (data ?? []) as { id: string; opgevolgd_door: string | null }[]) {
      const begin = zoek.get(rij.id)!;
      if (!rij.opgevolgd_door) continue;
      uit.set(begin, rij.opgevolgd_door);
      volgende.set(rij.opgevolgd_door, begin);
    }
    zoek = volgende;
  }
  return uit;
}

export interface Rondeverslag {
  gemaakt: number;
  gewijzigd: number;
  gewist: number;
  wacht: number;
  fout: string | null;
}

/**
 * Zet de agenda "Gezin" van één persoon gelijk met wat de hub weet: de
 * gebeurtenissen en ritmes die die persoon mag zien. Wat "enkel voor mij" is
 * van een ander, komt er dus nooit in. Gooit nooit; wat misgaat staat daarna
 * bij de koppeling.
 */
export async function rondeVoor(persoonId: string): Promise<Rondeverslag> {
  const verslag: Rondeverslag = { gemaakt: 0, gewijzigd: 0, gewist: 0, wacht: 0, fout: null };
  try {
    const koppeling = await zoekKoppeling(persoonId);
    if (!koppeling || koppeling.staat !== "actief") return verslag;
    const token = await toegang(persoonId);

    let agendaId = koppeling.agenda_id;
    if (!agendaId) {
      const gemaakt = await google(token, "POST", "/calendars", { summary: AGENDANAAM, timeZone: TIJDZONE, description: "De afspraken van het gezin, bijgehouden door de hub. Wijzigen doe je in de hub: wat je hier verandert, neemt de hub niet over." });
      if (gemaakt.status >= 300 || typeof gemaakt.json.id !== "string") throw new Error(`De agenda maken bij Google mislukt (${gemaakt.status}).`);
      agendaId = gemaakt.json.id;
      // Een nieuwe agenda is leeg: wat de hub over een vorige onthield, klopt niet meer.
      await db().from("gezin_agenda_items").delete().eq("persoon_id", persoonId);
      const bewaard = await db().from("gezin_koppelingen").update({ agenda_id: agendaId }).eq("persoon_id", persoonId);
      if (bewaard.error) throw new Error(`De agenda noteren mislukt: ${bewaard.error.message}`);
    }

    const dag = vandaag();
    const [kaarten, dragers, personen, bestaand] = await Promise.all([lijstKaarten(persoonId), lijstDragers(), lijstPersonen(), db().from("gezin_agenda_items").select("kaart_id, event_id, afdruk").eq("persoon_id", persoonId)]);
    if (bestaand.error) throw new Error(`De afspraken lezen mislukt: ${bestaand.error.message}`);
    const items = (bestaand.data ?? []) as Agendaitem[];
    const basis = (process.env.AUTH_URL ?? "").trim().replace(/\/+$/, "");
    const gewenst = kaarten
      .filter((kaart) => hoortInAgenda(kaart, dag))
      .map((kaart) => ({ kaartId: kaart.id, afspraak: alsAfspraak(kaart, dragerVan(kaart, kaart.wanneer! >= dag ? kaart.wanneer! : dag, dragers, personen).naam, `${basis}${GEHEUGEN}/kaart/${kaart.id}`) }));
    const wil = new Set(gewenst.map((rij) => rij.kaartId));
    const plan = planRonde(gewenst, items, await opvolgers(items.filter((item) => !wil.has(item.kaart_id)).map((item) => item.kaart_id)));
    verslag.wacht = plan.rest;

    const pad = `/calendars/${encodeURIComponent(agendaId)}/events`;
    const noteer = async (kaartId: string, eventId: string, afdruk: string) => {
      const { error } = await db().from("gezin_agenda_items").upsert({ persoon_id: persoonId, kaart_id: kaartId, event_id: eventId, afdruk, updated_at: new Date().toISOString() }, { onConflict: "persoon_id,kaart_id" });
      if (error) throw new Error(`Een afspraak noteren mislukt: ${error.message}`);
    };
    const vergeet = async (kaartId: string) => {
      const { error } = await db().from("gezin_agenda_items").delete().eq("persoon_id", persoonId).eq("kaart_id", kaartId);
      if (error) throw new Error(`Een afspraak vergeten mislukt: ${error.message}`);
    };
    const maak = async (kaartId: string, afspraak: Afspraak, afdruk: string) => {
      const antwoord = await google(token, "POST", pad, afspraak);
      if (weg(antwoord.status)) throw new AgendaWeg();
      if (antwoord.status >= 300 || typeof antwoord.json.id !== "string") throw new Error(`Een afspraak maken bij Google mislukt (${antwoord.status}).`);
      await noteer(kaartId, antwoord.json.id, afdruk);
    };

    for (const stap of plan.stappen) {
      if (stap.wat === "wis") {
        const antwoord = await google(token, "DELETE", `${pad}/${encodeURIComponent(stap.eventId)}`);
        if (antwoord.status >= 300 && !weg(antwoord.status)) throw new Error(`Een afspraak wissen bij Google mislukt (${antwoord.status}).`);
        await vergeet(stap.kaartId);
        verslag.gewist += 1;
      } else if (stap.wat === "wijzig") {
        const antwoord = await google(token, "PUT", `${pad}/${encodeURIComponent(stap.eventId)}`, stap.afspraak);
        if (stap.vanKaartId !== stap.kaartId) await vergeet(stap.vanKaartId);
        // Iemand wiste de afspraak in Google: de hub zet ze terug.
        if (weg(antwoord.status)) await maak(stap.kaartId, stap.afspraak, stap.afdruk);
        else if (antwoord.status >= 300) throw new Error(`Een afspraak wijzigen bij Google mislukt (${antwoord.status}).`);
        else await noteer(stap.kaartId, stap.eventId, stap.afdruk);
        verslag.gewijzigd += 1;
      } else {
        await maak(stap.kaartId, stap.afspraak, stap.afdruk);
        verslag.gemaakt += 1;
      }
    }
  } catch (fout) {
    if (fout instanceof AgendaWeg) {
      // De agenda zelf is weg bij Google: de volgende ronde maakt een nieuwe.
      await db().from("gezin_agenda_items").delete().eq("persoon_id", persoonId);
      await db().from("gezin_koppelingen").update({ agenda_id: null }).eq("persoon_id", persoonId);
      verslag.fout = "De agenda Gezin stond niet meer in Google. De hub maakt ze bij de volgende ronde opnieuw.";
    } else {
      verslag.fout = boodschap(fout);
      if (!(fout instanceof Verlopen)) console.error("Gezin: een ronde van de agenda mislukt:", verslag.fout);
    }
  }
  if (!(await zoekKoppeling(persoonId).catch(() => null))) return verslag;
  const { error } = await db()
    .from("gezin_koppelingen")
    .update({ laatste_ronde: new Date().toISOString(), wacht: verslag.wacht, ...(verslag.fout ? { laatste_fout: verslag.fout.slice(0, 300) } : { laatste_fout: null }), updated_at: new Date().toISOString() })
    .eq("persoon_id", persoonId)
    .eq("staat", "actief");
  if (error) console.error("Gezin: het verslag van een ronde bewaren mislukt:", error.message);
  return verslag;
}

class AgendaWeg extends Error {}

/** De ronde van het kwartier: elke actieve koppeling, de ene na de andere. */
export async function rondeVoorIedereen(): Promise<{ koppelingen: number; fouten: number }> {
  const actief = (await lijstKoppelingen()).filter((koppeling) => koppeling.staat === "actief");
  let fouten = 0;
  for (const koppeling of actief) if ((await rondeVoor(koppeling.persoon_id)).fout) fouten += 1;
  return { koppelingen: actief.length, fouten };
}

/* ------------------------------------------------------------------ */
/* Bezet                                                               */
/* ------------------------------------------------------------------ */

/**
 * Wanneer deze persoon bezet is in de eigen hoofdagenda, tussen twee dagen.
 * Google geeft enkel begin en einde terug, nooit een titel. Niets hiervan
 * wordt bewaard of gaat naar de AI-dienst. Leeg als die persoon dat niet
 * toeliet, of als Google niet antwoordt.
 */
export async function bezetVan(persoonId: string, vanDag: string, totDag: string): Promise<Bezet[]> {
  try {
    const koppeling = await zoekKoppeling(persoonId);
    if (!koppeling || koppeling.staat !== "actief" || !koppeling.leest_bezet) return [];
    const token = await toegang(persoonId);
    const antwoord = await google(token, "POST", "/freeBusy", { timeMin: `${plus(vanDag, -1)}T22:00:00Z`, timeMax: `${totDag}T23:59:59Z`, timeZone: TIJDZONE, items: [{ id: "primary" }] });
    return antwoord.status < 300 ? leesBezet(antwoord.json) : [];
  } catch (fout) {
    if (!(fout instanceof Verlopen)) console.error("Gezin: vragen wanneer iemand bezet is mislukt:", boodschap(fout));
    return [];
  }
}
