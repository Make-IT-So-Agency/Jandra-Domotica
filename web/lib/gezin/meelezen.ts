/**
 * Meelezen: de hub maakt kaarten van wat andere delen van de app al
 * bijhouden. Het deel zonder databank: wat er uit Opvang en uit het
 * woningdossier in het geheugen hoort, en wat een ronde daarvoor moet doen.
 * Vaste code, geen AI. Zie tests/gezin-meelezen.test.ts.
 *
 * Wat meegelezen is, blijft herkenbaar: de bron zegt waar het vandaan komt,
 * en een ronde maakt enkel een nieuwe versie van een kaart als de bron
 * wijzigde. Wie zo'n kaart wist, krijgt ze niet vanzelf terug.
 */

import { createHash } from "node:crypto";

import { GEZIN } from "./afspraak";
import type { Kaartsoort } from "./geheugen";
import { plus } from "./signalen";

export const MEELEZEN = `${GEZIN}/meelezen`;

export const MEELEESBRONNEN = ["opvang", "woning"] as const;
export type Meeleesbron = (typeof MEELEESBRONNEN)[number];

export const BRONNAMEN: Record<Meeleesbron, { naam: string; afzender: string; uitleg: string }> = {
  opvang: {
    naam: "Opvang",
    afzender: "Opvang",
    uitleg: "De dagen waarop de kinderen ingeschreven zijn in de opvang, of op de reservelijst staan. Eén kaart per dag, voor de komende twee maanden.",
  },
  woning: {
    naam: "Woningdossier",
    afzender: "Woningdossier",
    uitleg: "Het onderhoud van het huis (met de dag waarop het weer moet) en de garanties (met de dag waarop ze vervallen).",
  },
};

export function isMeeleesbron(waarde: unknown): waarde is Meeleesbron {
  return waarde === "opvang" || waarde === "woning";
}

/** Hoeveel dagen vooruit de hub opvangdagen meeleest, en hoeveel kaarten één ronde hoogstens schrijft. */
export const OPVANG_DAGEN_VOORUIT = 62;
export const MAX_PER_MEELEESRONDE = 80;

/** Wat er volgens een bron in het geheugen hoort. */
export interface Gewenst {
  sleutel: string;
  bron: Meeleesbron;
  /** De zin die als bron bij de kaart komt: wat de hub las, en waar. */
  zin: string;
  soort: Kaartsoort;
  titel: string;
  tekst: string;
  wanneer: string | null;
  vervalt_op: string | null;
  /** Een stuk van de naam van de taak waar het bij hoort. */
  taak: string;
  dingen: string[];
  afdruk: string;
}

const afdrukVan = (wat: Omit<Gewenst, "afdruk" | "zin" | "bron" | "sleutel">) => createHash("sha256").update(JSON.stringify(wat)).digest("hex").slice(0, 32);
const dagTekst = (dag: string) => `${dag.slice(8, 10)}/${dag.slice(5, 7)}/${dag.slice(0, 4)}`;
const metAfdruk = (wat: Omit<Gewenst, "afdruk">): Gewenst => {
  const { zin: _zin, bron: _bron, sleutel: _sleutel, ...inhoud } = wat;
  void _zin;
  void _bron;
  void _sleutel;
  return { ...wat, afdruk: afdrukVan(inhoud) };
};

/* ------------------------------------------------------------------ */
/* Opvang                                                              */
/* ------------------------------------------------------------------ */

/** Eén tegel uit de kalender van de opvang. */
export interface Opvangslot {
  kind: string;
  datum: string;
  /** Het moment, al leesbaar: "voormiddag", "naschools". */
  moment: string;
  locatie: string;
  staat: string;
}

/** De voornaam: zo heet het kind ook in de hub. */
const voornaam = (naam: string) => naam.trim().split(/\s+/)[0] ?? naam.trim();

function opsomming(namen: string[]): string {
  if (namen.length <= 1) return namen[0] ?? "";
  return `${namen.slice(0, -1).join(", ")} en ${namen[namen.length - 1]}`;
}

/**
 * De opvangdagen als kaarten: één gebeurtenis per dag, met per kind de
 * momenten. Enkel waar een kind ingeschreven is of op de reservelijst staat,
 * van vandaag tot twee maanden vooruit.
 */
export function uitOpvang(slots: Opvangslot[], vandaag: string): Gewenst[] {
  const tot = plus(vandaag, OPVANG_DAGEN_VOORUIT);
  const perDag = new Map<string, Opvangslot[]>();
  for (const slot of slots) {
    if (slot.staat !== "ingeschreven" && slot.staat !== "reservelijst") continue;
    if (slot.datum < vandaag || slot.datum > tot) continue;
    perDag.set(slot.datum, [...(perDag.get(slot.datum) ?? []), slot]);
  }
  const uit: Gewenst[] = [];
  for (const [datum, lijst] of [...perDag.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const kinderen = [...new Set(lijst.map((slot) => voornaam(slot.kind)))].sort((a, b) => a.localeCompare(b, "nl"));
    const regels = kinderen.map((kind) => {
      const momenten = lijst
        .filter((slot) => voornaam(slot.kind) === kind)
        .sort((a, b) => a.moment.localeCompare(b.moment, "nl") || a.locatie.localeCompare(b.locatie, "nl"))
        .map((slot) => `${slot.moment}${slot.locatie ? ` (${slot.locatie})` : ""}${slot.staat === "reservelijst" ? " – reservelijst" : ""}`);
      return `${kind}: ${[...new Set(momenten)].join(", ")}`;
    });
    const reserve = lijst.some((slot) => slot.staat === "reservelijst");
    uit.push(
      metAfdruk({
        sleutel: `opvang:${datum}`,
        bron: "opvang",
        zin: `Gelezen in Opvang op ${dagTekst(vandaag)}: opvang op ${dagTekst(datum)}. ${regels.join(". ")}.`,
        soort: "gebeurtenis",
        titel: `Opvang ${opsomming(kinderen)}${reserve && lijst.every((slot) => slot.staat === "reservelijst") ? " (reservelijst)" : ""}`,
        tekst: regels.join("\n"),
        wanneer: datum,
        vervalt_op: null,
        taak: "school",
        dingen: kinderen,
      }),
    );
  }
  return uit;
}

/* ------------------------------------------------------------------ */
/* Woningdossier                                                       */
/* ------------------------------------------------------------------ */

export interface Woningonderhoud {
  id: number;
  wat: string;
  /** "elk jaar", "om de 2 jaar". */
  hoeVaak: string;
  /** De dag waarop het weer moet; leeg als het nog nooit gebeurde. */
  volgende: string | null;
  opmerking: string | null;
}

export interface Woninggarantie {
  id: number;
  wat: string;
  einde: string;
  opmerking: string | null;
}

/**
 * Het onderhoud en de garanties van het huis als kaarten. Onderhoud wordt
 * iets te doen op de dag dat het weer moet; wat nog nooit gebeurde, heeft
 * geen dag. Een garantie wordt een weetje dat vervalt; wat al vervallen is,
 * blijft weg.
 */
export function uitWoning(huis: string, onderhoud: Woningonderhoud[], garanties: Woninggarantie[], vandaag: string): Gewenst[] {
  const uit: Gewenst[] = [];
  for (const rij of onderhoud) {
    const tekst = [rij.hoeVaak, rij.volgende ? "" : "Nog nooit gedaan volgens het woningdossier.", rij.opmerking?.trim() ?? ""].filter(Boolean).join("\n").slice(0, 1000);
    uit.push(
      metAfdruk({
        sleutel: `woning:onderhoud:${rij.id}`,
        bron: "woning",
        zin: `Gelezen in het woningdossier van ${huis} op ${dagTekst(vandaag)}: ${rij.wat.trim()}, ${rij.hoeVaak}${rij.volgende ? `, weer te doen op ${dagTekst(rij.volgende)}` : ", nog nooit gedaan"}.`,
        soort: "te_doen",
        titel: `Onderhoud: ${rij.wat.trim()}`.slice(0, 200),
        tekst,
        wanneer: rij.volgende,
        vervalt_op: null,
        taak: "onderhoud huis",
        dingen: [],
      }),
    );
  }
  for (const rij of garanties) {
    if (rij.einde < vandaag) continue;
    uit.push(
      metAfdruk({
        sleutel: `woning:garantie:${rij.id}`,
        bron: "woning",
        zin: `Gelezen in het woningdossier van ${huis} op ${dagTekst(vandaag)}: garantie op ${rij.wat.trim()}, tot ${dagTekst(rij.einde)}.`,
        soort: "weetje",
        titel: `Garantie: ${rij.wat.trim()}`.slice(0, 200),
        tekst: (rij.opmerking?.trim() ?? "").slice(0, 1000),
        wanneer: null,
        vervalt_op: rij.einde,
        taak: "onderhoud huis",
        dingen: [],
      }),
    );
  }
  return uit;
}

/* ------------------------------------------------------------------ */
/* Wat een ronde moet doen                                             */
/* ------------------------------------------------------------------ */

/** Wat de hub onthoudt over één meegelezen ding. */
export interface Meeleesrij {
  sleutel: string;
  kaart_id: string | null;
  afdruk: string;
}

export interface Meeleesplan {
  nieuw: Gewenst[];
  gewijzigd: { gewenst: Gewenst; rij: Meeleesrij }[];
  /** Wat de bron niet meer zegt: de kaart krijgt een einde. */
  weg: Meeleesrij[];
  rest: number;
}

/**
 * Vergelijkt wat een bron zegt met wat de hub er al van onthield. Enkel de
 * rijen van deze bron tellen mee. Hoogstens `max` kaarten schrijven per
 * ronde; de rest volgt de volgende nacht.
 */
export function planMeelezen(bron: Meeleesbron, gewenst: Gewenst[], bestaand: Meeleesrij[], max = MAX_PER_MEELEESRONDE): Meeleesplan {
  const eigen = bestaand.filter((rij) => rij.sleutel.startsWith(`${bron}:`));
  const heeft = new Map(eigen.map((rij) => [rij.sleutel, rij]));
  const wil = new Set(gewenst.map((rij) => rij.sleutel));
  const nieuw = gewenst.filter((rij) => !heeft.has(rij.sleutel));
  const gewijzigd = gewenst.flatMap((rij) => {
    const oud = heeft.get(rij.sleutel);
    return oud && oud.afdruk !== rij.afdruk ? [{ gewenst: rij, rij: oud }] : [];
  });
  const weg = eigen.filter((rij) => !wil.has(rij.sleutel));
  const ruimteNieuw = Math.max(0, max - gewijzigd.length);
  return { nieuw: nieuw.slice(0, ruimteNieuw), gewijzigd: gewijzigd.slice(0, max), weg, rest: Math.max(0, gewijzigd.length - max) + Math.max(0, nieuw.length - ruimteNieuw) };
}
