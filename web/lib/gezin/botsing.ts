/**
 * Een botsing meteen horen: zodra iemand een afspraak met een uur zegt, kijkt
 * de hub of ze botst met een andere afspraak van dezelfde persoon, of met een
 * blok waarin die persoon volgens de eigen agenda bezet is. Vaste regels en
 * vaste zinnen, zonder AI. Zie tests/gezin-botsing.test.ts.
 */

import { bezetOp, botstMet, type Bezet } from "./agenda";
import type { Kaart } from "./geheugen";
import { volgendeKeer } from "./signalen";

/** Hoeveel botsingen de hub in één antwoord hoogstens noemt. */
export const MAX_BOTSINGEN = 3;
/** Twee afspraken van dezelfde persoon binnen dit aantal minuten van elkaar botsen. */
export const BOTST_BINNEN = 60;

function minuten(tijdstip: string | null): number | null {
  const gevonden = /^(\d{1,2}):(\d{2})/.exec(tijdstip ?? "");
  return gevonden ? Number(gevonden[1]) * 60 + Number(gevonden[2]) : null;
}

const WEEKDAGEN = ["zo", "ma", "di", "wo", "do", "vr", "za"];
function moment(dag: string, tijdstip: string): string {
  const [, maand, nummer] = dag.split("-");
  return `${WEEKDAGEN[new Date(`${dag}T00:00:00Z`).getUTCDay()]} ${nummer}/${maand} om ${tijdstip.slice(0, 5)}`;
}

/** Of een kaart op die dag valt: op haar eigen dag, of op een dag van haar ritme. */
function valtOp(kaart: Kaart, dag: string): boolean {
  if (!kaart.wanneer || kaart.wanneer > dag) return false;
  if (kaart.geldig_tot && kaart.geldig_tot < dag) return false;
  if (kaart.wanneer === dag) return true;
  return kaart.herhaling ? volgendeKeer(kaart.wanneer, kaart.herhaling, dag) === dag : false;
}

/**
 * Zoekt de botsingen van de kaarten die net bijkwamen.
 *
 * `voorWie` geeft de naam van wie een kaart draagt op een dag (leeg als dat
 * niemand of "samen" is); `spreker` is wie het zei, en telt als drager van
 * wat nog niemand draagt (leeg in de gezinschat, waar dat niet vaststaat).
 * `alle` zijn de kaarten die mee mogen tellen: enkel wat de lezers van het
 * antwoord mogen zien. `bezet` geeft per naam de bezette blokken.
 */
export function vindBotsingen(
  nieuw: Kaart[],
  alle: Kaart[],
  voorWie: (kaart: Kaart, dag: string) => string,
  spreker: string,
  bezet: Map<string, Bezet[]>,
  vandaag: string,
  max = MAX_BOTSINGEN,
): string[] {
  const zinnen: string[] = [];
  const nieuwe = new Set(nieuw.map((kaart) => kaart.id));
  for (const kaart of nieuw) {
    const om = minuten(kaart.tijdstip);
    if (kaart.soort !== "gebeurtenis" || !kaart.wanneer || kaart.wanneer < vandaag || om === null || kaart.opgevolgd_door) continue;
    const dag = kaart.wanneer;
    const wie = voorWie(kaart, dag) || spreker;
    if (!wie) continue;

    for (const ander of alle) {
      // Twee nieuwe kaarten die met elkaar botsen: één keer zeggen volstaat.
      if (ander.id === kaart.id || ander.opgevolgd_door || ander.staat !== "actief" || (nieuwe.has(ander.id) && ander.id < kaart.id)) continue;
      const ook = minuten(ander.tijdstip);
      if (ook === null || !valtOp(ander, dag) || Math.abs(ook - om) >= BOTST_BINNEN) continue;
      if ((voorWie(ander, dag) || (nieuwe.has(ander.id) ? spreker : "")) !== wie) continue;
      zinnen.push(`“${kaart.titel}” (${moment(dag, kaart.tijdstip!)}) botst met “${ander.titel}” om ${ander.tijdstip!.slice(0, 5)}: allebei voor ${wie}.`);
    }

    const blokken = bezet.get(wie) ?? [];
    if (botstMet(blokken, dag, kaart.tijdstip)) {
      zinnen.push(`“${kaart.titel}” (${moment(dag, kaart.tijdstip!)}): ${wie} is dan bezet volgens de eigen agenda (${bezetOp(blokken, dag).join(", ")}).`);
    }
  }
  return zinnen.slice(0, max);
}
