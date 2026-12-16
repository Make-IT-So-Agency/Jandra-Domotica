/**
 * De koppeling met Google Agenda, het deel zonder databank en zonder Google:
 * welke kaarten in de agenda "Gezin" komen, hoe een kaart er als afspraak
 * uitziet, wat er bij een ronde moet gebeuren, en wat de hub van iemands
 * andere agenda's te weten komt (enkel wanneer die bezet is). Zie
 * tests/gezin-agenda.test.ts.
 *
 * Welke oproep naar Google gaat, beslist altijd deze code, nooit de AI. En
 * niets uit iemands eigen agenda's gaat naar de AI-dienst of het geheugen.
 */

import { createHash } from "node:crypto";

import type { Kaart } from "./geheugen";
import { plus } from "./signalen";

export const AGENDA = "/gezin/agenda";
/** Waar Google naartoe terugkeert na de toestemming. */
export const AGENDA_TERUG = "/api/gezin/google/terug";
export const AGENDANAAM = "Gezin";
export const TIJDZONE = "Europe/Brussels";

/** De client waarmee de app zich bij Google bekendmaakt, als die niet dezelfde is als van het aanmelden. */
export const KLUIS_GOOGLECLIENT = "google:client";
/** De toestemming van één persoon. */
export const kluisnaamVoor = (persoonId: string) => `google:${persoonId}`;

/** Een eigen agenda maken en beheren; meer niet. */
export const BEREIK_AGENDA = "https://www.googleapis.com/auth/calendar.app.created";
/** Zien wanneer iemand bezet is, zonder te zien waarmee. */
export const BEREIK_BEZET = "https://www.googleapis.com/auth/calendar.freebusy";

/** Hoe ver terug en vooruit losse afspraken in de agenda komen. */
export const DAGEN_TERUG = 7;
export const DAGEN_VOORUIT = 400;
/** Hoeveel wijzigingen één ronde hoogstens naar Google stuurt; de rest volgt een kwartier later. */
export const MAX_PER_RONDE = 40;
/** Hoe lang een afspraak met een uur duurt: een kaart kent geen einde. */
export const DUUR_MINUTEN = 60;

/* ------------------------------------------------------------------ */
/* Van kaart naar afspraak                                             */
/* ------------------------------------------------------------------ */

/** Of een kaart in de agenda hoort: een gebeurtenis of een ritme met een dag, die nu geldt. */
export function hoortInAgenda(kaart: Kaart, vandaag: string): boolean {
  if (kaart.staat !== "actief" || kaart.opgevolgd_door || !kaart.wanneer) return false;
  if (kaart.geldig_tot && kaart.geldig_tot < vandaag) return false;
  if (kaart.herhaling) return kaart.herhaling !== "dagelijks" && (kaart.soort === "ritme" || kaart.soort === "gebeurtenis");
  return kaart.soort === "gebeurtenis" && kaart.wanneer >= plus(vandaag, -DAGEN_TERUG) && kaart.wanneer <= plus(vandaag, DAGEN_VOORUIT);
}

const REGELS = { wekelijks: "FREQ=WEEKLY", tweewekelijks: "FREQ=WEEKLY;INTERVAL=2", maandelijks: "FREQ=MONTHLY", jaarlijks: "FREQ=YEARLY" } as const;

export interface Afspraak {
  summary: string;
  description: string;
  start: { date: string } | { dateTime: string; timeZone: string };
  end: { date: string } | { dateTime: string; timeZone: string };
  recurrence?: string[];
  extendedProperties: { private: { jandraKaart: string } };
}

function plusMinuten(dag: string, tijdstip: string, minuten: number): string {
  const [uur, minuut] = tijdstip.split(":").map(Number);
  const totaal = uur * 60 + minuut + minuten;
  const op = plus(dag, Math.floor(totaal / 1440));
  const rest = ((totaal % 1440) + 1440) % 1440;
  return `${op}T${String(Math.floor(rest / 60)).padStart(2, "0")}:${String(rest % 60).padStart(2, "0")}:00`;
}

/**
 * Een kaart als afspraak voor Google. Zonder uur is het een hele dag (het
 * einde is bij Google de dag erna); met een uur duurt ze een uur. `drager`
 * is de naam van wie het draagt, `link` het adres van de kaart in de hub,
 * `extra` wie rijdt en wat mee moet.
 */
export function alsAfspraak(kaart: Kaart, drager: string, link: string, extra = ""): Afspraak {
  const dag = kaart.wanneer!;
  const tijdstip = kaart.tijdstip && /^\d{2}:\d{2}/.test(kaart.tijdstip) ? kaart.tijdstip.slice(0, 5) : null;
  const afspraak: Afspraak = {
    summary: kaart.titel.slice(0, 300),
    description: [kaart.tekst.trim(), drager ? `Draagt: ${drager}` : "", extra, link].filter(Boolean).join("\n\n").slice(0, 4000),
    start: tijdstip ? { dateTime: `${dag}T${tijdstip}:00`, timeZone: TIJDZONE } : { date: dag },
    end: tijdstip ? { dateTime: plusMinuten(dag, tijdstip, DUUR_MINUTEN), timeZone: TIJDZONE } : { date: plus(dag, 1) },
    extendedProperties: { private: { jandraKaart: kaart.id } },
  };
  if (kaart.herhaling && kaart.herhaling !== "dagelijks") {
    const tot = kaart.geldig_tot ? `;UNTIL=${kaart.geldig_tot.replace(/-/g, "")}${tijdstip ? "T225959Z" : ""}` : "";
    afspraak.recurrence = [`RRULE:${REGELS[kaart.herhaling]}${tot}`];
  }
  return afspraak;
}

/** Een korte afdruk van een afspraak: verandert ze, dan moet Google het weten. Het nummer van de kaart telt niet mee. */
export function afdrukVan(afspraak: Afspraak): string {
  const { extendedProperties: _weg, ...inhoud } = afspraak;
  void _weg;
  return createHash("sha256").update(JSON.stringify(inhoud)).digest("hex").slice(0, 32);
}

/* ------------------------------------------------------------------ */
/* Wat een ronde moet doen                                             */
/* ------------------------------------------------------------------ */

/** Wat de hub onthoudt over één afspraak in iemands agenda. */
export interface Agendaitem {
  kaart_id: string;
  event_id: string;
  afdruk: string;
  etag?: string | null;
}

export type Stap =
  | { wat: "maak"; kaartId: string; afspraak: Afspraak; afdruk: string }
  | { wat: "wijzig"; kaartId: string; eventId: string; afspraak: Afspraak; afdruk: string; vanKaartId: string }
  | { wat: "wis"; kaartId: string; eventId: string };

/**
 * Vergelijkt wat in de agenda hoort met wat er volgens de hub al staat.
 *
 * `opvolger` zegt van een kaart die verbeterd is welke kaart het nu overnam:
 * haar afspraak wordt dan gewijzigd in plaats van gewist en opnieuw gemaakt,
 * zodat ze in Google dezelfde afspraak blijft. Hoogstens `max` stappen;
 * wissen gaat voor, dan wijzigen, dan maken.
 */
export function planRonde(gewenst: { kaartId: string; afspraak: Afspraak }[], items: Agendaitem[], opvolger: Map<string, string>, max = MAX_PER_RONDE): { stappen: Stap[]; rest: number } {
  const wil = new Map(gewenst.map((rij) => [rij.kaartId, rij.afspraak]));
  const heeft = new Map(items.map((item) => [item.kaart_id, item]));
  const wissen: Stap[] = [];
  const wijzigen: Stap[] = [];
  const maken: Stap[] = [];
  const overgenomen = new Set<string>();

  for (const item of items) {
    if (wil.has(item.kaart_id)) continue;
    const nieuw = opvolger.get(item.kaart_id);
    if (nieuw && wil.has(nieuw) && !heeft.has(nieuw) && !overgenomen.has(nieuw)) {
      overgenomen.add(nieuw);
      const afspraak = wil.get(nieuw)!;
      wijzigen.push({ wat: "wijzig", kaartId: nieuw, eventId: item.event_id, afspraak, afdruk: afdrukVan(afspraak), vanKaartId: item.kaart_id });
    } else wissen.push({ wat: "wis", kaartId: item.kaart_id, eventId: item.event_id });
  }
  for (const [kaartId, afspraak] of wil) {
    const afdruk = afdrukVan(afspraak);
    const item = heeft.get(kaartId);
    if (item) {
      if (item.afdruk !== afdruk) wijzigen.push({ wat: "wijzig", kaartId, eventId: item.event_id, afspraak, afdruk, vanKaartId: kaartId });
    } else if (!overgenomen.has(kaartId)) maken.push({ wat: "maak", kaartId, afspraak, afdruk });
  }
  const alle = [...wissen, ...wijzigen, ...maken];
  return { stappen: alle.slice(0, max), rest: Math.max(0, alle.length - max) };
}

/* ------------------------------------------------------------------ */
/* De terugweg: wat iemand in Google wijzigde                          */
/* ------------------------------------------------------------------ */

/** Hoeveel nieuwe kaarten één ronde hoogstens uit de agenda haalt. */
export const MAX_NIEUW_PER_RONDE = 20;
/** Wat in het vakje "afdruk" staat van een afspraak die de hub nog moet herschrijven. */
export const AFDRUK_NIEUW = "nieuw";

/** Wat de hub van een afspraak in de agenda "Gezin" leest. */
export interface Gelezen {
  id: string;
  /** Het merk van Google: verandert bij elke wijziging. */
  etag: string;
  /** De afspraak is gewist. */
  weg: boolean;
  titel: string;
  wanneer: string | null;
  tijdstip: string | null;
  /** De kaart waar de hub ze voor maakte, als ze van de hub komt. */
  kaartId: string | null;
  /** Een afspraak die terugkomt. */
  reeks: boolean;
  /** Eén keer uit een reeks, apart gewijzigd. */
  deel: boolean;
}

const isDagtekst = (tekst: unknown): tekst is string => typeof tekst === "string" && /^\d{4}-\d{2}-\d{2}$/.test(tekst) && Number.isFinite(Date.parse(`${tekst}T00:00:00Z`));
const net = (titel: string) => titel.trim().replace(/\s+/g, " ");

/**
 * Leest één afspraak uit het antwoord van Google. Enkel de titel, de dag en
 * het uur: de rest (plaats, genodigden, beschrijving) neemt de hub niet over.
 */
export function leesAfspraak(ruw: unknown): Gelezen | null {
  if (typeof ruw !== "object" || ruw === null) return null;
  const a = ruw as { id?: unknown; etag?: unknown; status?: unknown; summary?: unknown; start?: { date?: unknown; dateTime?: unknown }; recurrence?: unknown; recurringEventId?: unknown; extendedProperties?: { private?: { jandraKaart?: unknown } } };
  if (typeof a.id !== "string" || !a.id || a.id.length > 1024) return null;
  let wanneer: string | null = null;
  let tijdstip: string | null = null;
  const start = typeof a.start === "object" && a.start !== null ? a.start : {};
  if (isDagtekst(start.date)) wanneer = start.date;
  else if (typeof start.dateTime === "string" && Number.isFinite(Date.parse(start.dateTime))) {
    // Met een zone erbij rekent de hub om naar België; zonder zone staat het uur er al zoals bedoeld.
    const los = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(:\d{2}(\.\d+)?)?$/.exec(start.dateTime);
    const hier = los ? { dag: los[1], uur: los[2] } : inBelgischeTijd(start.dateTime);
    if (isDagtekst(hier.dag)) {
      wanneer = hier.dag;
      tijdstip = hier.uur;
    }
  }
  const kaart = a.extendedProperties?.private?.jandraKaart;
  return {
    id: a.id,
    etag: typeof a.etag === "string" ? a.etag.slice(0, 200) : "",
    weg: a.status === "cancelled",
    titel: typeof a.summary === "string" ? net(a.summary).slice(0, 200) : "",
    wanneer,
    tijdstip,
    kaartId: typeof kaart === "string" && /^[0-9a-f-]{36}$/.test(kaart) ? kaart : null,
    reeks: Array.isArray(a.recurrence) && a.recurrence.length > 0,
    deel: typeof a.recurringEventId === "string" && a.recurringEventId.length > 0,
  };
}

/**
 * Wat iemand in Google aan een afspraak van de hub veranderde, voor zover de
 * hub het kan onthouden: de titel, de dag en het uur. Niets als de kaart en
 * de afspraak hetzelfde zeggen.
 */
export function verschilMet(kaart: Pick<Kaart, "titel" | "wanneer" | "tijdstip">, gelezen: Gelezen): { titel: string; wanneer: string; tijdstip: string | null } | null {
  if (gelezen.weg || !gelezen.wanneer || !gelezen.titel) return null;
  const uur = kaart.tijdstip ? kaart.tijdstip.slice(0, 5) : null;
  if (net(kaart.titel).slice(0, 200) === gelezen.titel && kaart.wanneer === gelezen.wanneer && uur === gelezen.tijdstip) return null;
  return { titel: gelezen.titel, wanneer: gelezen.wanneer, tijdstip: gelezen.tijdstip };
}

/** Of een afspraak die iemand zelf in de agenda "Gezin" zette een kaart wordt: één keer, met een titel en een dag. */
export function wordtKaart(gelezen: Gelezen): boolean {
  return !gelezen.weg && !gelezen.reeks && !gelezen.deel && gelezen.titel.length > 0 && gelezen.wanneer !== null;
}

/** De zin die als bron bij de kaart komt. */
export function zinVoorAgenda(wat: "nieuw" | "gewijzigd", gelezen: { titel: string; wanneer: string; tijdstip: string | null }): string {
  const moment = `${gelezen.wanneer}${gelezen.tijdstip ? ` om ${gelezen.tijdstip}` : ""}`;
  return wat === "nieuw" ? `In Google Agenda gezet: ${gelezen.titel}, ${moment}.` : `In Google Agenda gewijzigd: ${gelezen.titel}, ${moment}.`;
}

/* ------------------------------------------------------------------ */
/* Bezet                                                               */
/* ------------------------------------------------------------------ */

export interface Bezet {
  /** Begin en einde, als tijdstip met zone (ISO). */
  van: string;
  tot: string;
}

/** Leest het antwoord van Google op "wanneer ben je bezet": enkel begin en einde, nooit een titel. */
export function leesBezet(ruw: unknown): Bezet[] {
  const agendas = typeof ruw === "object" && ruw !== null ? (ruw as { calendars?: unknown }).calendars : null;
  if (typeof agendas !== "object" || agendas === null) return [];
  const uit: Bezet[] = [];
  for (const agenda of Object.values(agendas as Record<string, unknown>)) {
    const blokken = typeof agenda === "object" && agenda !== null ? (agenda as { busy?: unknown }).busy : null;
    for (const blok of Array.isArray(blokken) ? blokken : []) {
      const van = typeof blok?.start === "string" ? blok.start : "";
      const tot = typeof blok?.end === "string" ? blok.end : "";
      if (Number.isFinite(Date.parse(van)) && Number.isFinite(Date.parse(tot)) && Date.parse(tot) > Date.parse(van)) uit.push({ van, tot });
    }
  }
  return uit.sort((a, b) => Date.parse(a.van) - Date.parse(b.van));
}

const inBelgie = new Intl.DateTimeFormat("sv-SE", { timeZone: TIJDZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
/** Een tijdstip als dag en uur in België: "2026-12-16" en "14:30". */
export function inBelgischeTijd(tijd: string): { dag: string; uur: string } {
  const [dag, uur] = inBelgie.format(new Date(tijd)).split(" ");
  return { dag, uur: uur.slice(0, 5) };
}

/**
 * De bezette blokken die op één dag vallen, als "09:00–10:30". Wat de hele
 * dag beslaat, heet "de hele dag". Blokken van de hub zelf zitten er niet in:
 * Google wordt enkel naar iemands andere agenda's gevraagd.
 */
export function bezetOp(bezet: Bezet[], dag: string): string[] {
  const uit: string[] = [];
  for (const blok of bezet) {
    const van = inBelgischeTijd(blok.van);
    const tot = inBelgischeTijd(new Date(Date.parse(blok.tot) - 1000).toISOString());
    if (van.dag > dag || tot.dag < dag) continue;
    const begin = van.dag < dag ? "00:00" : van.uur;
    const einde = tot.dag > dag ? "24:00" : inBelgischeTijd(blok.tot).uur === "00:00" ? "24:00" : inBelgischeTijd(blok.tot).uur;
    uit.push(begin === "00:00" && einde === "24:00" ? "de hele dag" : `${begin}–${einde}`);
  }
  return uit;
}

/** Of een kaart met een uur op die dag in een bezet blok valt. */
export function botstMet(bezet: Bezet[], dag: string, tijdstip: string | null): boolean {
  if (!tijdstip) return false;
  const uur = tijdstip.slice(0, 5);
  return bezet.some((blok) => {
    const van = inBelgischeTijd(blok.van);
    const tot = inBelgischeTijd(blok.tot);
    return `${van.dag} ${van.uur}` <= `${dag} ${uur}` && `${dag} ${uur}` < `${tot.dag} ${tot.uur}`;
  });
}

/* ------------------------------------------------------------------ */
/* De toestemming                                                      */
/* ------------------------------------------------------------------ */

export interface Toestemming {
  /** Waarmee de hub een nieuwe toegang haalt; blijft geldig tot iemand ze intrekt. */
  vernieuw: string;
}

export function leesToestemming(tekst: string | null): Toestemming | null {
  if (!tekst) return null;
  try {
    const ruw = JSON.parse(tekst) as { vernieuw?: unknown };
    return typeof ruw.vernieuw === "string" && ruw.vernieuw.length >= 10 ? { vernieuw: ruw.vernieuw } : null;
  } catch {
    return null;
  }
}

/** Welke toestemmingen Google echt gaf: iemand kan er op het scherm van Google een uitvinken. */
export function gegevenBereik(scope: unknown): { agenda: boolean; bezet: boolean } {
  const delen = typeof scope === "string" ? scope.split(/\s+/) : [];
  return { agenda: delen.includes(BEREIK_AGENDA), bezet: delen.includes(BEREIK_BEZET) };
}
