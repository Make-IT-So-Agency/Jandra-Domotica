/**
 * De signalen van Gezin, het deel zonder databank: welke kaart wanneer bij wie
 * op Vandaag komt, wat een pauze doet, en wat een reactie betekent. Zie
 * tests/gezin-signalen.test.ts.
 *
 * Hier zit geen AI in: wie een signaal krijgt en wanneer, is gewone code.
 */

import { dragerOp, type Drager, type Persoon } from "./afspraak";
import { leesVooraf, type Herhaling, type Kaart } from "./geheugen";

/** Vandaag is opgegaan in de planning; de naam bleef waar ze al gebruikt werd. */
export const VANDAAG = "/gezin/planning";

/** Hoeveel nieuwe signalen één persoon per dag hoogstens krijgt; de rest wacht. */
export const PLAFOND = 8;
/** Hoeveel dagen vooraf iets dat vervalt op Vandaag komt. */
export const VERVALT_VOORAF = 30;

export type Signaalsoort = "te_doen" | "gebeurtenis" | "vervalt" | "ritme" | "te_bekijken" | "afspraak";
export type Reactie = "gedaan" | "later" | "niet_nodig" | "kan_niet";

export const REACTIES: Reactie[] = ["gedaan", "later", "niet_nodig", "kan_niet"];
export const REACTIENAMEN: Record<Reactie, string> = {
  gedaan: "Gedaan",
  later: "Later",
  niet_nodig: "Niet nodig",
  kan_niet: "Kan deze week niet",
};

export function isReactie(waarde: string): waarde is Reactie {
  return (REACTIES as string[]).includes(waarde);
}

export interface Signaal {
  id: string;
  kaart_id: string | null;
  voor_persoon_id: string;
  soort: Signaalsoort;
  dag: string;
  tonen_vanaf: string;
  tekst: string;
  reactie: Reactie | null;
  later_tot: string | null;
  created_at: string;
}

export interface Pauze {
  id: string;
  taak_id: string | null;
  van: string;
  tot: string | null;
}

/** Een kaart met wat de planner over haar bron moet weten. */
export interface Signaalkaart {
  kaart: Kaart;
  /** Wie de bron ingaf; null bij iets van buiten. */
  eigenaar: string | null;
  /** Of de bron "enkel voor mij" is. */
  prive: boolean;
}

export interface Gepland {
  kaart_id: string;
  voor_persoon_id: string;
  soort: Exclude<Signaalsoort, "afspraak">;
  dag: string;
  tonen_vanaf: string;
}

export function plus(dag: string, dagen: number): string {
  const moment = new Date(`${dag}T00:00:00Z`);
  moment.setUTCDate(moment.getUTCDate() + dagen);
  return moment.toISOString().slice(0, 10);
}

/** De maandag na deze dag: tot dan zwijgt iets dat "deze week niet kan". */
export function volgendeMaandag(dag: string): string {
  const weekdag = new Date(`${dag}T00:00:00Z`).getUTCDay();
  return plus(dag, ((8 - weekdag) % 7) || 7);
}

function inMaand(jaar: number, maand: number, dag: number): string {
  // Een ritme op de 31ste valt in een korte maand op de laatste dag.
  const laatste = new Date(Date.UTC(jaar, maand + 1, 0)).getUTCDate();
  return new Date(Date.UTC(jaar, maand, Math.min(dag, laatste))).toISOString().slice(0, 10);
}

/**
 * De eerstvolgende keer dat een ritme valt, op of na een dag. Null voor een
 * dagelijks ritme: dat geeft geen signaal, het zou elke dag hetzelfde zeggen.
 */
export function volgendeKeer(start: string, herhaling: Herhaling, vanaf: string): string | null {
  if (herhaling === "dagelijks") return null;
  if (start >= vanaf) return start;
  if (herhaling === "wekelijks" || herhaling === "tweewekelijks") {
    const stap = herhaling === "wekelijks" ? 7 : 14;
    const verschil = Math.round((Date.parse(`${vanaf}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000);
    return plus(start, Math.ceil(verschil / stap) * stap);
  }
  const [jaar, maand, dag] = start.split("-").map(Number);
  const [vanJaar, vanMaand] = vanaf.split("-").map(Number);
  if (herhaling === "maandelijks") {
    const deze = inMaand(vanJaar, vanMaand - 1, dag);
    return deze >= vanaf ? deze : inMaand(vanJaar, vanMaand, dag);
  }
  const ditJaar = inMaand(vanJaar, maand - 1, dag);
  return ditJaar >= vanaf ? ditJaar : inMaand(vanJaar + 1, maand - 1, dag);
}

/**
 * Bij wie een kaart op Vandaag komt, op een dag:
 *   1. iets "enkel voor mij": enkel bij de eigenaar;
 *   2. wie de kaart draagt (samen: bij alle volwassenen);
 *   3. wie fase 1 van haar taak draagt op die dag: die ziet wat eraan komt;
 *   4. wie het ingaf;
 *   5. en anders bij alle volwassenen, zodat niets tussen de plooien valt.
 */
export function voorWie(rij: Signaalkaart, dag: string, dragers: Drager[], personen: Persoon[]): string[] {
  const volwassenen = personen.filter((persoon) => persoon.soort === "volwassene").map((persoon) => persoon.id);
  const { kaart } = rij;
  // Wat de assistent draagt, komt bij niemand op de lijst: hij meldt zich zelf als het zover is.
  if (kaart.draagt_soort === "hub") return [];
  if (rij.prive) return rij.eigenaar && volwassenen.includes(rij.eigenaar) ? [rij.eigenaar] : [];
  if (kaart.draagt_soort === "samen") return volwassenen;
  if (kaart.draagt_soort === "persoon" && kaart.draagt_persoon_id && volwassenen.includes(kaart.draagt_persoon_id)) return [kaart.draagt_persoon_id];
  if (kaart.taak_id) {
    const drager = dragerOp(dragers, kaart.taak_id, 1, dag);
    if (drager?.soort === "samen") return volwassenen;
    if (drager?.soort === "persoon" && drager.persoon_id && volwassenen.includes(drager.persoon_id)) return [drager.persoon_id];
  }
  if (rij.eigenaar && volwassenen.includes(rij.eigenaar)) return [rij.eigenaar];
  return volwassenen;
}

/** Of een taak (of het hele gezin) op pauze staat op een dag. */
export function opPauze(pauzes: Pauze[], taakId: string | null, dag: string): boolean {
  return pauzes.some((pauze) => (pauze.taak_id === null || pauze.taak_id === taakId) && pauze.van <= dag && (pauze.tot === null || pauze.tot >= dag));
}

/**
 * Welke signalen er vandaag moeten staan voor deze kaarten. Twee keer plannen
 * geeft hetzelfde: de databank houdt dubbels tegen.
 *
 *   iets te doen     de avond ervoor; zonder dag meteen
 *   een gebeurtenis  de avond ervoor
 *   iets dat vervalt dertig dagen vooraf
 *   een ritme        de avond voor elke keer (niet voor een dagelijks ritme);
 *                    vroeger of pas op de dag zelf als de kaart dat zegt
 *   iets te bekijken meteen, bij wie het ingaf
 *
 * Een voorgesteld ritme geeft niets tot iemand ja zei. Wat op pauze staat,
 * geeft niets nieuws.
 */
export function planSignalen(kaarten: Signaalkaart[], dragers: Drager[], personen: Persoon[], pauzes: Pauze[], vandaag: string): Gepland[] {
  const gepland: Gepland[] = [];
  const zet = (rij: Signaalkaart, soort: Gepland["soort"], dag: string, tonenVanaf: string, wie?: string[]) => {
    if (tonenVanaf > vandaag) return;
    for (const persoon of wie ?? voorWie(rij, dag, dragers, personen)) {
      gepland.push({ kaart_id: rij.kaart.id, voor_persoon_id: persoon, soort, dag, tonen_vanaf: tonenVanaf });
    }
  };

  for (const rij of kaarten) {
    const { kaart } = rij;
    if (kaart.opgevolgd_door || (kaart.geldig_tot && kaart.geldig_tot < vandaag)) continue;
    if (opPauze(pauzes, kaart.taak_id, vandaag)) continue;

    if (kaart.staat === "te_bekijken") {
      const volwassenen = personen.filter((persoon) => persoon.soort === "volwassene").map((persoon) => persoon.id);
      zet(rij, "te_bekijken", kaart.geldig_van, kaart.geldig_van, rij.eigenaar && volwassenen.includes(rij.eigenaar) ? [rij.eigenaar] : rij.prive ? [] : volwassenen);
      continue;
    }
    if (kaart.staat !== "actief") continue;

    if (kaart.vervalt_op && kaart.vervalt_op >= vandaag) zet(rij, "vervalt", kaart.vervalt_op, plus(kaart.vervalt_op, -VERVALT_VOORAF));

    if (kaart.herhaling) {
      if (!kaart.wanneer) continue;
      const keer = volgendeKeer(kaart.wanneer, kaart.herhaling, vandaag);
      if (keer) zet(rij, "ritme", keer, plus(keer, -leesVooraf(kaart.kenmerken)));
    } else if (kaart.soort === "te_doen") {
      if (kaart.wanneer) zet(rij, "te_doen", kaart.wanneer, plus(kaart.wanneer, -1));
      else zet(rij, "te_doen", kaart.geldig_van, kaart.geldig_van);
    } else if (kaart.soort === "gebeurtenis" && kaart.wanneer && kaart.wanneer >= vandaag) {
      zet(rij, "gebeurtenis", kaart.wanneer, plus(kaart.wanneer, -1));
    }
  }
  return gepland.sort((a, b) => a.dag.localeCompare(b.dag) || a.kaart_id.localeCompare(b.kaart_id));
}

/**
 * Past het plafond toe: per persoon hoogstens zoveel nieuwe signalen per dag.
 * `alVandaag` telt wat die persoon vandaag al kreeg. Het dringendste (de
 * vroegste dag) gaat voor; de rest wacht tot morgen.
 */
export function pasPlafondToe(nieuw: Gepland[], alVandaag: Map<string, number>, plafond = PLAFOND): { door: Gepland[]; uitgesteld: number } {
  const geteld = new Map(alVandaag);
  const door: Gepland[] = [];
  let uitgesteld = 0;
  // Wat een dag heeft, gaat voor op wat er geen heeft; daarbinnen de vroegste dag eerst.
  const metDag = (signaal: Gepland) => (signaal.tonen_vanaf < signaal.dag ? 0 : 1);
  for (const signaal of [...nieuw].sort((a, b) => metDag(a) - metDag(b) || a.dag.localeCompare(b.dag))) {
    const aantal = geteld.get(signaal.voor_persoon_id) ?? 0;
    if (aantal >= plafond) {
      uitgesteld += 1;
      continue;
    }
    geteld.set(signaal.voor_persoon_id, aantal + 1);
    door.push(signaal);
  }
  return { door, uitgesteld };
}

/** Wat een reactie met een signaal doet: is het daarmee afgelopen, of komt het terug, en wanneer. */
export function naReactie(reactie: Reactie, vandaag: string): { later_tot: string | null; klaar: boolean } {
  if (reactie === "later") return { later_tot: plus(vandaag, 1), klaar: false };
  if (reactie === "kan_niet") return { later_tot: volgendeMaandag(vandaag), klaar: false };
  return { later_tot: null, klaar: true };
}

/** Of een signaal nu op Vandaag hoort: al te tonen, niet afgehandeld, en niet uitgesteld tot later. */
export function staatOpVandaag(signaal: Pick<Signaal, "tonen_vanaf" | "reactie" | "later_tot">, vandaag: string): boolean {
  if (signaal.tonen_vanaf > vandaag) return false;
  if (signaal.reactie === "gedaan" || signaal.reactie === "niet_nodig") return false;
  return !signaal.later_tot || signaal.later_tot <= vandaag;
}

/** Een gebeurtenis of een keer van een ritme die voorbij is, hoeft niet meer op Vandaag. Iets te doen blijft staan. */
export function isVerlopen(signaal: Pick<Signaal, "soort" | "dag">, vandaag: string): boolean {
  return (signaal.soort === "gebeurtenis" || signaal.soort === "ritme") && signaal.dag < vandaag;
}

/** Welke knoppen bij een signaal horen, met hun woord: bij een bericht is er enkel "Gezien". */
export function knoppenVoor(soort: Signaalsoort): { reactie: Reactie; naam: string }[] {
  if (soort === "afspraak") return [{ reactie: "gedaan", naam: "Gezien" }];
  if (soort === "te_bekijken") return [{ reactie: "gedaan", naam: "Nagekeken" }, { reactie: "later", naam: "Later" }];
  if (soort === "gebeurtenis") return [{ reactie: "gedaan", naam: "Gezien" }, { reactie: "later", naam: "Later" }];
  const eerste = soort === "vervalt" ? "Geregeld" : "Gedaan";
  return [
    { reactie: "gedaan", naam: eerste },
    { reactie: "later", naam: "Later" },
    { reactie: "niet_nodig", naam: "Niet nodig" },
    { reactie: "kan_niet", naam: "Kan deze week niet" },
  ];
}

export const SIGNAALNAMEN: Record<Signaalsoort, string> = {
  te_doen: "te doen",
  gebeurtenis: "gebeurtenis",
  vervalt: "vervalt",
  ritme: "ritme",
  te_bekijken: "kijk dit na",
  afspraak: "afspraak",
};

/** Wanneer het is, gezien vanaf vandaag: "vandaag", "morgen", "te laat", of leeg voor verder weg. */
export function wanneerKort(dag: string, vandaag: string): string {
  if (dag === vandaag) return "vandaag";
  if (dag === plus(vandaag, 1)) return "morgen";
  return dag < vandaag ? "te laat" : "";
}

export interface Ronde {
  gelopen_op: string;
  nieuw: number;
  uitgesteld: number;
  fout: string | null;
}

/**
 * Als wat je een kaart kan afvinken, ook voor de ander of vóór ze op iemands
 * lijst staat: iets te doen, of een keer van iets dat terugkomt. Een
 * gebeurtenis of een weetje vink je niet af.
 */
export function afvinksoort(kaart: Pick<Kaart, "soort" | "herhaling" | "wanneer">): "te_doen" | "ritme" | null {
  if (kaart.herhaling) return kaart.wanneer ? "ritme" : null;
  return kaart.soort === "te_doen" ? "te_doen" : null;
}

/** Of deze dag een dag van de kaart is: haar eigen dag, of een keer van haar ritme. */
export function isDagVanKaart(kaart: Pick<Kaart, "wanneer" | "herhaling">, dag: string): boolean {
  if (!kaart.wanneer) return false;
  if (!kaart.herhaling) return kaart.wanneer === dag;
  return kaart.herhaling === "dagelijks" ? kaart.wanneer <= dag : volgendeKeer(kaart.wanneer, kaart.herhaling, dag) === dag;
}

/** De sleutel waaronder "afgevinkt op die dag" bijgehouden wordt. */
export const vinksleutel = (kaartId: string, dag: string) => `${kaartId}|${dag}`;

/** De zin onderaan Vandaag over de laatste ronde. */
export function rondeTekst(ronde: Ronde | null, tijd: (moment: string) => string): string {
  if (!ronde) return "De hub heeft nog geen signalen klaargezet.";
  if (ronde.fout) return `Signalen klaarzetten mislukte op ${tijd(ronde.gelopen_op)}: ${ronde.fout}`;
  const delen = [ronde.nieuw === 0 ? "niets nieuws" : ronde.nieuw === 1 ? "1 nieuw signaal" : `${ronde.nieuw} nieuwe signalen`];
  if (ronde.uitgesteld > 0) delen.push(`${ronde.uitgesteld} wachten tot morgen, om het rustig te houden`);
  return `Laatst nagekeken op ${tijd(ronde.gelopen_op)}: ${delen.join(", ")}.`;
}
