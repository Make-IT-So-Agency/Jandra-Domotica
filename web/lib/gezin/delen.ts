/**
 * Delen naar de hub vanuit andere apps, het deel zonder databank: wat er van
 * een gedeeld bericht overblijft, hoe een sleutel eruitziet, en de grenzen.
 * Zie tests/gezin-delen.test.ts.
 *
 * Wat binnenkomt is inhoud, nooit een opdracht: het gaat de chat in als een
 * gewoon bericht van wie het deelde.
 */

import { MAX_BERICHT } from "./begrijpen";

export const DELEN = "/gezin/delen";
/** Waar een gsm met Android het gedeelde naartoe stuurt; de service worker vangt het op. */
export const DELEN_IN = "/gezin/delen/in";
/** Waar een Opdracht op iPhone of iPad naartoe stuurt, met een sleutel. */
export const INGANG = "/api/gezin/in";

/** Hoeveel keer per dag één sleutel iets mag sturen. */
export const MAX_PER_DAG = 100;
/** Hoe groot een foto mag zijn als ze bij de server aankomt (Vercel aanvaardt 4,5 MB per aanvraag). */
export const MAX_FOTO_IN = 4 * 1024 * 1024;

const VOORVOEGSEL = "jg_";
const VORM = /^jg_[A-Za-z0-9_-]{43}$/;

export function isSleutel(waarde: string): boolean {
  return VORM.test(waarde);
}

export function maakSleutel(willekeurig: Uint8Array): string {
  if (willekeurig.length !== 32) throw new Error("Een sleutel heeft 32 willekeurige bytes nodig.");
  return VOORVOEGSEL + Buffer.from(willekeurig).toString("base64url");
}

/** De sleutel uit de hoofding "Authorization: Bearer …", of null. */
export function sleutelUit(hoofding: string | null): string | null {
  const waarde = (hoofding ?? "").trim();
  if (!/^bearer\s+/i.test(waarde)) return null;
  const sleutel = waarde.replace(/^bearer\s+/i, "").trim();
  return isSleutel(sleutel) ? sleutel : null;
}

/**
 * Maakt één bericht van wat een app deelt: een titel, een tekst en een link.
 * Apps vullen die velden door elkaar in; wat al in een ander deel staat, komt
 * er geen tweede keer in.
 */
export function gedeeldeTekst(delen: { titel?: unknown; tekst?: unknown; url?: unknown }): string {
  const stuk = (waarde: unknown) => (typeof waarde === "string" ? waarde.replace(/\r\n/g, "\n").trim() : "");
  const uit: string[] = [];
  for (const deel of [stuk(delen.titel), stuk(delen.tekst), stuk(delen.url)]) {
    if (deel && !uit.some((ander) => ander.includes(deel))) uit.push(deel);
  }
  return uit.join("\n").slice(0, MAX_BERICHT);
}

/** Of deze sleutel vandaag nog iets mag sturen, en de nieuwe stand van de teller. */
export function telMee(ingang: { teldag: string | null; telling: number }, vandaag: string): { mag: boolean; teldag: string; telling: number } {
  const telling = ingang.teldag === vandaag ? ingang.telling : 0;
  return telling >= MAX_PER_DAG ? { mag: false, teldag: vandaag, telling } : { mag: true, teldag: vandaag, telling: telling + 1 };
}
