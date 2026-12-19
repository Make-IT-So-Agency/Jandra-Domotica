import "server-only";

import webpush from "web-push";

import { db } from "@/lib/supabase";
import { lijktEenAdres, mailStaatAan, verstuurMail } from "@/lib/mail";

import { vandaag, type Persoon } from "./afspraak";
import { noem } from "./assistent";
import { leesHub } from "./assistent-opslag";
import { isNummer } from "./geheugen";
import { extraRegels, isMeldingsdienst, isZondag, naPoging, rondeOp, stelMeldingOp, uurInBelgie, type Bericht, type Meldsoort, type Rondesoort, type Toestel } from "./meldingen";
import { ALLES_METEEN, type Meteenkeuzes } from "./meteen";
import { lijstKaarten, priveKaarten } from "./geheugen-opslag";
import { vraagstand, vraagzin } from "./gezinschat";
import { bewaarGeheim, kluisstand, leesGeheim } from "./kluis";
import { KLUIS_MELDINGEN, bronVanSleutel, leesMeldsleutels, type Bronvansleutel, type Meldsleutels } from "./kluisregels";
import { lijstVragen, ongelezen, zetGemeld, zetOchtendbericht } from "./gezinschat-opslag";
import { ochtendbericht } from "./ochtend";
import { lijstDragers, lijstPersonen } from "./opslag";
import { plus } from "./signalen";
import { lijstPauzes, lijstVandaag, lijstVoorOverleg } from "./signalen-opslag";
import { WEEK, maandagVan, weekbeeld, weekmelding } from "./week";

/**
 * Meldingen versturen en bijhouden. Het sleutelpaar waarmee de server zich
 * bij de meldingsdiensten bekendmaakt, maakt de app zelf en bewaart ze in de
 * kluis (versleuteld in de databank). Staat er geen in de kluis, dan gelden
 * VAPID_PUBLIC_KEY en VAPID_PRIVATE_KEY uit de omgeving. Zonder sleutelpaar
 * staan meldingen uit, en zegt de pagina Meldingen dat.
 */

const TOESTELVELDEN = "id, naam, eindpunt, laatst_gelukt, laatst_mislukt, laatste_fout, mislukt_op_rij, created_at";

function uitOmgeving(): Meldsleutels | null {
  const publiek = process.env.VAPID_PUBLIC_KEY?.trim();
  const geheim = process.env.VAPID_PRIVATE_KEY?.trim();
  return publiek && geheim ? { publiek, geheim } : null;
}

/** Het sleutelpaar: wat de app zelf maakte, wint van wat in de omgeving staat. */
async function meldsleutels(): Promise<Meldsleutels | null> {
  return leesMeldsleutels(await leesGeheim(KLUIS_MELDINGEN)) ?? uitOmgeving();
}

export async function publiekeSleutel(): Promise<string | null> {
  return (await meldsleutels())?.publiek ?? null;
}

export async function meldingenStaanAan(): Promise<boolean> {
  return Boolean(adresVanDeApp() && (await meldsleutels()));
}

export interface Meldsleutelstand {
  bron: Bronvansleutel;
  /** Of de app een adres heeft dat met https begint; zonder kan geen meldingsdienst ze terugvinden. */
  adres: boolean;
}

export async function meldsleutelstand(): Promise<Meldsleutelstand> {
  const stand = await kluisstand(KLUIS_MELDINGEN);
  return { bron: bronVanSleutel(stand.aanwezig, stand.leesbaar && leesMeldsleutels(await leesGeheim(KLUIS_MELDINGEN)) !== null, uitOmgeving() !== null), adres: adresVanDeApp() !== null };
}

/**
 * Maakt het sleutelpaar voor de meldingen en bewaart het in de kluis. Met
 * `opnieuw` vervangt het een paar dat er al stond: dan moet elk toestel
 * meldingen opnieuw aanzetten, dus de oude aanmeldingen gaan weg. Geeft false
 * terug als er al een paar stond en `opnieuw` niet gevraagd is.
 */
export async function maakMeldsleutels(door: string, opnieuw = false): Promise<boolean> {
  const paar = webpush.generateVAPIDKeys();
  const bewaard = await bewaarGeheim(KLUIS_MELDINGEN, JSON.stringify({ publiek: paar.publicKey, geheim: paar.privateKey }), { zichtbaar: paar.publicKey, door, enkelNieuw: !opnieuw });
  if (!bewaard) return false;
  // Een aanmelding hoort bij het sleutelpaar waarmee ze gemaakt is: met een ander paar werkt ze niet meer.
  const { error } = await db().from("gezin_toestellen").delete().not("id", "is", null);
  if (error) console.error("Gezin: de oude aanmeldingen wissen mislukt:", error.message);
  return true;
}

/** Het adres van de app: wie de meldingsdienst kan aanspreken als er iets misloopt. */
function adresVanDeApp(): string | null {
  const adres = process.env.AUTH_URL?.trim();
  return adres && adres.startsWith("https://") ? adres : null;
}

export async function lijstToestellen(persoonId: string): Promise<Toestel[]> {
  const { data, error } = await db().from("gezin_toestellen").select(TOESTELVELDEN).eq("persoon_id", persoonId).order("created_at");
  if (error) throw new Error(`De toestellen lezen mislukt: ${error.message}`);
  return (data ?? []) as Toestel[];
}

/** Bewaart een toestel voor deze persoon. Hetzelfde toestel opnieuw aanzetten vervangt het vorige. */
export async function bewaarToestel(persoonId: string, wat: { eindpunt: string; p256dh: string; auth: string; naam: string }): Promise<void> {
  const { error } = await db()
    .from("gezin_toestellen")
    .upsert({ persoon_id: persoonId, ...wat, mislukt_op_rij: 0, laatste_fout: null }, { onConflict: "eindpunt" });
  if (error) throw new Error(`Het toestel bewaren mislukt: ${error.message}`);
}

export async function wisToestel(persoonId: string, id: string): Promise<void> {
  if (!isNummer(id)) return;
  const { error } = await db().from("gezin_toestellen").delete().eq("id", id).eq("persoon_id", persoonId);
  if (error) throw new Error(`Het toestel wissen mislukt: ${error.message}`);
}

export interface Meldinstellingen extends Meteenkeuzes {
  ochtend: boolean;
  avond: boolean;
  week: boolean;
  mail: boolean;
}

const INSTELVELDEN = "ochtend, avond, week, mail, vraag, toewijzing, antwoord, assistent, reactie, bericht";

export async function leesInstellingen(persoonId: string): Promise<Meldinstellingen> {
  const { data, error } = await db().from("gezin_meldinstellingen").select(INSTELVELDEN).eq("persoon_id", persoonId).maybeSingle();
  if (error) throw new Error(`De instellingen lezen mislukt: ${error.message}`);
  return (data as Meldinstellingen | null) ?? { ochtend: true, avond: true, week: true, mail: true, ...ALLES_METEEN };
}

export async function bewaarInstellingen(persoonId: string, instellingen: Meldinstellingen): Promise<void> {
  const { error } = await db().from("gezin_meldinstellingen").upsert({ persoon_id: persoonId, ...instellingen }, { onConflict: "persoon_id" });
  if (error) throw new Error(`De instellingen bewaren mislukt: ${error.message}`);
}

/**
 * Stuurt een bericht naar elk toestel van een persoon en houdt per toestel bij
 * of het lukte. Een toestel waarvan het adres niet meer bestaat, gaat weg.
 * Geeft terug op hoeveel toestellen het aankwam.
 */
export async function stuurNaarToestellen(persoonId: string, bericht: Bericht): Promise<number> {
  const paar = await meldsleutels();
  const adres = adresVanDeApp();
  if (!paar || !adres) return 0;

  const { data, error } = await db().from("gezin_toestellen").select(`${TOESTELVELDEN}, p256dh, auth`).eq("persoon_id", persoonId);
  if (error) throw new Error(`De toestellen lezen mislukt: ${error.message}`);
  const toestellen = (data ?? []) as (Toestel & { p256dh: string; auth: string })[];

  let gelukt = 0;
  for (const toestel of toestellen) {
    let status: number | null = null;
    let fout: string | null = null;
    if (!isMeldingsdienst(toestel.eindpunt)) {
      status = 410;
    } else {
      try {
        const antwoord = await webpush.sendNotification(
          { endpoint: toestel.eindpunt, keys: { p256dh: toestel.p256dh, auth: toestel.auth } },
          JSON.stringify({ titel: bericht.titel, tekst: bericht.tekst, pad: bericht.pad, ...(bericht.zonderTeller ? {} : { open: bericht.aantal }), ...(bericht.signaal ? { signaal: bericht.signaal } : {}), ...(bericht.merk ? { merk: bericht.merk } : {}), ...(bericht.knoppen && bericht.antwoord ? { knoppen: bericht.knoppen, antwoord: bericht.antwoord } : {}) }),
          { vapidDetails: { subject: adres, publicKey: paar.publiek, privateKey: paar.geheim }, TTL: 6 * 60 * 60, urgency: "normal", timeout: 10_000 },
        );
        status = antwoord.statusCode;
      } catch (gevangen) {
        status = typeof (gevangen as { statusCode?: unknown }).statusCode === "number" ? (gevangen as { statusCode: number }).statusCode : null;
        fout = status ? `De meldingsdienst antwoordde met ${status}.` : "De meldingsdienst was niet bereikbaar.";
      }
    }

    const uitkomst = naPoging(status, toestel.mislukt_op_rij);
    const nu = new Date().toISOString();
    const bijgewerkt =
      uitkomst === "gelukt"
        ? await db().from("gezin_toestellen").update({ laatst_gelukt: nu, mislukt_op_rij: 0, laatste_fout: null }).eq("id", toestel.id)
        : uitkomst === "weg"
          ? await db().from("gezin_toestellen").delete().eq("id", toestel.id)
          : await db().from("gezin_toestellen").update({ laatst_mislukt: nu, mislukt_op_rij: toestel.mislukt_op_rij + 1, laatste_fout: fout }).eq("id", toestel.id);
    if (bijgewerkt.error) console.error("Gezin: de stand van een toestel bijhouden mislukt:", bijgewerkt.error.message);
    if (uitkomst === "gelukt") gelukt += 1;
  }
  return gelukt;
}

async function mailadresVan(persoon: Persoon): Promise<string | null> {
  if (!persoon.gebruiker_id) return null;
  const { data, error } = await db().from("app_users").select("email").eq("id", persoon.gebruiker_id).maybeSingle();
  if (error) throw new Error(`Het mailadres opzoeken mislukt: ${error.message}`);
  const adres = (data?.email as string | undefined) ?? null;
  return lijktEenAdres(adres) ? adres : null;
}

export type Kanaal = "toestel" | "mail" | "geen";

/**
 * Bezorgt een bericht: eerst op de toestellen, en als er geen enkel bereikt
 * werd per mail, als die persoon dat wil en mail aanstaat.
 */
export async function bezorg(persoon: Persoon, bericht: Bericht, magMail: boolean): Promise<{ kanaal: Kanaal; fout: string | null }> {
  const opToestel = await stuurNaarToestellen(persoon.id, bericht);
  if (opToestel > 0) return { kanaal: "toestel", fout: null };
  if (!magMail) return { kanaal: "geen", fout: "Geen toestel bereikt, en mail staat voor jou uit." };
  if (!mailStaatAan()) return { kanaal: "geen", fout: "Geen toestel bereikt, en mail versturen staat nog niet aan." };
  const adres = await mailadresVan(persoon);
  if (!adres) return { kanaal: "geen", fout: "Geen toestel bereikt, en er is geen mailadres." };
  const app = adresVanDeApp();
  await verstuurMail({ aan: adres, onderwerp: `Jandra · ${bericht.titel}`, tekst: `${bericht.titel}\n${bericht.tekst}\n\n${app ? `${app}${bericht.pad}` : ""}\n\nJe krijgt deze mail omdat de melding op geen enkel toestel aankwam. Uitzetten kan op de pagina Meldingen.` });
  return { kanaal: "mail", fout: null };
}

export interface Rondeverslag {
  soort: Meldsoort | null;
  verstuurd: number;
  perMail: number;
  nietBezorgd: number;
  nietsTeMelden: number;
  alGedaan: number;
}

/**
 * De ronde van dit uur: voor elke volwassene met een aanmelding de gebundelde
 * melding van 's ochtends of 's avonds. Mag elk uur lopen: per persoon, soort
 * en dag vertrekt er maar één, want de rij in gezin_meldingen wordt eerst
 * aangemaakt en de databank weigert een tweede.
 */
export async function stuurRonde(nu: Date = new Date()): Promise<Rondeverslag> {
  const soort = rondeOp(uurInBelgie(nu));
  const verslag: Rondeverslag = { soort, verstuurd: 0, perMail: 0, nietBezorgd: 0, nietsTeMelden: 0, alGedaan: 0 };
  if (!soort) return verslag;

  const dag = vandaag(nu);
  const [personen, pauzes] = await Promise.all([lijstPersonen(), lijstPauzes()]);
  for (const persoon of personen.filter((kandidaat) => kandidaat.soort === "volwassene" && kandidaat.gebruiker_id)) {
    const instellingen = await leesInstellingen(persoon.id);

    const stuur = async (welke: Rondesoort, bericht: Bericht | null) => {
      if (!bericht) {
        verslag.nietsTeMelden += 1;
        return;
      }
      const aangemaakt = await db().from("gezin_meldingen").insert({ persoon_id: persoon.id, soort: welke, dag, aantal: bericht.aantal }).select("id").single();
      if (aangemaakt.error) {
        if (aangemaakt.error.code === "23505") verslag.alGedaan += 1;
        else console.error("Gezin: een melding aanmaken mislukt:", aangemaakt.error.message);
        return;
      }
      const uitkomst = await bezorg(persoon, bericht, instellingen.mail).catch((fout) => ({ kanaal: "geen" as Kanaal, fout: fout instanceof Error ? fout.message : "onbekende fout" }));
      if (uitkomst.kanaal === "toestel") verslag.verstuurd += 1;
      else if (uitkomst.kanaal === "mail") verslag.perMail += 1;
      else verslag.nietBezorgd += 1;
      const bewaard = await db().from("gezin_meldingen").update({ kanaal: uitkomst.kanaal, fout: uitkomst.fout?.slice(0, 500) ?? null }).eq("id", aangemaakt.data.id);
      if (bewaard.error) console.error("Gezin: het resultaat van een melding bewaren mislukt:", bewaard.error.message);
    };

    if (instellingen[soort]) {
      const [beeld, vragen, nieuw] = await Promise.all([lijstVandaag(persoon, pauzes), lijstVragen(persoon.id), ongelezen(persoon.id, true)]);
      // Een vraag van de ander en wat nieuw is in de gezinschat gaan mee in dezelfde bundel, elk één keer: nooit een aparte melding.
      const naam = (id: string) => personen.find((kandidaat) => kandidaat.id === id)?.naam ?? "Iemand";
      const nieuweVragen = vragen.filter((vraag) => vraagstand(vraag, persoon.id, dag) === "open" && !vraag.gemeld_op);
      const erbij = extraRegels(
        nieuweVragen.map((vraag) => vraagzin(vraag, naam(vraag.van_persoon_id))),
        nieuw,
        soort === "ochtend" ? dag : plus(dag, 1),
      );
      const bericht = stelMeldingOp(soort, [...erbij, ...beeld.nu.map(({ signaal, kaart }) => ({ titel: kaart?.titel ?? signaal.tekst, soort: signaal.soort, dag: signaal.dag, signaal: signaal.id }))], dag);
      await stuur(soort, bericht);
      if (bericht && erbij.length > 0) await zetGemeld(persoon.id, nieuweVragen.map((vraag) => vraag.id));
    }

    // Op zondagavond ook: De week staat klaar, voor het overleg.
    if (soort === "avond" && isZondag(dag) && instellingen.week) {
      const [kaarten, dragers, overleg] = await Promise.all([lijstKaarten(persoon.id), lijstDragers(), lijstVoorOverleg(persoon.id)]);
      const aantal = weekbeeld(kaarten, plus(maandagVan(dag), 7), dragers, personen).reduce((som, weekdag) => som + weekdag.items.length, 0);
      const teBespreken = overleg.bleefLiggen.length + overleg.kanNiet.length;
      await stuur("week", { ...weekmelding(aantal, teBespreken), aantal, pad: `${WEEK}?toon=overleg` });
    }
  }

  // 's Ochtends zegt de hub ook in het gezinsgesprek wat er vandaag in de agenda staat. Na de meldingen,
  // en los ervan: mislukt dit, dan zijn de meldingen toch vertrokken.
  if (soort === "ochtend") {
    await zegGoedemorgen(dag, personen).catch((fout) => console.error("Gezin: het ochtendbericht mislukt:", fout instanceof Error ? fout.message : fout));
  }
  return verslag;
}

/** Het ochtendbericht: enkel wat het hele gezin ziet, en hoogstens één per dag. */
async function zegGoedemorgen(dag: string, personen: Persoon[]): Promise<void> {
  const kijker = personen.find((kandidaat) => kandidaat.soort === "volwassene" && kandidaat.gebruiker_id);
  if (!kijker) return;
  const [alle, dragers] = await Promise.all([lijstKaarten(kijker.id), lijstDragers()]);
  const prive = await priveKaarten(alle);
  const gedeeld = alle.filter((kaart) => !prive.has(kaart.id));
  const vandaagItems = weekbeeld(gedeeld, maandagVan(dag), dragers, personen, (await leesHub()).De).find((weekdag) => weekdag.dag === dag)?.items ?? [];
  const tekst = ochtendbericht(vandaagItems, personen);
  if (tekst) await zetOchtendbericht(dag, tekst);
}

/** Een testmelding naar de eigen toestellen. Geeft terug op hoeveel ze aankwam. */
export async function stuurTest(persoon: Persoon): Promise<number> {
  const gelukt = await stuurNaarToestellen(persoon.id, { titel: "Jandra: het werkt", tekst: noem("Zo komt een melding van de hub binnen.", await leesHub()), aantal: 0, zonderTeller: true, pad: "/gezin/meldingen" });
  const { error } = await db().from("gezin_meldingen").insert({ persoon_id: persoon.id, soort: "test", dag: vandaag(), kanaal: gelukt > 0 ? "toestel" : "geen", fout: gelukt > 0 ? null : "Op geen enkel toestel aangekomen." });
  if (error) console.error("Gezin: een testmelding bijhouden mislukt:", error.message);
  return gelukt;
}

export interface Meldregel {
  soort: Rondesoort | "test";
  dag: string;
  kanaal: "bezig" | Kanaal;
  aantal: number;
  fout: string | null;
  created_at: string;
}

export async function laatsteMeldingen(persoonId: string, max = 8): Promise<Meldregel[]> {
  const { data, error } = await db().from("gezin_meldingen").select("soort, dag, kanaal, aantal, fout, created_at").eq("persoon_id", persoonId).order("created_at", { ascending: false }).limit(max);
  if (error) throw new Error(`De meldingen lezen mislukt: ${error.message}`);
  return (data ?? []) as Meldregel[];
}
