/**
 * De gezinschat en de vraag aan de ander, het deel zonder databank: wanneer
 * de hub leest, wanneer ze antwoordt, waarover ze zelf begint, en hoe een
 * vraag aan de ander eruitziet. Zie tests/gezin-gezinschat.test.ts.
 *
 * De regels, zoals afgesproken:
 * - de hub leest alles, maar pas als het enkele minuten stil is, in één keer;
 * - ze antwoordt enkel als je haar aanspreekt of als ze iets onthield;
 * - ze begint zelf hoogstens één keer per dag, enkel over iets dat niemand
 *   draagt of dat botst in de agenda, en over elk punt maar één keer;
 * - een vraag aan de ander krijgt ja, nee of later; na twee dagen zonder
 *   antwoord krijgt de vrager een seintje, de ander geen tweede.
 */

import { spreektAan } from "./assistent";
import type { Persoon } from "./afspraak";
import { plus } from "./signalen";
import type { Weekdag } from "./week";

/** De gezinschat staat sinds de stroom op één pagina, samen met het eigen gesprek met de hub. */
export const GEZINSCHAT = "/gezin";

/**
 * In de stroom leest de hub mee zodra het even stil is: zoveel seconden na het
 * laatste bericht. De ronde om de paar minuten blijft het vangnet, met
 * STIL_SECONDEN.
 */
export const STROOM_STIL_SECONDEN = 25;

/** Zo lang moet het stil zijn voor de hub leest wat nieuw is. */
export const STIL_SECONDEN = 180;
/** Na zoveel pogingen laat de hub een stuk gesprek rusten. */
export const MAX_LEESPOGINGEN = 3;
/** Hoeveel punten de hub in één keer aansnijdt als ze zelf begint. */
export const MAX_BEGINPUNTEN = 3;
/** Na zoveel dagen zonder antwoord krijgt de vrager een seintje. */
export const SEINTJE_NA_DAGEN = 2;
export const MAX_VRAAG = 500;

/** Of een bericht de assistent aanspreekt, met de naam die nu geldt: "hub, …", "@Bert", "wat denk je, Bert?". */
export function aangesproken(tekst: string, roep: string): boolean {
  return spreektAan(tekst, roep);
}

/**
 * Het stuk gesprek dat de hub leest, als één tekst: elke regel begint met wie
 * het zei. Is een regel een antwoord op een ander bericht, dan staat dat
 * bericht er kort tussen haakjes bij, zodat "ja, doe maar" ook begrepen wordt.
 */
export function gesprekstekst(regels: { persoon_id: string | null; tekst: string; antwoord_op?: string | null }[], personen: Persoon[], citaten: Map<string, string> = new Map()): string {
  const naam = (id: string | null) => personen.find((persoon) => persoon.id === id)?.naam ?? "Iemand";
  return regels
    .filter((regel) => regel.tekst.trim())
    .map((regel) => {
      const citaat = regel.antwoord_op ? citaten.get(regel.antwoord_op) : undefined;
      return `${naam(regel.persoon_id)}${citaat ? ` ${citaat}` : ""}: ${regel.tekst.trim()}`;
    })
    .join("\n");
}

export interface Beginpunt {
  kaart_id: string;
  dag: string;
  soort: "niemand" | "botst";
  /** Bij een botsing: de andere kaart. */
  met_id: string | null;
  titel: string;
  met_titel: string | null;
  /** Bij een botsing: wie de twee draagt. */
  drager: string;
}

function minuten(tijdstip: string | null): number | null {
  const gevonden = /^(\d{1,2}):(\d{2})/.exec(tijdstip ?? "");
  return gevonden ? Number(gevonden[1]) * 60 + Number(gevonden[2]) : null;
}

/**
 * Waarover de hub zelf mag beginnen: wat op een dag valt en door niemand
 * gedragen wordt, en twee dingen van dezelfde persoon binnen het uur van
 * elkaar. Wat al eens gevraagd is, komt niet terug. De dichtste dag eerst.
 */
export function beginpunten(dagen: Weekdag[], alGevraagd: Set<string>, max = MAX_BEGINPUNTEN): Beginpunt[] {
  const punten: Beginpunt[] = [];
  for (const dag of dagen) {
    for (const item of dag.items) {
      if (!item.drager && !alGevraagd.has(`${item.kaart.id}:${dag.dag}`)) {
        punten.push({ kaart_id: item.kaart.id, dag: dag.dag, soort: "niemand", met_id: null, titel: item.kaart.titel, met_titel: null, drager: "" });
      }
    }
    for (let i = 0; i < dag.items.length; i += 1) {
      for (let j = i + 1; j < dag.items.length; j += 1) {
        const [a, b] = [dag.items[i], dag.items[j]];
        const [van, tot] = [minuten(a.kaart.tijdstip), minuten(b.kaart.tijdstip)];
        if (!a.drager || a.samen || a.kaart.draagt_soort === "hub" || a.drager !== b.drager || van === null || tot === null || Math.abs(van - tot) >= 60) continue;
        if (alGevraagd.has(`${a.kaart.id}:${dag.dag}`) && alGevraagd.has(`${b.kaart.id}:${dag.dag}`)) continue;
        punten.push({ kaart_id: a.kaart.id, dag: dag.dag, soort: "botst", met_id: b.kaart.id, titel: a.kaart.titel, met_titel: b.kaart.titel, drager: a.drager });
      }
    }
  }
  return punten.slice(0, max);
}

const WEEKDAGEN = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];

function dagwoord(dag: string, vandaag: string): string {
  if (dag === vandaag) return "vandaag";
  if (dag === plus(vandaag, 1)) return "morgen";
  return WEEKDAGEN[new Date(`${dag}T00:00:00Z`).getUTCDay()];
}

/** Wat de hub zegt als ze zelf begint. Vaste zinnen: hier komt geen AI aan te pas. */
export function begintekst(punten: Beginpunt[], vandaag: string): string {
  const zinnen = punten.map((punt) =>
    punt.soort === "niemand"
      ? `Wie neemt “${punt.titel}” (${dagwoord(punt.dag, vandaag)})? Dat draagt nog niemand.`
      : `“${punt.titel}” en “${punt.met_titel}” vallen ${dagwoord(punt.dag, vandaag)} vlak na elkaar, allebei bij ${punt.drager}. Lukt dat, of neemt iemand er één over?`,
  );
  return zinnen.join("\n");
}

/** De sleutels van wat de hub al vroeg, uit haar eerdere regels. */
export function leesBeginpunten(ruw: unknown): Beginpunt[] {
  const punten = (ruw as { punten?: unknown } | null)?.punten;
  if (!Array.isArray(punten)) return [];
  return punten.filter((punt): punt is Beginpunt => typeof punt?.kaart_id === "string" && typeof punt?.dag === "string" && (punt?.soort === "niemand" || punt?.soort === "botst"));
}

/* ------------------------------------------------------------------ */
/* Een vraag aan de ander                                              */
/* ------------------------------------------------------------------ */

/**
 * Herkent "vraag Sandra of ze de zwemzak klaarzet" in een bericht aan de hub.
 * Geeft aan wie en wat, of null als het geen vraag aan een andere volwassene
 * is. Vaste regel, geen AI: zo vertrekt er nooit iets dat je niet letterlijk
 * vroeg.
 */
export function leesVraagAan(tekst: string, personen: Persoon[], zelf: string, roep = "hub"): { aan: Persoon; tekst: string } | null {
  const aanhef = roep.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const gevonden = new RegExp(`^\\s*(?:@?${aanhef}[,:]?\\s+)?vraag\\s+(?:eens\\s+)?(?:aan\\s+)?@?(\\p{L}+)\\s+(.+)$`, "isu").exec(tekst);
  if (!gevonden) return null;
  const aan = personen.find((persoon) => persoon.soort === "volwassene" && persoon.id !== zelf && persoon.naam.toLowerCase() === gevonden[1].toLowerCase());
  // "of ze komt" wordt "of je komt": de vraag komt bij die persoon zelf aan.
  const wat = gevonden[2].trim().replace(/\s+/g, " ").replace(/^(of|wanneer|waar|hoe|waarom|wat)\s+(ze|zij|hij)\s+/i, "$1 je ");
  if (!aan || wat.length < 3 || wat.length > MAX_VRAAG) return null;
  return { aan, tekst: wat };
}

export interface Vraag {
  id: string;
  van_persoon_id: string;
  aan_persoon_id: string;
  tekst: string;
  antwoord: "ja" | "nee" | null;
  beantwoord_op: string | null;
  later_tot: string | null;
  gezien_op: string | null;
  gemeld_op: string | null;
  created_at: string;
}

export type Vraagstand = "open" | "later" | "wacht" | "seintje" | "beantwoord" | "weg";

/**
 * Hoe een vraag er voor deze kijker bij staat.
 * - voor wie ze kreeg: "open" (antwoorden), "later" (uitgesteld tot een dag), anders "weg";
 * - voor wie ze stelde: "wacht", "seintje" (twee dagen zonder antwoord), "beantwoord" tot je het zag, anders "weg".
 */
export function vraagstand(vraag: Vraag, kijker: string, vandaag: string): Vraagstand {
  if (vraag.aan_persoon_id === kijker) {
    if (vraag.antwoord) return "weg";
    return vraag.later_tot && vraag.later_tot > vandaag ? "later" : "open";
  }
  if (vraag.van_persoon_id !== kijker || vraag.gezien_op) return "weg";
  if (vraag.antwoord) return "beantwoord";
  return plus(vraag.created_at.slice(0, 10), SEINTJE_NA_DAGEN) <= vandaag ? "seintje" : "wacht";
}

export const ANTWOORDNAMEN: Record<"ja" | "nee", string> = { ja: "ja", nee: "nee" };

/** De vraag zoals ze bij de ander aankomt: "Jan vraagt of je de zwemzak klaarzet". */
export function vraagzin(vraag: Pick<Vraag, "tekst">, van: string): string {
  return `${van} vraagt: ${vraag.tekst}`;
}
