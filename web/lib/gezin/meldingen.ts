/**
 * De meldingen van Gezin, het deel zonder databank en zonder netwerk: wanneer
 * er een vertrekt, wat erin staat, en hoe een toestel heet. Zie
 * tests/gezin-meldingen.test.ts.
 *
 * Meldingen komen gebundeld: één 's ochtends over vandaag, één 's avonds over
 * morgen. Nooit één per signaal, en geen als er niets te melden is.
 */

import { plus, type Signaalsoort } from "./signalen";

export const MELDINGEN = "/gezin/meldingen";

export type Meldsoort = "ochtend" | "avond";
/** Ook de melding van zondagavond dat De week klaarstaat. */
export type Rondesoort = Meldsoort | "week";

export const MELDNAMEN: Record<Rondesoort | "test", string> = { ochtend: "’s ochtends", avond: "de avond vooraf", week: "De week", test: "test" };

/** Of het zondag is in België: dan komt 's avonds ook De week. */
export function isZondag(dag: string): boolean {
  return new Date(`${dag}T00:00:00Z`).getUTCDay() === 0;
}

/** Het uur in België, 0 tot 23. */
export function uurInBelgie(nu: Date): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Brussels", hour: "2-digit", hourCycle: "h23" }).format(nu));
}

/**
 * Welke melding op dit uur hoort te vertrekken. De taak loopt elk uur; het
 * venster is drie uur breed, zodat een gemiste beurt ingehaald wordt. De
 * databank laat er maar één per dag door.
 */
export function rondeOp(uur: number): Meldsoort | null {
  if (uur >= 7 && uur <= 9) return "ochtend";
  if (uur >= 19 && uur <= 21) return "avond";
  return null;
}

export interface Meldregel {
  titel: string;
  soort: Signaalsoort;
  dag: string;
  /** Het signaal achter deze regel, als er een is: dan kan je op de melding zelf antwoorden. */
  signaal?: string;
}

export interface Bericht {
  titel: string;
  tekst: string;
  aantal: number;
  /** Waar je uitkomt als je op de melding tikt. */
  pad: string;
  /** Gaat de melding over precies één signaal, dan staan Gedaan en Later op de melding zelf. */
  signaal?: string;
  /** Een melding die niets zegt over wat open staat: het cijfer op het icoon blijft dan zoals het is. */
  zonderTeller?: boolean;
  /** Een eigen merk: meldingen met hetzelfde merk vervangen elkaar, andere blijven naast elkaar staan. */
  merk?: string;
  /** Knoppen op de melding zelf, met waar hun antwoord over gaat. Niet elk toestel toont ze. */
  knoppen?: { actie: string; titel: string }[];
  antwoord?: { soort: "vraag" | "toewijzing"; id: string };
}

const LANGSTE = 60;
const kort = (tekst: string) => (tekst.length > LANGSTE ? `${tekst.slice(0, LANGSTE - 1).trimEnd()}…` : tekst);

/**
 * De gebundelde melding voor één persoon, of null als er niets te zeggen valt.
 * 's Ochtends: wat vandaag of vroeger speelt. 's Avonds: wat morgen komt.
 * Hoogstens drie titels; de rest wordt geteld.
 */
export function stelMeldingOp(soort: Meldsoort, regels: Meldregel[], vandaag: string): Bericht | null {
  const morgen = plus(vandaag, 1);
  const gekozen = regels.filter((regel) => (soort === "ochtend" ? regel.dag <= vandaag : regel.dag === morgen));
  if (gekozen.length === 0) return null;
  const titels = gekozen.slice(0, 3).map((regel) => kort(regel.titel));
  const rest = gekozen.length - titels.length;
  const wanneer = soort === "ochtend" ? "Vandaag" : "Morgen";
  return {
    titel: gekozen.length === 1 ? `${wanneer}: ${titels[0]}` : `${wanneer}: ${gekozen.length} dingen`,
    tekst: gekozen.length === 1 ? "Tik om te openen." : `${titels.join(" · ")}${rest > 0 ? ` · en nog ${rest}` : ""}`,
    aantal: gekozen.length,
    pad: "/gezin",
    ...(gekozen.length === 1 && gekozen[0].signaal ? { signaal: gekozen[0].signaal } : {}),
  };
}

/**
 * Wat er naast de signalen in de bundel meegaat: een vraag van de ander, en
 * dat er iets nieuws staat in de gezinschat. Ze krijgen de dag van de bundel,
 * zodat ze er zowel 's ochtends als 's avonds in passen.
 */
export function extraRegels(vraagzinnen: string[], nieuwInGezinschat: number, dag: string): Meldregel[] {
  const regels: Meldregel[] = vraagzinnen.map((titel) => ({ titel, soort: "te_doen", dag }));
  if (nieuwInGezinschat > 0) regels.push({ titel: nieuwInGezinschat === 1 ? "1 nieuw bericht in de gezinschat" : `${nieuwInGezinschat} nieuwe berichten in de gezinschat`, soort: "te_doen", dag });
  return regels;
}

/** Een naam voor een toestel, afgeleid uit wat de browser over zichzelf zegt: "iPhone · Safari". */
export function toestelnaam(userAgent: string): string {
  const ua = userAgent || "";
  const toestel = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Macintosh|Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Toestel";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\/|FxiOS/.test(ua) ? "Firefox" : /Chrome\/|CriOS/.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return browser ? `${toestel} · ${browser}` : toestel;
}

export interface Toestel {
  id: string;
  naam: string;
  eindpunt: string;
  laatst_gelukt: string | null;
  laatst_mislukt: string | null;
  laatste_fout: string | null;
  mislukt_op_rij: number;
  created_at: string;
}

export type Toestelstand = "werkt" | "nieuw" | "hapert";

/** Of een toestel nog werkt, te oordelen naar de laatste poging. */
export function toestelstand(toestel: Pick<Toestel, "laatst_gelukt" | "mislukt_op_rij">): Toestelstand {
  if (toestel.mislukt_op_rij > 0) return "hapert";
  return toestel.laatst_gelukt ? "werkt" : "nieuw";
}

/** Na zoveel mislukkingen op rij gaat een toestel weg: het adres is dan dood. */
export const MAX_MISLUKT = 5;

/**
 * Wat er met een toestel moet gebeuren na een poging. De meldingsdienst zegt
 * met 404 of 410 dat het adres niet meer bestaat: dan gaat het toestel weg.
 */
export function naPoging(status: number | null, mislukt_op_rij: number): "gelukt" | "weg" | "hapert" {
  if (status !== null && status >= 200 && status < 300) return "gelukt";
  if (status === 404 || status === 410) return "weg";
  return mislukt_op_rij + 1 >= MAX_MISLUKT ? "weg" : "hapert";
}

/**
 * De meldingsdiensten van de browsers. De server stuurt enkel daarheen: een
 * adres dat een browser doorgeeft, mag hem niet naar eender waar laten bellen.
 */
const MELDINGSDIENSTEN = [/^fcm\.googleapis\.com$/, /\.push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

export function isMeldingsdienst(adres: string): boolean {
  try {
    const url = new URL(adres);
    return url.protocol === "https:" && !url.port && MELDINGSDIENSTEN.some((dienst) => dienst.test(url.hostname));
  } catch {
    return false;
  }
}

/** Kijkt na wat de browser over zijn abonnement doorgeeft. Null als het niet klopt. */
export function leesAbonnement(ruw: unknown): { eindpunt: string; p256dh: string; auth: string } | null {
  if (typeof ruw !== "object" || ruw === null) return null;
  const { endpoint, keys } = ruw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof endpoint !== "string" || endpoint.length > 2000 || !isMeldingsdienst(endpoint)) return null;
  if (typeof keys?.p256dh !== "string" || typeof keys?.auth !== "string") return null;
  if (!/^[A-Za-z0-9_-]{20,300}=*$/.test(keys.p256dh) || !/^[A-Za-z0-9_-]{8,100}=*$/.test(keys.auth)) return null;
  return { eindpunt: endpoint, p256dh: keys.p256dh, auth: keys.auth };
}
