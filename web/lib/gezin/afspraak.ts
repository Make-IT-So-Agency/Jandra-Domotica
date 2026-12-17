/**
 * De afspraak van Gezin: wie welke taak draagt, per fase. Bewust zonder
 * databank of sessie erin, zodat elke regel apart te testen valt (zie
 * tests/gezin-afspraak.test.ts).
 *
 * Een taak heeft vijf fasen. Per fase draagt één persoon, of we dragen samen,
 * of de fase is niet van toepassing. Een drager wijzigen overschrijft niets:
 * de oude rij krijgt een einddatum, er komt een nieuwe bij.
 */

/** Het basispad van Gezin. */
export const GEZIN = "/gezin";

export const FASEN = [1, 2, 3, 4, 5] as const;
export type Fase = (typeof FASEN)[number];

export const FASENAMEN: Record<Fase, string> = {
  1: "Anticiperen",
  2: "Opties zoeken",
  3: "Beslissen",
  4: "Monitoren",
  5: "Uitvoeren",
};

export const FASEUITLEG: Record<Fase, string> = {
  1: "zien wat nodig is",
  2: "uitzoeken",
  3: "plannen en kiezen",
  4: "opvolgen",
  5: "het doen",
};

/** De fasen die samen de mentale last zijn: alles behalve het uitvoeren. */
export const DENKFASEN: Fase[] = [1, 2, 3, 4];

export type Dragersoort = "persoon" | "samen" | "nvt";

export interface Persoon {
  id: string;
  naam: string;
  soort: "volwassene" | "kind";
  kleur: "jan" | "sandra" | null;
  volgorde: number;
  gebruiker_id: string | null;
}

export interface Taak {
  id: string;
  naam: string;
  domein: string;
  volgorde: number;
  af_is: string | null;
  actief: boolean;
  /** Hoe vaak het werk van deze taak terugkomt; leeg als ze niet ingedeeld is. */
  hoe_vaak?: HoeVaak | null;
}

export const HOE_VAAK = ["dagelijks", "wekelijks", "af_en_toe"] as const;
export type HoeVaak = (typeof HOE_VAAK)[number];
export const HOE_VAAK_NAMEN: Record<HoeVaak, string> = { dagelijks: "Elke dag", wekelijks: "Elke week", af_en_toe: "Af en toe" };

export function isHoeVaak(waarde: unknown): waarde is HoeVaak {
  return waarde === "dagelijks" || waarde === "wekelijks" || waarde === "af_en_toe";
}

/** Eén rij uit de geschiedenis: wie een fase van een taak droeg, en van wanneer tot wanneer. */
export interface Drager {
  id: string;
  taak_id: string;
  fase: Fase;
  soort: Dragersoort;
  persoon_id: string | null;
  /** Een dag als JJJJ-MM-DD; beide dagen tellen mee. */
  geldig_van: string;
  geldig_tot: string | null;
  gewijzigd_door: string | null;
}

/** Wat je in een vakje kiest: een persoon, samen, of niet van toepassing. */
export interface Keuze {
  soort: Dragersoort;
  persoon_id: string | null;
}

export const SAMEN = "samen";
export const NVT = "nvt";

export function isFase(waarde: number): waarde is Fase {
  return (FASEN as readonly number[]).includes(waarde);
}

/** Een dag als JJJJ-MM-DD, en een die echt bestaat: 30 februari niet. */
export function isDag(waarde: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(waarde)) return false;
  const moment = new Date(`${waarde}T00:00:00Z`);
  return !Number.isNaN(moment.getTime()) && moment.toISOString().slice(0, 10) === waarde;
}

/** De dag van vandaag in België, als JJJJ-MM-DD. */
export function vandaag(nu: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Brussels" }).format(nu);
}

/** Een dag zoals we hem schrijven: 14/12/2026. */
export function dagTekst(dag: string): string {
  const [jaar, maand, dagnummer] = dag.split("-");
  return `${dagnummer}/${maand}/${jaar}`;
}

/**
 * De waarde van een keuzelijst naar een keuze: "samen", "nvt" of het nummer
 * van een volwassene. Null als de waarde niets geldigs is.
 */
export function leesKeuze(waarde: string, personen: Persoon[]): Keuze | null {
  if (waarde === SAMEN) return { soort: "samen", persoon_id: null };
  if (waarde === NVT) return { soort: "nvt", persoon_id: null };
  const persoon = personen.find((kandidaat) => kandidaat.id === waarde && kandidaat.soort === "volwassene");
  return persoon ? { soort: "persoon", persoon_id: persoon.id } : null;
}

/** Het omgekeerde van leesKeuze: wat er in de keuzelijst aangeduid staat. */
export function keuzewaarde(keuze: Keuze | null): string {
  if (!keuze) return "";
  return keuze.soort === "persoon" ? (keuze.persoon_id ?? "") : keuze.soort;
}

export function zelfdeKeuze(a: Keuze | null, b: Keuze | null): boolean {
  if (!a || !b) return a === b;
  return a.soort === b.soort && a.persoon_id === b.persoon_id;
}

/** Geldt deze rij op deze dag? */
export function geldtOp(rij: Drager, dag: string): boolean {
  return rij.geldig_van <= dag && (rij.geldig_tot === null || rij.geldig_tot >= dag);
}

/** Wie een fase van een taak draagt op een dag; null als er die dag niets afgesproken is. */
export function dragerOp(rijen: Drager[], taakId: string, fase: Fase, dag: string): Drager | null {
  return rijen.find((rij) => rij.taak_id === taakId && rij.fase === fase && geldtOp(rij, dag)) ?? null;
}

/** De eerstvolgende wijziging van een vakje na deze dag, als die al vastligt. */
export function gepland(rijen: Drager[], taakId: string, fase: Fase, dag: string): Drager | null {
  const later = rijen
    .filter((rij) => rij.taak_id === taakId && rij.fase === fase && rij.geldig_van > dag)
    .sort((a, b) => a.geldig_van.localeCompare(b.geldig_van));
  return later[0] ?? null;
}

/** Hoe een drager heet in een vakje: de naam, "Samen" of "N.v.t.". */
export function dragernaam(keuze: Keuze | null, personen: Persoon[]): string {
  if (!keuze) return "—";
  if (keuze.soort === "samen") return "Samen";
  if (keuze.soort === "nvt") return "N.v.t.";
  return personen.find((persoon) => persoon.id === keuze.persoon_id)?.naam ?? "Onbekend";
}

/** De klasse voor de kleur van een vakje: die van de persoon, of samen, of niets. */
export function dragerkleur(keuze: Keuze | null, personen: Persoon[]): string {
  if (!keuze || keuze.soort === "nvt") return "nvt";
  if (keuze.soort === "samen") return "samen";
  return personen.find((persoon) => persoon.id === keuze.persoon_id)?.kleur ?? "";
}

export interface Telling {
  /** Per volwassene: in hoeveel vakjes die alleen draagt. */
  perPersoon: { persoon: Persoon; aantal: number }[];
  samen: number;
  nvt: number;
}

/**
 * De telling van blad 1: per volwassene het aantal vakjes, en hoeveel we samen
 * dragen, over de gekozen fasen van de actieve taken op een dag. Standaard de
 * vier denkfasen, zoals de Excel: daar is de mentale last.
 */
export function telling(
  taken: Taak[],
  rijen: Drager[],
  personen: Persoon[],
  dag: string,
  fasen: Fase[] = DENKFASEN,
): Telling {
  const volwassenen = personen.filter((persoon) => persoon.soort === "volwassene").sort((a, b) => a.volgorde - b.volgorde);
  const aantallen = new Map(volwassenen.map((persoon) => [persoon.id, 0]));
  let samen = 0;
  let nvt = 0;
  for (const taak of taken) {
    if (!taak.actief) continue;
    for (const fase of fasen) {
      const drager = dragerOp(rijen, taak.id, fase, dag);
      if (!drager) continue;
      if (drager.soort === "samen") samen += 1;
      else if (drager.soort === "nvt") nvt += 1;
      else if (drager.persoon_id && aantallen.has(drager.persoon_id)) {
        aantallen.set(drager.persoon_id, aantallen.get(drager.persoon_id)! + 1);
      }
    }
  }
  return { perPersoon: volwassenen.map((persoon) => ({ persoon, aantal: aantallen.get(persoon.id) ?? 0 })), samen, nvt };
}

/** De telling voor één soort taak. */
export interface Lastregel {
  soort: HoeVaak | null;
  taken: number;
  telling: Telling;
}

/**
 * De last per soort taak: dezelfde telling van het denkwerk, maar apart voor
 * wat elke dag terugkomt, wat elke week terugkomt en wat af en toe speelt.
 * Een vakje bij een dagelijkse taak weegt anders dan een bij een jaarlijkse.
 * Wat niet ingedeeld is, staat apart; een soort zonder taken valt weg.
 */
export function lastPerSoort(taken: Taak[], rijen: Drager[], personen: Persoon[], dag: string): Lastregel[] {
  const actief = taken.filter((taak) => taak.actief);
  return ([...HOE_VAAK, null] as (HoeVaak | null)[])
    .map((soort) => {
      const groep = actief.filter((taak) => (taak.hoe_vaak ?? null) === soort);
      return { soort, taken: groep.length, telling: telling(groep, rijen, personen, dag) };
    })
    .filter((regel) => regel.taken > 0);
}

export interface Domein {
  naam: string;
  taken: Taak[];
}

/** De taken per domein, in de volgorde van de taken; een domein staat waar zijn eerste taak staat. */
export function perDomein(taken: Taak[]): Domein[] {
  const domeinen: Domein[] = [];
  for (const taak of [...taken].sort((a, b) => a.volgorde - b.volgorde || a.naam.localeCompare(b.naam))) {
    const bestaand = domeinen.find((domein) => domein.naam === taak.domein);
    if (bestaand) bestaand.taken.push(taak);
    else domeinen.push({ naam: taak.domein, taken: [taak] });
  }
  return domeinen;
}

/**
 * De volgorde voor een nieuwe taak: achteraan in haar domein, of in een nieuw
 * domein achteraan. De taken van blad 1 staan per tien, zodat er plaats tussen is.
 */
export function volgordeVoorNieuw(taken: Taak[], domein: string): number {
  const inDomein = taken.filter((taak) => taak.domein === domein);
  if (inDomein.length > 0) return Math.max(...inDomein.map((taak) => taak.volgorde)) + 1;
  return taken.length > 0 ? Math.max(...taken.map((taak) => taak.volgorde)) + 10 : 10;
}

export interface Geschiedenisregel {
  fase: Fase;
  /** De dag waarop de wijziging inging. */
  vanaf: string;
  van: string;
  naar: string;
  door: string | null;
}

/**
 * De geschiedenis van een taak in gewone woorden: elke keer dat een fase van
 * drager wisselde, met de oude en de nieuwe drager. De nieuwste eerst. De
 * eerste rij van een fase is het begin, geen wijziging.
 */
export function geschiedenis(rijen: Drager[], taakId: string, personen: Persoon[]): Geschiedenisregel[] {
  const regels: Geschiedenisregel[] = [];
  for (const fase of FASEN) {
    const vanFase = rijen
      .filter((rij) => rij.taak_id === taakId && rij.fase === fase)
      .sort((a, b) => a.geldig_van.localeCompare(b.geldig_van));
    for (let i = 1; i < vanFase.length; i += 1) {
      regels.push({
        fase,
        vanaf: vanFase[i].geldig_van,
        van: dragernaam(vanFase[i - 1], personen),
        naar: dragernaam(vanFase[i], personen),
        door: vanFase[i].gewijzigd_door,
      });
    }
  }
  return regels.sort((a, b) => b.vanaf.localeCompare(a.vanaf) || a.fase - b.fase);
}
