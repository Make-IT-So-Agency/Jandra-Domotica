/**
 * De week van Gezin, het deel zonder databank: welke kaarten op welke dag van
 * de week vallen, en wat er op het weekoverleg hoort. Zie
 * tests/gezin-week.test.ts.
 */

import { dragerOp, type Drager, type Persoon } from "./afspraak";
import { HUBDRAGER, type Kaart } from "./geheugen";
import { plus, volgendeKeer } from "./signalen";

/** De week is opgegaan in de planning. */
export const WEEK = "/gezin/planning";

/** De maandag van de week waarin een dag valt. */
export function maandagVan(dag: string): string {
  const weekdag = new Date(`${dag}T00:00:00Z`).getUTCDay();
  return plus(dag, -((weekdag + 6) % 7));
}

export interface Weekitem {
  kaart: Kaart;
  /** Wie het draagt: de naam, "Samen", of leeg als niemand het draagt. */
  drager: string;
  samen: boolean;
}

export interface Weekdag {
  dag: string;
  items: Weekitem[];
}

/** Wie een kaart draagt op een dag: de kaart zelf, anders wie de taak uitvoert, anders wie ze vooruitziet. */
export function dragerVan(kaart: Kaart, dag: string, dragers: Drager[], personen: Persoon[], hubnaam: string = HUBDRAGER): { naam: string; samen: boolean } {
  const naam = (id: string | null) => personen.find((persoon) => persoon.id === id)?.naam ?? "";
  if (kaart.draagt_soort === "samen") return { naam: "Samen", samen: true };
  if (kaart.draagt_soort === "hub") return { naam: hubnaam, samen: false };
  if (kaart.draagt_soort === "persoon") return { naam: naam(kaart.draagt_persoon_id), samen: false };
  if (kaart.taak_id) {
    for (const fase of [5, 1] as const) {
      const drager = dragerOp(dragers, kaart.taak_id, fase, dag);
      if (drager?.soort === "samen") return { naam: "Samen", samen: true };
      if (drager?.soort === "persoon") return { naam: naam(drager.persoon_id), samen: false };
    }
  }
  return { naam: "", samen: false };
}

/**
 * De zeven dagen vanaf een maandag, met wat er op elke dag valt: gebeurtenissen,
 * wat te doen is, en de keren van een ritme. Een dagelijks ritme staat er niet
 * in: dat zou elke dag hetzelfde zeggen. Krijgt enkel kaarten die de kijker
 * mag zien.
 */
export function weekbeeld(kaarten: Kaart[], maandag: string, dragers: Drager[], personen: Persoon[], hubnaam: string = HUBDRAGER): Weekdag[] {
  const dagen: Weekdag[] = Array.from({ length: 7 }, (_, i) => ({ dag: plus(maandag, i), items: [] }));
  const zondag = dagen[6].dag;
  for (const kaart of kaarten) {
    if (kaart.staat !== "actief" || kaart.opgevolgd_door || !kaart.wanneer) continue;
    const op: string[] = [];
    if (kaart.herhaling) {
      if (kaart.herhaling === "dagelijks") continue;
      for (let keer = volgendeKeer(kaart.wanneer, kaart.herhaling, maandag); keer && keer <= zondag; keer = volgendeKeer(kaart.wanneer, kaart.herhaling, plus(keer, 1))) op.push(keer);
    } else if ((kaart.soort === "gebeurtenis" || kaart.soort === "te_doen") && kaart.wanneer >= maandag && kaart.wanneer <= zondag) {
      op.push(kaart.wanneer);
    }
    for (const dag of op) {
      if (kaart.geldig_tot && kaart.geldig_tot < dag) continue;
      const drager = dragerVan(kaart, dag, dragers, personen, hubnaam);
      dagen.find((kandidaat) => kandidaat.dag === dag)?.items.push({ kaart, drager: drager.naam, samen: drager.samen });
    }
  }
  for (const dag of dagen) dag.items.sort((a, b) => (a.kaart.tijdstip ?? "99").localeCompare(b.kaart.tijdstip ?? "99") || a.kaart.titel.localeCompare(b.kaart.titel));
  return dagen;
}

/** Na zoveel dagen zonder reactie hoort een signaal op het weekoverleg. */
export const BLIJFT_LIGGEN_NA = 7;

export function bleefLiggen(signaal: { tonen_vanaf: string; reactie: string | null }, vandaag: string): boolean {
  return signaal.reactie === null && signaal.tonen_vanaf <= plus(vandaag, -BLIJFT_LIGGEN_NA);
}

const DAGNAMEN = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
export function dagnaam(dag: string): string {
  return DAGNAMEN[new Date(`${dag}T00:00:00Z`).getUTCDay()];
}

/** De melding van zondagavond: hoeveel er volgende week staat, en hoeveel er te bespreken valt. */
export function weekmelding(aantal: number, teBespreken: number): { titel: string; tekst: string } {
  const delen = [aantal === 0 ? "een lege week" : aantal === 1 ? "1 ding in de agenda" : `${aantal} dingen in de agenda`];
  if (teBespreken > 0) delen.push(teBespreken === 1 ? "1 punt om te bespreken" : `${teBespreken} punten om te bespreken`);
  return { titel: "De week staat klaar", tekst: `Volgende week: ${delen.join(", ")}.` };
}
