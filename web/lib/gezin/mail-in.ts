/**
 * Mail die bij de hub binnenkomt, het deel zonder databank: nagaan of een
 * verwittiging echt van Resend komt, van wie een mail verwerkt mag worden, en
 * wat er van een mail naar het geheugen gaat. Zie tests/gezin-mail.test.ts.
 *
 * Een mail is inhoud, nooit een opdracht: ze kan gebeurtenissen, dingen te
 * doen en weetjes opleveren, geen voorkeur en geen wijziging van de afspraak.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

export const MAIL = "/gezin/mail";
/** Waar Resend de hub verwittigt dat er een mail aankwam. */
export const MAILINGANG = "/api/gezin/mail";

/** Het geheim waarmee Resend zijn verwittigingen tekent. */
export const KLUIS_MAILGEHEIM = "mail:webhook";
/** Een sleutel van Resend die ontvangen mail mag lezen, als die van het versturen dat niet mag. */
export const KLUIS_MAILSLEUTEL = "mail:resend";

/** Hoeveel tekst van één mail naar de AI-dienst en het geheugen gaat. */
export const MAX_MAILTEKST = 12000;
/** Hoeveel mails de hub per dag leest; de rest wacht tot morgen. */
export const MAX_MAILS_PER_DAG = 60;
export const MAX_MAILPOGINGEN = 3;
export const MAX_PDFS = 3;
export const MAX_PDF_BYTES = 4 * 1024 * 1024;
export const MAX_BEELDEN = 4;
export const MAX_BEELD_BYTES = 8 * 1024 * 1024;
/** Hoe oud een verwittiging mag zijn: wie er een onderschept, kan ze later niet opnieuw afspelen. */
const SPELING_SECONDEN = 5 * 60;

/* ------------------------------------------------------------------ */
/* De handtekening van Resend                                          */
/* ------------------------------------------------------------------ */

export function isMailgeheim(waarde: string): boolean {
  return /^whsec_[A-Za-z0-9+/=]{16,}$/.test(waarde);
}

/**
 * Of een verwittiging echt van Resend komt. Resend tekent "id.tijd.inhoud"
 * met HMAC-SHA256; het geheim is het stuk na "whsec_", in base64. In de
 * hoofding kunnen meer handtekeningen staan, elk als "v1,<base64>".
 */
export function echteVerwittiging(
  geheim: string,
  hoofdingen: { id: string | null; tijd: string | null; handtekening: string | null },
  inhoud: string,
  nu: Date = new Date(),
): boolean {
  if (!isMailgeheim(geheim) || !hoofdingen.id || !hoofdingen.tijd || !hoofdingen.handtekening) return false;
  const tijd = Number(hoofdingen.tijd);
  if (!Number.isInteger(tijd) || Math.abs(nu.getTime() / 1000 - tijd) > SPELING_SECONDEN) return false;
  const verwacht = createHmac("sha256", Buffer.from(geheim.slice("whsec_".length), "base64")).update(`${hoofdingen.id}.${hoofdingen.tijd}.${inhoud}`).digest();
  return hoofdingen.handtekening.split(/\s+/).some((deel) => {
    const [versie, waarde] = deel.split(",");
    if (versie !== "v1" || !waarde) return false;
    const gekregen = Buffer.from(waarde, "base64");
    return gekregen.length === verwacht.length && timingSafeEqual(gekregen, verwacht);
  });
}

/* ------------------------------------------------------------------ */
/* Wat Resend stuurt                                                   */
/* ------------------------------------------------------------------ */

const tekstVan = (waarde: unknown) => (typeof waarde === "string" ? waarde : "");

/** Het adres uit "Naam <adres>" of een los adres, in kleine letters; "" als er geen in staat. */
export function leesAdres(waarde: string): { adres: string; naam: string } {
  const tussen = /<([^<>\s]+@[^<>\s]+)>/.exec(waarde);
  const adres = (tussen ? tussen[1] : waarde).trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adres) || adres.length > 320) return { adres: "", naam: "" };
  const naam = tussen ? waarde.slice(0, tussen.index).replace(/["']/g, "").trim().slice(0, 200) : "";
  return { adres, naam };
}

export interface Verwittiging {
  resendId: string;
  van: string;
  vanNaam: string;
  onderwerp: string;
  bijlagen: number;
}

/** Leest de verwittiging "er kwam een mail aan". Null bij een ander soort bericht of een vorm die niet klopt. */
export function leesVerwittiging(ruw: unknown): Verwittiging | null {
  if (typeof ruw !== "object" || ruw === null) return null;
  const bericht = ruw as { type?: unknown; data?: unknown };
  if (bericht.type !== "email.received" || typeof bericht.data !== "object" || bericht.data === null) return null;
  const data = bericht.data as Record<string, unknown>;
  const resendId = tekstVan(data.email_id).trim();
  const { adres, naam } = leesAdres(tekstVan(data.from));
  if (!resendId || resendId.length > 100 || !adres) return null;
  return {
    resendId,
    van: adres,
    vanNaam: naam,
    onderwerp: tekstVan(data.subject).replace(/\s+/g, " ").trim().slice(0, 300),
    bijlagen: Array.isArray(data.attachments) ? data.attachments.length : 0,
  };
}

/* ------------------------------------------------------------------ */
/* Van wie mag mail verwerkt worden                                    */
/* ------------------------------------------------------------------ */

export type Echtheid = "pass" | "fail" | "onbekend";

/** Het oordeel van de ontvangende mailserver over de afzender (DMARC). Dat staat niet in de mail zelf en is dus niet te vervalsen. */
export function leesEchtheid(ruw: unknown): Echtheid {
  const dmarc = typeof ruw === "object" && ruw !== null ? (ruw as { dmarc?: unknown }).dmarc : null;
  return dmarc === "pass" ? "pass" : dmarc === "fail" ? "fail" : "onbekend";
}

export interface Afzender {
  adres: string;
  /** melding: de hub leest de mail niet, maar toont een knop naar de site van de afzender. */
  staat: "toegelaten" | "geblokkeerd" | "melding";
  /** Bij een melding: de site waar de link naartoe mag gaan, als die anders is dan het domein van de afzender. */
  site?: string | null;
  /** Bij een melding: de taak waar ze bij hoort. */
  taak_id?: string | null;
}

/** De regel zelf (met site en taak), voor wie meer nodig heeft dan de stand. */
export function afzenderVoor(adres: string, afzenders: Afzender[]): Afzender | null {
  return afzenders.find((regel) => regel.adres === adres) ?? afzenders.find((regel) => regel.adres === domeinVan(adres)) ?? null;
}

/** Een site zoals iemand ze typt ("https://app.gimme.eu/…", "Gimme.eu") als kale naam; null als het er geen is. */
export function leesSite(invoer: string): string | null {
  const waarde = invoer.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#:]/)[0];
  return /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?\.[a-z]{2,24}$/.test(waarde) ? waarde : null;
}

/** Hoeveel links de hub hoogstens uit één melding haalt. */
export const MAX_LINKS_PER_MELDING = 1;

/**
 * De link uit een meldingsmail: de eerste https-link die naar een van de
 * toegelaten sites gaat (de site zelf of een deel ervan). Al de rest
 * (omleidingen van maildiensten, uitschrijflinks elders, http) valt weg, zodat
 * de knop in de hub nooit ergens anders heen leidt dan naar de afzender.
 */
export function linksNaar(inhoud: { tekst: string | null; html: string | null }, sites: string[], max = MAX_LINKS_PER_MELDING): string[] {
  const toegelaten = sites.map((site) => site.toLowerCase().replace(/^@/, "")).filter(Boolean);
  const gevonden: string[] = [];
  const kandidaten = [...(inhoud.html ?? "").matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map((treffer) => treffer[1].replace(/&amp;/g, "&"));
  kandidaten.push(...((inhoud.tekst ?? "").match(/https:\/\/[^\s<>"')\]]+/g) ?? []));
  for (const ruw of kandidaten) {
    const adres = ruw.trim().replace(/[.,;:!?]+$/, "");
    if (!adres.startsWith("https://") || adres.length > 600) continue;
    let gastheer: string;
    try {
      const url = new URL(adres);
      if (url.protocol !== "https:" || url.username || url.password) continue;
      gastheer = url.hostname.toLowerCase();
    } catch {
      continue;
    }
    if (!toegelaten.some((site) => gastheer === site || gastheer.endsWith(`.${site}`))) continue;
    // Uitschrijven en instellingen zijn niet het bericht.
    if (/unsubscribe|uitschrijven|afmelden|preferences|voorkeuren/i.test(adres)) continue;
    if (!gevonden.includes(adres)) gevonden.push(adres);
    if (gevonden.length >= max) break;
  }
  return gevonden;
}

/** Een adres of een domein ("@school.be") dat iemand in het veld typte; null als het geen van beide is. */
export function leesAfzender(invoer: string): string | null {
  const waarde = invoer.trim().toLowerCase();
  if (waarde.length > 320) return null;
  if (/^@[^@\s]+\.[^@\s]+$/.test(waarde)) return waarde;
  return leesAdres(waarde).adres || null;
}

export const domeinVan = (adres: string) => adres.slice(adres.lastIndexOf("@"));

/** Wat het gezin over deze afzender zei. Een regel voor het adres gaat voor op een regel voor het domein. */
export function regelVoor(adres: string, afzenders: Afzender[]): Afzender["staat"] | null {
  return afzenders.find((regel) => regel.adres === adres)?.staat ?? afzenders.find((regel) => regel.adres === domeinVan(adres))?.staat ?? null;
}

export type Keuring =
  | { wat: "lezen"; persoonId: string | null }
  | { wat: "wacht"; reden: "onbekend" | "niet_echt"; persoonId: string | null }
  | { wat: "melding" }
  | { wat: "weg" };

/**
 * Wat er met een mail gebeurt, enkel op de afzender en het oordeel van de
 * mailserver:
 *
 * - geblokkeerd: weg, ongelezen;
 * - van een gezinslid (doorgestuurd): lezen, maar enkel als de mailserver
 *   bevestigt dat ze echt van dat adres komt. Zo kan niemand zich als Jan of
 *   Sandra voordoen;
 * - van een toegelaten afzender: lezen, tenzij de mailserver zegt dat de
 *   afzender vervalst is;
 * - van een afzender die enkel meldingen stuurt: geen lezen, wel een kaart
 *   met een knop naar zijn site;
 * - al de rest wacht tot iemand kiest.
 */
export function keurMail(van: string, echtheid: Echtheid, gezin: { persoonId: string; adres: string }[], afzenders: Afzender[]): Keuring {
  const regel = regelVoor(van, afzenders);
  if (regel === "geblokkeerd") return { wat: "weg" };
  const lid = gezin.find((persoon) => persoon.adres === van);
  if (lid) return echtheid === "pass" ? { wat: "lezen", persoonId: lid.persoonId } : { wat: "wacht", reden: "niet_echt", persoonId: null };
  if (regel === "toegelaten") return echtheid === "fail" ? { wat: "wacht", reden: "niet_echt", persoonId: null } : { wat: "lezen", persoonId: null };
  // Een melding wordt niet gelezen, maar haar knop moet wel van de echte afzender komen.
  if (regel === "melding") return echtheid === "fail" ? { wat: "wacht", reden: "niet_echt", persoonId: null } : { wat: "melding" };
  return { wat: "wacht", reden: "onbekend", persoonId: null };
}

/* ------------------------------------------------------------------ */
/* De tekst van een mail                                               */
/* ------------------------------------------------------------------ */

const TEKENS: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", euro: "€", eacute: "é", egrave: "è", euml: "ë", iuml: "ï", ouml: "ö", uuml: "ü", agrave: "à", ccedil: "ç" };

/** Van een mail in html naar leesbare tekst: zonder opmaak, scripts en verborgen stukken. */
export function htmlNaarTekst(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|head|title)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6]|table|blockquote)\s*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "- ")
    .replace(/<\/t[dh]\s*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&#(\d+);/g, (_, code: string) => teken(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => teken(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (heel, naam: string) => TEKENS[naam.toLowerCase()] ?? heel);
}

function teken(code: number): string {
  return Number.isInteger(code) && code > 31 && code < 0x110000 ? String.fromCodePoint(code) : " ";
}

/** Tekens die je niet ziet en waarmee iemand tekst kan verstoppen. */
const ONZICHTBAAR = new RegExp("[\\u200b-\\u200f\\u2028-\\u202f\\u2060\\ufeff\\u00ad]", "g");

/** De tekst van de mail, opgeschoond en ingekort. Gewone tekst gaat voor op html. */
export function mailtekst(inhoud: { tekst: string | null; html: string | null }): string {
  const ruw = inhoud.tekst?.trim() ? inhoud.tekst : inhoud.html ? htmlNaarTekst(inhoud.html) : "";
  return ruw
    .replace(/\r\n?/g, "\n")
    .replace(ONZICHTBAAR, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_MAILTEKST);
}

/** Wat als bron bewaard wordt en naar de AI-dienst gaat: onderwerp, afzender, dan de tekst. */
export function brontekst(mail: { onderwerp: string; van: string; vanNaam: string }, tekst: string): string {
  return [`Onderwerp: ${mail.onderwerp || "(geen)"}`, `Van: ${mail.vanNaam ? `${mail.vanNaam} <${mail.van}>` : mail.van}`, "", tekst || "(geen tekst, enkel bijlagen)"].join("\n");
}

/* ------------------------------------------------------------------ */
/* Bijlagen                                                            */
/* ------------------------------------------------------------------ */

export interface Bijlagebeschrijving {
  id: string;
  naam: string;
  soort: string;
  grootte: number;
  inline: boolean;
  adres: string;
}

export function leesBijlagen(ruw: unknown): Bijlagebeschrijving[] {
  const lijst = typeof ruw === "object" && ruw !== null && Array.isArray((ruw as { data?: unknown }).data) ? ((ruw as { data: unknown[] }).data as unknown[]) : [];
  const uit: Bijlagebeschrijving[] = [];
  for (const deel of lijst) {
    if (typeof deel !== "object" || deel === null) continue;
    const rij = deel as Record<string, unknown>;
    const adres = tekstVan(rij.download_url);
    if (!tekstVan(rij.id) || !/^https?:\/\//.test(adres)) continue;
    uit.push({
      id: tekstVan(rij.id),
      naam: tekstVan(rij.filename).slice(0, 200),
      soort: tekstVan(rij.content_type).split(";")[0].trim().toLowerCase(),
      grootte: typeof rij.size === "number" && rij.size >= 0 ? rij.size : 0,
      inline: rij.content_disposition === "inline",
      adres,
    });
  }
  return uit;
}

/**
 * Welke bijlagen de hub leest: pdf's en foto's die als bijlage meekwamen,
 * binnen de grenzen. Beeldjes in de tekst zelf (logo's, handtekeningen)
 * blijven weg. Geeft ook terug hoeveel er niet gelezen worden.
 */
export function kiesBijlagen(bijlagen: Bijlagebeschrijving[]): { pdfs: Bijlagebeschrijving[]; beelden: Bijlagebeschrijving[]; overgeslagen: number } {
  const pdfs = bijlagen.filter((bijlage) => bijlage.soort === "application/pdf" && bijlage.grootte <= MAX_PDF_BYTES).slice(0, MAX_PDFS);
  const beelden = bijlagen
    .filter((bijlage) => !bijlage.inline && /^image\/(jpeg|png|webp|heic|heif)$/.test(bijlage.soort) && bijlage.grootte <= MAX_BEELD_BYTES && bijlage.grootte > 20 * 1024)
    .slice(0, MAX_BEELDEN);
  const echte = bijlagen.filter((bijlage) => !bijlage.inline).length;
  return { pdfs, beelden, overgeslagen: Math.max(0, echte - pdfs.filter((pdf) => !pdf.inline).length - beelden.length) };
}

/* ------------------------------------------------------------------ */
/* Wat het scherm toont                                                */
/* ------------------------------------------------------------------ */

export type Mailstaat = "wacht" | "te_lezen" | "verwerkt" | "weg" | "mislukt";

export const REDENNAMEN = {
  onbekend: "Van deze afzender liet nog niemand mail toe.",
  niet_echt: "De mailserver kon niet bevestigen dat deze mail echt van dit adres komt.",
} as const;
