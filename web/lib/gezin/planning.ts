import type { Kaart } from "./geheugen";
import { vinksleutel, plus, type Signaal, type Signaalsoort } from "./signalen";
import type { Weekdag } from "./week";

/** Het adres van de planning: wat vroeger Vandaag en De week waren. */
export const PLANNING = "/gezin/planning";

/** Zoveel dagen toont de planning, vandaag meegerekend. */
export const PLANDAGEN = 14;

/** Eén regel in de planning: een kaart op een dag, met wat wie kijkt eraan kan doen. */
export interface Planrij {
  sleutel: string;
  kaart: Kaart | null;
  titel: string;
  /** De signalen van wie kijkt die hierbij horen: leeg als er voor die persoon niets te doen is. */
  signalen: string[];
  /** De soort van het signaal dat het duidelijkst zegt wat verwacht wordt. */
  soort: Signaalsoort | null;
  /** De dag van het signaal: voor "te laat" en "vervalt op". */
  signaaldag: string | null;
  /** Wie het draagt volgens de week, of leeg. Enkel voor de filter "van mij". */
  drager: string;
  samen: boolean;
  /** Hoort dit bij wie kijkt: een eigen signaal, of iets dat die persoon (mee) draagt. */
  vanMij: boolean;
  /** Vandaag al afgevinkt. */
  klaar: boolean;
}

export interface Plandag {
  dag: string;
  rijen: Planrij[];
}

export interface Planbeeld {
  teLaat: Planrij[];
  dagen: Plandag[];
}

interface Regel {
  signaal: Signaal;
  kaart: Kaart | null;
}

/** Iets te doen met een dag die voorbij is: dat staat apart bovenaan. */
export function isTeLaat(regel: Regel, vandaag: string): boolean {
  return regel.signaal.soort === "te_doen" && !!regel.kaart?.wanneer && regel.signaal.dag < vandaag;
}

/**
 * De dag waaronder een signaal staat. Een gebeurtenis, een ritme of iets te doen
 * staat op zijn eigen dag; al de rest (iets dat vervalt, iets na te kijken, een
 * bericht) vraagt nu aandacht en staat dus bij vandaag.
 */
export function plandag(regel: Regel, vandaag: string): string {
  const { soort, dag } = regel.signaal;
  const laatste = plus(vandaag, PLANDAGEN - 1);
  if ((soort === "gebeurtenis" || soort === "ritme" || soort === "te_doen") && dag > vandaag && dag <= laatste) return dag;
  return vandaag;
}

const uur = (rij: Planrij) => rij.kaart?.tijdstip ?? "99";

/**
 * Eén lijst uit twee bronnen: wat voor wie kijkt klaarstaat (de signalen) en
 * wat het hele gezin die dagen heeft (de week). Een kaart staat per dag één
 * keer: heeft wie kijkt er een signaal voor, dan is dat de regel.
 *
 * @param week de dagen vanaf vandaag, zoals `weekbeeld` ze geeft
 * @param gedaan de kaarten die vandaag al afgevinkt zijn, en per dag (als
 *   `vinksleutel`) wat voor die dag afgevinkt is, door wie ook
 */
export function planbeeld(nu: Regel[], week: Weekdag[], vandaag: string, ik: string, gedaan: Set<string> = new Set()): Planbeeld {
  const dagen = new Map<string, Planrij[]>(Array.from({ length: PLANDAGEN }, (_, i) => [plus(vandaag, i), []]));
  const teLaat: Planrij[] = [];

  for (const regel of nu) {
    const laat = isTeLaat(regel, vandaag);
    const lijst = laat ? teLaat : dagen.get(plandag(regel, vandaag))!;
    const bestaand = regel.kaart ? lijst.find((rij) => rij.kaart?.id === regel.kaart!.id) : undefined;
    if (bestaand) {
      bestaand.signalen.push(regel.signaal.id);
      // "Te doen" zegt het duidelijkst wat er verwacht wordt.
      if (regel.signaal.soort === "te_doen" && bestaand.soort !== "te_doen") {
        bestaand.soort = "te_doen";
        bestaand.signaaldag = regel.signaal.dag;
      }
      continue;
    }
    lijst.push({
      sleutel: regel.signaal.id,
      kaart: regel.kaart,
      titel: regel.kaart?.titel ?? regel.signaal.tekst,
      signalen: [regel.signaal.id],
      soort: regel.signaal.soort,
      signaaldag: regel.signaal.dag,
      drager: "",
      samen: false,
      vanMij: true,
      klaar: false,
    });
  }

  for (const weekdag of week) {
    const lijst = dagen.get(weekdag.dag);
    if (!lijst) continue;
    for (const item of weekdag.items) {
      const bestaand = lijst.find((rij) => rij.kaart?.id === item.kaart.id);
      if (bestaand) {
        bestaand.drager = item.drager;
        bestaand.samen = item.samen;
        continue;
      }
      lijst.push({
        sleutel: `${item.kaart.id}-${weekdag.dag}`,
        kaart: item.kaart,
        titel: item.kaart.titel,
        signalen: [],
        soort: null,
        signaaldag: null,
        drager: item.drager,
        samen: item.samen,
        vanMij: item.samen || item.drager === ik,
        klaar: (weekdag.dag === vandaag && gedaan.has(item.kaart.id)) || gedaan.has(vinksleutel(item.kaart.id, weekdag.dag)),
      });
    }
  }

  for (const lijst of dagen.values()) lijst.sort((a, b) => Number(a.klaar) - Number(b.klaar) || uur(a).localeCompare(uur(b)));
  return { teLaat, dagen: [...dagen.entries()].map(([dag, rijen]) => ({ dag, rijen })) };
}

/** Hoeveel dagen iets te laat is, in woorden. */
export function teLaatTekst(dag: string, vandaag: string): string {
  const dagen = Math.round((new Date(`${vandaag}T00:00:00Z`).getTime() - new Date(`${dag}T00:00:00Z`).getTime()) / 86_400_000);
  return dagen <= 1 ? "sinds gisteren" : `${dagen} dagen te laat`;
}
