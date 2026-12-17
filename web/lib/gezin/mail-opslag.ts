import "server-only";

import { db } from "@/lib/supabase";

import { leesBewijs, type Bewijs } from "./begrijpen";
import { isNummer } from "./geheugen";
import { leesGeheim } from "./kluis";
import {
  KLUIS_MAILGEHEIM,
  KLUIS_MAILSLEUTEL,
  leesBijlagen,
  leesEchtheid,
  type Afzender,
  type Bijlagebeschrijving,
  type Echtheid,
  type Mailstaat,
  type Verwittiging,
} from "./mail-in";

/**
 * Mail die binnenkomt: wat er in de databank staat, en het ophalen bij
 * Resend. De tekst van een mail wordt hier nooit bewaard; ze wordt opgehaald
 * op het moment dat de hub ze leest.
 */

// Enkel voor een proefopstelling wijkt dit af van het echte adres van Resend.
const RESEND = (process.env.RESEND_API_URL ?? "").trim().replace(/\/+$/, "") || "https://api.resend.com";

/* ------------------------------------------------------------------ */
/* Geheimen                                                            */
/* ------------------------------------------------------------------ */

/** Het geheim waarmee Resend zijn verwittigingen tekent; null zolang het niet ingegeven is. */
export async function mailgeheim(): Promise<string | null> {
  return leesGeheim(KLUIS_MAILGEHEIM);
}

async function resendSleutel(): Promise<string> {
  const sleutel = (await leesGeheim(KLUIS_MAILSLEUTEL)) ?? process.env.RESEND_API_KEY?.trim() ?? "";
  if (!sleutel) throw new Error("Er is geen sleutel van Resend om ontvangen mail te lezen.");
  return sleutel;
}

export async function heeftResendSleutel(): Promise<"app" | "omgeving" | "geen"> {
  if (await leesGeheim(KLUIS_MAILSLEUTEL)) return "app";
  return process.env.RESEND_API_KEY?.trim() ? "omgeving" : "geen";
}

/* ------------------------------------------------------------------ */
/* Ophalen bij Resend                                                  */
/* ------------------------------------------------------------------ */

async function vraagResend(pad: string): Promise<unknown> {
  const antwoord = await fetch(`${RESEND}${pad}`, { headers: { Authorization: `Bearer ${await resendSleutel()}` }, signal: AbortSignal.timeout(30_000) });
  if (antwoord.status === 401 || antwoord.status === 403) throw new Error("Resend weigert de sleutel voor het lezen van ontvangen mail. Geef op de pagina Mail een sleutel met volledige toegang in.");
  if (antwoord.status === 404) throw new Error("Resend heeft deze mail niet meer.");
  if (!antwoord.ok) throw new Error(`Resend gaf een fout bij het ophalen van de mail (${antwoord.status}).`);
  return antwoord.json();
}

export interface Mailinhoud {
  tekst: string | null;
  html: string | null;
  echtheid: Echtheid;
}

export async function haalMail(resendId: string): Promise<Mailinhoud> {
  const ruw = (await vraagResend(`/emails/receiving/${encodeURIComponent(resendId)}`)) as Record<string, unknown>;
  return { tekst: typeof ruw.text === "string" ? ruw.text : null, html: typeof ruw.html === "string" ? ruw.html : null, echtheid: leesEchtheid(ruw.authentication) };
}

export async function haalBijlagen(resendId: string): Promise<Bijlagebeschrijving[]> {
  return leesBijlagen(await vraagResend(`/emails/receiving/${encodeURIComponent(resendId)}/attachments?limit=50`));
}

/** Haalt één bijlage op. De link komt van Resend en is een uur geldig; de sleutel gaat er niet mee. */
export async function haalBijlage(bijlage: Bijlagebeschrijving, max: number): Promise<Uint8Array> {
  if (!bijlage.adres.startsWith("https://") && !bijlage.adres.startsWith(`${RESEND}/`)) throw new Error("Een bijlage had geen veilig adres.");
  const antwoord = await fetch(bijlage.adres, { signal: AbortSignal.timeout(60_000) });
  if (!antwoord.ok) throw new Error(`Een bijlage ophalen mislukt (${antwoord.status}).`);
  const bytes = new Uint8Array(await antwoord.arrayBuffer());
  if (bytes.length > max) throw new Error("Een bijlage was groter dan aangekondigd.");
  return bytes;
}

/* ------------------------------------------------------------------ */
/* Afzenders                                                           */
/* ------------------------------------------------------------------ */

/** De adressen waarmee de gezinsleden zelf aanmelden: wat daarvan komt, is doorgestuurd door een gezinslid. */
export async function gezinsadressen(): Promise<{ persoonId: string; adres: string }[]> {
  const { data, error } = await db().from("gezin_personen").select("id, gebruiker_id").not("gebruiker_id", "is", null);
  if (error) throw new Error(`De gezinsleden lezen mislukt: ${error.message}`);
  const leden = (data ?? []) as { id: string; gebruiker_id: string }[];
  if (leden.length === 0) return [];
  const gebruikers = await db()
    .from("app_users")
    .select("id, email")
    .in(
      "id",
      leden.map((lid) => lid.gebruiker_id),
    );
  if (gebruikers.error) throw new Error(`De gezinsleden lezen mislukt: ${gebruikers.error.message}`);
  const adres = new Map(((gebruikers.data ?? []) as { id: string; email: string }[]).map((rij) => [rij.id, rij.email.trim().toLowerCase()]));
  return leden.flatMap((lid) => (adres.get(lid.gebruiker_id) ? [{ persoonId: lid.id, adres: adres.get(lid.gebruiker_id)! }] : []));
}

export async function lijstAfzenders(): Promise<(Afzender & { created_at: string })[]> {
  const { data, error } = await db().from("gezin_afzenders").select("adres, staat, site, taak_id, created_at").order("adres");
  if (error) throw new Error(`De afzenders lezen mislukt: ${error.message}`);
  return (data ?? []) as (Afzender & { created_at: string })[];
}

export async function zetAfzender(adres: string, staat: Afzender["staat"], persoonId: string, melding: { site?: string | null; taakId?: string | null } = {}): Promise<void> {
  const { error } = await db()
    .from("gezin_afzenders")
    .upsert({ adres, staat, site: staat === "melding" ? (melding.site ?? null) : null, taak_id: staat === "melding" ? (melding.taakId ?? null) : null, door_persoon_id: persoonId, updated_at: new Date().toISOString() }, { onConflict: "adres" });
  if (error) throw new Error(`De afzender bewaren mislukt: ${error.message}`);
}

export async function wisAfzender(adres: string): Promise<void> {
  const { error } = await db().from("gezin_afzenders").delete().eq("adres", adres);
  if (error) throw new Error(`De afzender wissen mislukt: ${error.message}`);
}

/* ------------------------------------------------------------------ */
/* De mails zelf                                                       */
/* ------------------------------------------------------------------ */

export interface Mail {
  id: string;
  resend_id: string;
  van: string;
  van_naam: string;
  onderwerp: string;
  van_persoon_id: string | null;
  staat: Mailstaat;
  reden: "onbekend" | "niet_echt" | null;
  bijlagen: number;
  bron_id: string | null;
  bewijs: Bewijs;
  /** Hoeveel bijlagen de hub niet las (te groot, te veel of een soort die ze niet leest). */
  overgeslagen: number;
  pogingen: number;
  gestart_op: string | null;
  laatste_fout: string | null;
  created_at: string;
}

const VELDEN = "id, resend_id, van, van_naam, onderwerp, van_persoon_id, staat, reden, bijlagen, bron_id, gegevens, pogingen, gestart_op, laatste_fout, created_at";

function alsMail(rij: Record<string, unknown>): Mail {
  const { gegevens, ...rest } = rij;
  const overgeslagen = typeof gegevens === "object" && gegevens !== null ? Number((gegevens as { overgeslagen?: unknown }).overgeslagen ?? 0) : 0;
  return { ...(rest as unknown as Omit<Mail, "bewijs" | "overgeslagen">), bewijs: leesBewijs(gegevens), overgeslagen: Number.isFinite(overgeslagen) ? overgeslagen : 0 };
}

/**
 * Noteert een mail die aankwam. Geeft haar nummer, of null als ze er al
 * stond: Resend kan dezelfde verwittiging meer dan één keer sturen.
 */
export async function noteerMail(mail: Verwittiging, wat: { staat: Mailstaat; reden: Mail["reden"]; persoonId: string | null }): Promise<string | null> {
  const { data, error } = await db()
    .from("gezin_mail")
    .insert({ resend_id: mail.resendId, van: mail.van, van_naam: mail.vanNaam, onderwerp: mail.onderwerp, bijlagen: mail.bijlagen, staat: wat.staat, reden: wat.reden, van_persoon_id: wat.persoonId })
    .select("id")
    .single();
  if (error?.code === "23505") return null;
  if (error) throw new Error(`De mail noteren mislukt: ${error.message}`);
  return data.id as string;
}

export async function zoekMail(id: string): Promise<Mail | null> {
  if (!isNummer(id)) return null;
  const { data, error } = await db().from("gezin_mail").select(VELDEN).eq("id", id).maybeSingle();
  if (error) throw new Error(`De mail lezen mislukt: ${error.message}`);
  return data ? alsMail(data as Record<string, unknown>) : null;
}

/** De laatste mails, de nieuwste eerst. Wat iemand weghaalde, staat er niet meer bij. */
export async function lijstMail(max = 60): Promise<Mail[]> {
  const { data, error } = await db().from("gezin_mail").select(VELDEN).neq("staat", "weg").order("created_at", { ascending: false }).limit(max);
  if (error) throw new Error(`De mails lezen mislukt: ${error.message}`);
  return ((data ?? []) as Record<string, unknown>[]).map(alsMail);
}

export async function telWachtend(): Promise<number> {
  const { count, error } = await db().from("gezin_mail").select("id", { count: "exact", head: true }).eq("staat", "wacht");
  if (error) throw new Error(`De mails tellen mislukt: ${error.message}`);
  return count ?? 0;
}

/** Hoeveel mails de hub sinds middernacht (UTC) las of probeerde te lezen. */
export async function gelezenVandaag(nu: Date = new Date()): Promise<number> {
  const { count, error } = await db()
    .from("gezin_mail")
    .select("id", { count: "exact", head: true })
    .in("staat", ["verwerkt", "mislukt"])
    .gte("updated_at", `${nu.toISOString().slice(0, 10)}T00:00:00Z`);
  if (error) throw new Error(`De mails tellen mislukt: ${error.message}`);
  return count ?? 0;
}

export async function werkMailBij(id: string, velden: Record<string, unknown>, enkelIn?: Mailstaat[]): Promise<boolean> {
  let vraag = db()
    .from("gezin_mail")
    .update({ ...velden, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (enkelIn) vraag = vraag.in("staat", enkelIn);
  const { data, error } = await vraag.select("id");
  if (error) throw new Error(`De mail bijwerken mislukt: ${error.message}`);
  return (data ?? []).length > 0;
}

/** Zet elke wachtende mail van deze afzender (adres of domein) klaar om te lezen, of weg. Geeft hun nummers. */
export async function zetWachtendeVan(adres: string, staat: "te_lezen" | "weg"): Promise<string[]> {
  let vraag = db().from("gezin_mail").update({ staat, van_persoon_id: null, pogingen: 0, gestart_op: null, laatste_fout: null, updated_at: new Date().toISOString() }).eq("staat", "wacht");
  vraag = adres.startsWith("@") ? vraag.like("van", `%${adres.replace(/[%_\\]/g, "\\$&")}`) : vraag.eq("van", adres);
  const { data, error } = await vraag.select("id");
  if (error) throw new Error(`De wachtende mails bijwerken mislukt: ${error.message}`);
  return (data ?? []).map((rij) => rij.id as string);
}

/** De mails die nog gelezen moeten worden en waar nu geen poging voor loopt, de oudste eerst. */
export async function lijstTeLezen(max = 20): Promise<string[]> {
  const grens = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data, error } = await db().from("gezin_mail").select("id").eq("staat", "te_lezen").or(`gestart_op.is.null,gestart_op.lt.${grens}`).order("created_at").limit(max);
  if (error) throw new Error(`De wachtende mails lezen mislukt: ${error.message}`);
  return (data ?? []).map((rij) => rij.id as string);
}
