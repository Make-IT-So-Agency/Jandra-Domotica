import type { Persoon } from "./afspraak";
import type { Kaart } from "./geheugen";
import { volgendeKeer } from "./signalen";

/**
 * Wat de assistent zelf draagt. Hij kan niets in de echte wereld doen, dus
 * hij draagt enkel drie soorten werk die hij zelf kan afwerken:
 *
 *   herinneren  iemand een seintje geven op de dag (en het uur) van de kaart;
 *   opvolgen    melden zodra er iets over binnenkomt (een mail, een bericht);
 *   opzoeken    het antwoord zoeken in wat het gezin hem vertelde.
 *
 * De kaart zelf zegt dat de assistent draagt (draagt_soort "hub"); wat hij
 * ermee doet, staat in haar kenmerken en reist mee bij elke verbetering.
 */

export const HUBWERKEN = ["herinneren", "opvolgen", "opzoeken"] as const;
export type Hubwerksoort = (typeof HUBWERKEN)[number];

export const isHubwerksoort = (waarde: unknown): waarde is Hubwerksoort => (HUBWERKEN as readonly string[]).includes(String(waarde));

export interface Hubwerk {
  werk: Hubwerksoort;
  /** Voor wie: wie de herinnering of het antwoord krijgt. */
  voor: string;
  /** Wie het aan de assistent gaf. */
  door: string;
  staat: "open" | "klaar";
  /** Bij iets dat terugkomt: de laatste dag waarop herinnerd is. */
  laatst?: string;
}

/** Het nummer van een persoon: letters, cijfers en streepjes, zodat het veilig in een keuzewaarde past. */
const isNummer = (waarde: unknown): waarde is string => typeof waarde === "string" && /^[\w-]{1,64}$/.test(waarde);

export function leesHubwerk(kenmerken: unknown): Hubwerk | null {
  const ruw = typeof kenmerken === "object" && kenmerken !== null ? ((kenmerken as { hub?: unknown }).hub as Partial<Hubwerk> | undefined) : undefined;
  if (!ruw || typeof ruw !== "object" || !isHubwerksoort(ruw.werk) || !isNummer(ruw.voor) || !isNummer(ruw.door)) return null;
  return { werk: ruw.werk, voor: ruw.voor, door: ruw.door, staat: ruw.staat === "klaar" ? "klaar" : "open", ...(typeof ruw.laatst === "string" && /^\d{4}-\d{2}-\d{2}$/.test(ruw.laatst) ? { laatst: ruw.laatst } : {}) };
}

/** De kenmerken met (of zonder) wat de assistent ermee doet. */
export function metHubwerk(kenmerken: unknown, hubwerk: Hubwerk | null): Record<string, unknown> {
  const { hub: _weg, ...rest } = (typeof kenmerken === "object" && kenmerken !== null ? kenmerken : {}) as Record<string, unknown>;
  void _weg;
  return hubwerk ? { ...rest, hub: hubwerk } : rest;
}

/** De waarde in de keuzelijst "wie draagt het": "hub:herinneren:<persoon>". */
export function hubwaarde(werk: Hubwerksoort, voor: string): string {
  return `hub:${werk}:${voor}`;
}

export function leesHubwaarde(waarde: string): { werk: Hubwerksoort; voor: string } | null {
  const [hub, werk, voor, ...rest] = waarde.split(":");
  return hub === "hub" && isHubwerksoort(werk) && isNummer(voor) && rest.length === 0 ? { werk, voor } : null;
}

/** De waarde van een kaart die de assistent draagt, voor de keuzelijst; leeg als hij ze niet draagt. */
export function hubwaardeVan(kaart: Pick<Kaart, "draagt_soort" | "kenmerken">): string {
  const hubwerk = kaart.draagt_soort === "hub" ? leesHubwerk(kaart.kenmerken) : null;
  return hubwerk ? hubwaarde(hubwerk.werk, hubwerk.voor) : "";
}

/** "herinnert Sandra", "volgt dit op voor Jan", "zoekt dit uit voor Jan". */
export function hubwerkTekst(hubwerk: Pick<Hubwerk, "werk" | "voor">, personen: Persoon[]): string {
  const naam = personen.find((persoon) => persoon.id === hubwerk.voor)?.naam ?? "het gezin";
  if (hubwerk.werk === "herinneren") return `herinnert ${naam}`;
  if (hubwerk.werk === "opvolgen") return `volgt dit op voor ${naam}`;
  return `zoekt dit uit voor ${naam}`;
}

/** De keuzes die de assistent aanbiedt bij een kaart: per volwassene een herinnering, en opvolgen en opzoeken voor wie kiest. */
export function hubkeuzes(hubnaam: string, volwassenen: Persoon[], kiezer: string | null): { waarde: string; naam: string }[] {
  const voor = kiezer ?? volwassenen[0]?.id;
  if (!voor) return [];
  return [
    ...volwassenen.map((persoon) => ({ waarde: hubwaarde("herinneren", persoon.id), naam: `${hubnaam} herinnert ${persoon.naam}` })),
    { waarde: hubwaarde("opvolgen", voor), naam: `${hubnaam} volgt dit op` },
    { waarde: hubwaarde("opzoeken", voor), naam: `${hubnaam} zoekt dit uit` },
  ];
}

/**
 * Of de assistent dit werk op deze kaart kan aannemen; anders de reden. De
 * zin zegt "de hub": wie hem toont, zet er de eigen naam van de assistent in.
 * Een herinnering heeft een dag nodig. Iets dat enkel voor één persoon is,
 * kan hij enkel aan die persoon zelf herinneren: al de rest komt in het
 * gezinsgesprek, en daar hoort het niet.
 */
export function kanHubDragen(kaart: Pick<Kaart, "soort" | "wanneer">, werk: Hubwerksoort, voor: string, prive: { eigenaar: string | null } | null): string | null {
  if (kaart.soort !== "te_doen" && kaart.soort !== "gebeurtenis" && kaart.soort !== "ritme") return "Dit soort kaart kan niemand dragen.";
  if (werk === "herinneren" && !kaart.wanneer) return "Zet er eerst een dag op: dan weet de hub wanneer hij moet herinneren.";
  if (prive && (werk !== "herinneren" || voor !== prive.eigenaar)) return "Dit is enkel voor jou. De hub kan je er zelf aan herinneren; voor al de rest deel je het eerst met het gezin.";
  return null;
}

export const HERINNER_UUR = "08:00";

/**
 * De dag waarvoor nu een herinnering moet vertrekken, of null. Op de dag van
 * de kaart, vanaf haar uur (zonder uur: 8 uur 's ochtends). Een gemiste
 * herinnering van een vorige dag vertrekt alsnog; iets dat terugkomt, krijgt
 * elke keer één herinnering.
 */
export function herinnerdag(kaart: Pick<Kaart, "wanneer" | "tijdstip" | "herhaling" | "geldig_tot">, hubwerk: Hubwerk, vandaag: string, uur: string): string | null {
  if (hubwerk.werk !== "herinneren" || hubwerk.staat !== "open" || !kaart.wanneer) return null;
  const vanaf = (kaart.tijdstip ?? HERINNER_UUR).slice(0, 5);
  if (kaart.herhaling) {
    const valt = kaart.herhaling === "dagelijks" ? kaart.wanneer <= vandaag : volgendeKeer(kaart.wanneer, kaart.herhaling, vandaag) === vandaag;
    if (!valt || hubwerk.laatst === vandaag) return null;
    if (kaart.geldig_tot && kaart.geldig_tot < vandaag) return null;
    return uur >= vanaf ? vandaag : null;
  }
  if (kaart.wanneer > vandaag) return null;
  return kaart.wanneer < vandaag || uur >= vanaf ? kaart.wanneer : null;
}

/** Het uur in België als "HH:MM". */
export function uurMinuutInBelgie(nu: Date): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Brussels", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(nu);
}
