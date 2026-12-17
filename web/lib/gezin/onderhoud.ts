/**
 * Het onderhoud van het geheugen, het deel zonder databank: welke voorstellen
 * de hub doet (een dubbel, iets dat wellicht niet meer nodig is, een ritme dat
 * te vroeg of te laat komt), en hoe ze leert uit wat het gezin antwoordt.
 * Vaste code, geen AI. Zie tests/gezin-onderhoud.test.ts.
 *
 * Het leren zit per regel, niet per kaart: zegt het gezin drie keer op rij ja
 * op hetzelfde soort voorstel, dan vraagt de hub of ze dat voortaan zelf mag
 * doen; na drie keer nee of ze erover moet zwijgen. Zo vraagt ze gaandeweg
 * minder. Wat ze zelf doet, is altijd terug te draaien, en wie vaak
 * terugdraait, krijgt de vraag terug.
 */

import { GEZIN } from "./afspraak";
import type { Kaart } from "./geheugen";
import { leesVooraf, type Vooraf } from "./geheugen";
import { kern } from "./ritmes";
import { plus, type Signaalkaart } from "./signalen";

export const ONDERHOUD = `${GEZIN}/onderhoud`;

/** Hoeveel vragen de hub tegelijk toont, en hoeveel nieuwe er per nacht bij mogen komen. */
export const MAX_VRAGEN = 5;
export const MAX_NIEUW_PER_NACHT = 30;
/** Na zoveel keer hetzelfde antwoord op rij vraagt de hub of de stand mag wijzigen. */
export const REEKS_VOOR_VRAAG = 3;
/** Zegt iemand "blijf vragen", dan komt die vraag pas na zoveel nieuwe antwoorden terug. */
export const RUST_NA_BLIJF_VRAGEN = 5;
/** Na zoveel keer terugdraaien doet de hub het niet meer zelf. */
export const TERUGDRAAIEN_TOT_VRAGEN = 2;

export type Regelstand = "vragen" | "vanzelf" | "nooit";

export interface Regel {
  /** Wat de hub voorstelt, in één regel voor de instellingen. */
  naam: string;
  /** Hoe zeker de hub van dit soort voorstel is: daarmee kiest ze wat ze eerst vraagt. */
  zekerheid: number;
  /** Of de hub dit ooit zelf mag doen. Waar ze niet zeker van is, blijft ze vragen. */
  magVanzelf: boolean;
  /** Wat ja en nee betekenen, voor de knoppen. */
  ja: string;
  nee: string;
}

export const REGELS = {
  "dubbel:titel-dag": { naam: "Twee kaarten met dezelfde titel op dezelfde dag samenvoegen", zekerheid: 0.9, magVanzelf: true, ja: "Samenvoegen", nee: "Het zijn er twee" },
  "dubbel:titel": { naam: "Twee kaarten met dezelfde titel, zonder dag, samenvoegen", zekerheid: 0.7, magVanzelf: true, ja: "Samenvoegen", nee: "Het zijn er twee" },
  "dubbel:dag-uur": { naam: "Twee afspraken op hetzelfde uur bij dezelfde taak: misschien dezelfde", zekerheid: 0.4, magVanzelf: false, ja: "Samenvoegen", nee: "Het zijn er twee" },
  "vervagen:te-doen-oud": { naam: "Iets te doen dat al een maand voorbij is, uit beeld halen", zekerheid: 0.7, magVanzelf: true, ja: "Uit beeld", nee: "Houden" },
  "vervagen:te-doen-zonder-dag": { naam: "Iets te doen zonder dag dat al twee maanden open staat, uit beeld halen", zekerheid: 0.5, magVanzelf: false, ja: "Uit beeld", nee: "Houden" },
  "vervagen:te-bekijken": { naam: "Iets om te bekijken waar een maand niemand naar keek, uit beeld halen", zekerheid: 0.6, magVanzelf: true, ja: "Uit beeld", nee: "Houden" },
  "tempo:later": { naam: "Een ritme waar jullie telkens “later” op zeggen, pas op de dag zelf tonen", zekerheid: 0.7, magVanzelf: true, ja: "Later tonen", nee: "Laten zoals het is" },
  "tempo:vroeger": { naam: "Een ritme dat telkens te laat afgevinkt wordt, vroeger tonen", zekerheid: 0.7, magVanzelf: true, ja: "Vroeger tonen", nee: "Laten zoals het is" },
  "tempo:genegeerd": { naam: "Een ritme dat drie keer bleef liggen, stoppen", zekerheid: 0.5, magVanzelf: false, ja: "Stoppen", nee: "Houden" },
} as const satisfies Record<string, Regel>;

export type Regelnaam = keyof typeof REGELS;

export function isRegel(waarde: unknown): waarde is Regelnaam {
  return typeof waarde === "string" && Object.prototype.hasOwnProperty.call(REGELS, waarde);
}

/** Wat een regel bij een ja doet. */
export type Ingreep = { wat: "samenvoegen"; houd: string } | { wat: "vervagen" } | { wat: "vooraf"; dagen: Vooraf } | { wat: "stoppen" };

export interface Voorstel {
  sleutel: string;
  regel: Regelnaam;
  /** De kaart waar iets mee gebeurt bij een ja. */
  kaart_id: string;
  /** Bij een dubbel: de kaart die blijft. */
  ander_kaart_id: string | null;
  /** Waarom de hub dit voorstelt: een vaste zin van de code. */
  reden: string;
  ingreep: Ingreep;
  /** Gaat over iets "enkel voor mij": dat doet de hub nooit vanzelf, wat de regel ook zegt. */
  prive: boolean;
}

/** Eén keer van een ritme, met wat het gezin ermee deed. */
export interface Keer {
  kaart_id: string;
  dag: string;
  /** Iemand zei "later". */
  later: boolean;
  /** De dag waarop het afgevinkt werd, als dat gebeurde. */
  gedaan_op: string | null;
  /** Er kwam een reactie, welke ook. */
  gereageerd: boolean;
}

const geldt = (kaart: Kaart, vandaag: string) => !kaart.opgevolgd_door && (!kaart.geldig_tot || kaart.geldig_tot >= vandaag);
const uur = (kaart: Kaart) => (kaart.tijdstip ? kaart.tijdstip.slice(0, 5) : null);
const dagTekst = (dag: string) => `${dag.slice(8, 10)}/${dag.slice(5, 7)}/${dag.slice(0, 4)}`;

/** Welke van twee dubbels blijft: wie het meest zegt, en anders de oudste. */
function houd(a: Kaart, b: Kaart): [blijft: Kaart, weg: Kaart] {
  const gewicht = (kaart: Kaart) => kaart.tekst.trim().length + (kaart.draagt_soort ? 50 : 0) + (kaart.taak_id ? 50 : 0) + (kaart.tijdstip ? 20 : 0);
  if (gewicht(a) !== gewicht(b)) return gewicht(a) > gewicht(b) ? [a, b] : [b, a];
  return a.created_at <= b.created_at ? [a, b] : [b, a];
}

/**
 * Zoekt wat de hub kan voorstellen. Een dubbel enkel tussen kaarten die
 * dezelfde mensen zien (allebei van het gezin, of allebei "enkel voor mij" van
 * dezelfde persoon): een voorstel mag niets verraden.
 */
export function zoekVoorstellen(kaarten: Signaalkaart[], historie: Keer[], vandaag: string): Voorstel[] {
  const uit: Voorstel[] = [];
  const geldig = kaarten.filter((rij) => geldt(rij.kaart, vandaag));
  const isPrive = new Set(kaarten.filter((rij) => rij.prive).map((rij) => rij.kaart.id));
  const kring = (rij: Signaalkaart) => (rij.prive ? `prive:${rij.eigenaar ?? ""}` : "gezin");

  // Dubbels.
  const actief = geldig.filter((rij) => rij.kaart.staat === "actief");
  const gepaard = new Set<string>();
  const paar = (regel: Regelnaam, a: Kaart, b: Kaart, reden: (blijft: Kaart, weg: Kaart) => string) => {
    if (gepaard.has(a.id) || gepaard.has(b.id)) return;
    gepaard.add(a.id).add(b.id);
    const [blijft, weg] = houd(a, b);
    uit.push({ sleutel: `${regel}:${[a.id, b.id].sort().join(":")}`, regel, kaart_id: weg.id, ander_kaart_id: blijft.id, reden: reden(blijft, weg), ingreep: { wat: "samenvoegen", houd: blijft.id }, prive: isPrive.has(a.id) });
  };
  for (let i = 0; i < actief.length; i += 1) {
    for (let j = i + 1; j < actief.length; j += 1) {
      const [a, b] = [actief[i], actief[j]];
      if (kring(a) !== kring(b) || a.kaart.soort !== b.kaart.soort) continue;
      const zelfdeTitel = kern(a.kaart.titel).length >= 3 && kern(a.kaart.titel) === kern(b.kaart.titel);
      const zelfdeDag = !!a.kaart.wanneer && a.kaart.wanneer === b.kaart.wanneer;
      if (zelfdeTitel && zelfdeDag && (a.kaart.herhaling ?? "") === (b.kaart.herhaling ?? "") && (!uur(a.kaart) || !uur(b.kaart) || uur(a.kaart) === uur(b.kaart))) {
        paar("dubbel:titel-dag", a.kaart, b.kaart, (blijft) => `“${blijft.titel}” staat twee keer op ${dagTekst(blijft.wanneer!)}.`);
      } else if (zelfdeTitel && !a.kaart.wanneer && !b.kaart.wanneer && !a.kaart.herhaling && !b.kaart.herhaling) {
        paar("dubbel:titel", a.kaart, b.kaart, (blijft) => `“${blijft.titel}” staat twee keer in het geheugen.`);
      } else if (!zelfdeTitel && zelfdeDag && a.kaart.soort === "gebeurtenis" && uur(a.kaart) && uur(a.kaart) === uur(b.kaart) && a.kaart.taak_id && a.kaart.taak_id === b.kaart.taak_id) {
        paar("dubbel:dag-uur", a.kaart, b.kaart, (blijft, weg) => `“${weg.titel}” en “${blijft.titel}” vallen allebei op ${dagTekst(blijft.wanneer!)} om ${uur(blijft)}, bij dezelfde taak. Is dat dezelfde afspraak?`);
      }
    }
  }

  // Wat wellicht niet meer nodig is.
  for (const { kaart } of geldig) {
    if (gepaard.has(kaart.id) || kaart.herhaling) continue;
    const vervaag = (regel: Regelnaam, reden: string) => uit.push({ sleutel: `${regel}:${kaart.id}`, regel, kaart_id: kaart.id, ander_kaart_id: null, reden, ingreep: { wat: "vervagen" }, prive: isPrive.has(kaart.id) });
    if (kaart.staat === "te_bekijken") {
      if (kaart.geldig_van < plus(vandaag, -30)) vervaag("vervagen:te-bekijken", `“${kaart.titel}” wacht al sinds ${dagTekst(kaart.geldig_van)} op iemand die ernaar kijkt.`);
    } else if (kaart.soort === "te_doen") {
      if (kaart.wanneer && kaart.wanneer < plus(vandaag, -30)) vervaag("vervagen:te-doen-oud", `“${kaart.titel}” moest op ${dagTekst(kaart.wanneer)} gebeuren en staat nog open.`);
      else if (!kaart.wanneer && kaart.geldig_van < plus(vandaag, -60)) vervaag("vervagen:te-doen-zonder-dag", `“${kaart.titel}” staat al sinds ${dagTekst(kaart.geldig_van)} open, zonder dag.`);
    }
  }

  // Ritmes die te vroeg, te laat of voor niets komen.
  const perKaart = new Map<string, Keer[]>();
  for (const keer of historie) perKaart.set(keer.kaart_id, [...(perKaart.get(keer.kaart_id) ?? []), keer]);
  for (const { kaart } of actief) {
    if (!kaart.herhaling) continue;
    const keren = (perKaart.get(kaart.id) ?? []).filter((keer) => keer.dag <= vandaag).sort((a, b) => a.dag.localeCompare(b.dag));
    const vooraf = leesVooraf(kaart.kenmerken);
    const tempo = (regel: Regelnaam, sinds: string, reden: string, ingreep: Ingreep) => uit.push({ sleutel: `${regel}:${kaart.id}:${sinds}`, regel, kaart_id: kaart.id, ander_kaart_id: null, reden, ingreep, prive: isPrive.has(kaart.id) });
    const oud = keren.filter((keer) => keer.dag < plus(vandaag, -7)).slice(-3);
    const laatste = keren.slice(-2);
    if (oud.length === 3 && oud.every((keer) => !keer.gereageerd)) {
      tempo("tempo:genegeerd", oud[2].dag, `“${kaart.titel}” bleef de laatste drie keren liggen: niemand reageerde. Is het nog nodig?`, { wat: "stoppen" });
    } else if (laatste.length === 2 && laatste.every((keer) => keer.gedaan_op !== null && keer.gedaan_op > keer.dag) && vooraf < 7) {
      const dagen: Vooraf = vooraf === 0 ? 1 : vooraf === 1 ? 3 : 7;
      tempo("tempo:vroeger", laatste[1].dag, `“${kaart.titel}” vinkten jullie de laatste twee keren pas af na de dag zelf. Zal de hub het ${dagen === 1 ? "de avond vooraf" : `${dagen} dagen vooraf`} tonen?`, { wat: "vooraf", dagen });
    } else if (laatste.length === 2 && laatste.every((keer) => keer.later) && vooraf > 0) {
      tempo("tempo:later", laatste[1].dag, `Op “${kaart.titel}” zeiden jullie de laatste twee keren “later”. Zal de hub het pas op de dag zelf tonen?`, { wat: "vooraf", dagen: 0 });
    }
  }
  return uit;
}

/* ------------------------------------------------------------------ */
/* Leren uit de antwoorden                                             */
/* ------------------------------------------------------------------ */

/** Wat de hub over één regel bijhoudt. */
export interface Regelgeheugen {
  regel: Regelnaam;
  ja: number;
  nee: number;
  /** Hoeveel keer op rij hetzelfde antwoord: positief voor ja, negatief voor nee. */
  reeks: number;
  stand: Regelstand;
  meta_na: number;
  teruggedraaid: number;
}

export const beginstand = (regel: Regelnaam): Regelgeheugen => ({ regel, ja: 0, nee: 0, reeks: 0, stand: "vragen", meta_na: 0, teruggedraaid: 0 });

/** Wat de regel onthoudt na een antwoord. */
export function naAntwoord(geheugen: Regelgeheugen, antwoord: "ja" | "nee"): Regelgeheugen {
  const reeks = antwoord === "ja" ? Math.max(geheugen.reeks, 0) + 1 : Math.min(geheugen.reeks, 0) - 1;
  return { ...geheugen, ja: geheugen.ja + (antwoord === "ja" ? 1 : 0), nee: geheugen.nee + (antwoord === "nee" ? 1 : 0), reeks };
}

/**
 * Wat de regel onthoudt nadat iemand terugdraaide wat de hub deed. Dat telt
 * als een nee. Deed de hub het zelf en gebeurt dit voor de tweede keer, dan
 * gaat ze weer vragen.
 */
export function naTerugdraaien(geheugen: Regelgeheugen, wasVanzelf: boolean): Regelgeheugen {
  const na = naAntwoord({ ...geheugen, ja: Math.max(0, geheugen.ja - (wasVanzelf ? 0 : 1)) }, "nee");
  if (!wasVanzelf) return na;
  const teruggedraaid = geheugen.teruggedraaid + 1;
  return teruggedraaid >= TERUGDRAAIEN_TOT_VRAGEN ? { ...na, stand: "vragen", teruggedraaid: 0, meta_na: na.ja + na.nee + RUST_NA_BLIJF_VRAGEN } : { ...na, teruggedraaid };
}

/**
 * Of de hub mag vragen de stand te wijzigen: na drie keer ja op rij "zal ik
 * dit voortaan zelf doen?", na drie keer nee op rij "zal ik hierover
 * zwijgen?". Enkel als de regel nog op vragen staat, en niet te snel na een
 * "blijf vragen".
 */
export function metavraag(geheugen: Regelgeheugen): "vanzelf" | "nooit" | null {
  if (geheugen.stand !== "vragen" || geheugen.ja + geheugen.nee < geheugen.meta_na) return null;
  if (geheugen.reeks >= REEKS_VOOR_VRAAG && REGELS[geheugen.regel].magVanzelf) return "vanzelf";
  if (geheugen.reeks <= -REEKS_VOOR_VRAAG) return "nooit";
  return null;
}

/** Het antwoord op zo'n vraag: de nieuwe stand, of nog even blijven vragen. */
export function naMetavraag(geheugen: Regelgeheugen, keuze: Regelstand): Regelgeheugen {
  if (keuze === "vanzelf" && !REGELS[geheugen.regel].magVanzelf) return geheugen;
  if (keuze === "vragen") return { ...geheugen, stand: "vragen", reeks: 0, teruggedraaid: 0, meta_na: geheugen.ja + geheugen.nee + RUST_NA_BLIJF_VRAGEN };
  return { ...geheugen, stand: keuze, reeks: 0, teruggedraaid: 0 };
}

/**
 * Welke open vragen de hub nu toont: de zekerste eerst, hoogstens vijf. Waar
 * ze niet zeker van is, komt achteraan en krijgt het merk "niet zeker".
 */
export function kiesVragen<T extends { regel: Regelnaam; created_at: string }>(open: T[], max = MAX_VRAGEN): { tonen: T[]; rest: number } {
  const gesorteerd = [...open].sort((a, b) => REGELS[b.regel].zekerheid - REGELS[a.regel].zekerheid || a.created_at.localeCompare(b.created_at));
  return { tonen: gesorteerd.slice(0, max), rest: Math.max(0, gesorteerd.length - max) };
}

export const isZeker = (regel: Regelnaam) => REGELS[regel].zekerheid >= 0.6;

/** De namen van de standen, voor het scherm. */
export const STANDNAMEN: Record<Regelstand, string> = { vragen: "Vraag het mij", vanzelf: "Doe het zelf", nooit: "Vraag het niet meer" };
