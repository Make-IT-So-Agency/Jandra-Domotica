import type { Persoon } from "./afspraak";

/**
 * De naam van de assistent van het gezin. Zonder gekozen naam heet hij "de
 * hub"; met een naam ("Bert") vervalt het lidwoord. Puur: de naam zelf staat
 * in de databank (assistent-opslag.ts).
 *
 * In de code en in de teksten staat overal "de hub". Een scherm zet daar de
 * gekozen naam voor in de plaats: met `hub.de` en `hub.De` in zijn eigen
 * tekst, en met `noem` voor een zin die van elders komt (een melding van een
 * actie, een fout, een antwoord van de AI-dienst).
 */

export const MAX_ASSISTENTNAAM = 20;

export interface Hub {
  /** De gekozen naam, of null zolang er geen is. */
  naam: string | null;
  /** Midden in een zin: "de hub" of "Bert". */
  de: string;
  /** Aan het begin van een zin: "De hub" of "Bert". */
  De: string;
  /** Hoe je hem aanspreekt in het gesprek: "hub" of "Bert". */
  roep: string;
  /** Hoe hij vroeger heette: in oude berichten wordt ook die aanspreking de naam van nu. */
  vroeger: string[];
}

export function maakHub(naam: string | null, vroeger: string[] = []): Hub {
  const eerder = vroeger.filter((oud) => oud.toLocaleLowerCase("nl-BE") !== (naam ?? "hub").toLocaleLowerCase("nl-BE"));
  return naam ? { naam, de: naam, De: naam, roep: naam, vroeger: eerder } : { naam: null, de: "de hub", De: "De hub", roep: "hub", vroeger: eerder };
}

/** De lijst van vroegere namen na een naamswissel: de oude naam erbij, de nieuwe eruit, hoogstens tien. */
export function naWissel(vroeger: string[], oud: string | null, nieuw: string | null): string[] {
  const zelfde = (a: string, b: string) => a.toLocaleLowerCase("nl-BE") === b.toLocaleLowerCase("nl-BE");
  const lijst = oud ? [...vroeger.filter((naam) => !zelfde(naam, oud)), oud] : [...vroeger];
  return lijst.filter((naam) => !nieuw || !zelfde(naam, nieuw)).slice(-10);
}

export const STANDAARD_HUB = maakHub(null);

/** Eén woord van letters, met een hoofdletter: zo is het ook een naam om aan te spreken. */
export function leesAssistentnaam(ruw: unknown): string | null {
  if (typeof ruw !== "string") return null;
  const naam = ruw.trim();
  if (!/^\p{L}[\p{L}'’-]{1,}$/u.test(naam) || naam.length > MAX_ASSISTENTNAAM) return null;
  return naam.charAt(0).toLocaleUpperCase("nl-BE") + naam.slice(1);
}

/** Waarom deze naam niet kan, of null als hij goed is. */
export function naamfout(ruw: string, personen: Persoon[]): string | null {
  const naam = leesAssistentnaam(ruw);
  if (!naam) return `Kies één woord van letters, hoogstens ${MAX_ASSISTENTNAAM} tekens.`;
  const klein = naam.toLocaleLowerCase("nl-BE");
  if (personen.some((persoon) => persoon.naam.trim().toLocaleLowerCase("nl-BE") === klein)) return `${naam} is al iemand van het gezin: de app zou niet weten wie je bedoelt.`;
  if (["hub", "samen", "gezin", "iedereen", "niemand", "vraag"].includes(klein)) return "Dat woord gebruikt de app al voor iets anders.";
  return null;
}

/** Zet de gekozen naam in een zin die "de hub" zegt. Zonder gekozen naam blijft de zin zoals hij is. */
export function noem(tekst: string, hub: Hub): string {
  if (!hub.naam) return tekst;
  return tekst.replace(/\b[Dd]e hub\b/g, hub.naam).replace(/(["“‘'])hub([,:])/g, `$1${hub.naam}$2`);
}

const ontsnap = (tekst: string) => tekst.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Zet de naam van nu in een tekst van vroeger: een oud bericht, een citaat op
 * een kaart, een antwoord van toen. De opgeslagen tekst zelf wijzigt nooit;
 * dit gebeurt bij het tonen, zodat het ook na een volgende naamswissel klopt.
 *
 * - "de hub" en het losse woord "hub" worden de naam van nu (niet in "USB-hub").
 * - Een vroegere naam enkel waar hij een aanspreking is: "@Bert", "Bert, …"
 *   aan het begin van een regel, of "…, Bert?" aan het einde. Zo blijft een
 *   echte Bert in een oud bericht wie hij was.
 */
export function hernoem(tekst: string, hub: Hub): string {
  let uit = tekst;
  if (hub.naam) {
    uit = noem(uit, hub).replace(/(^|[^\p{L}\p{N}-])(@?)hub(?![\p{L}\p{N}-])/giu, (_, voor: string, aap: string) => `${voor}${aap}${hub.naam}`);
  }
  for (const oud of hub.vroeger) {
    const naam = ontsnap(oud);
    uit = uit
      .replace(new RegExp(`(^|[^\\p{L}\\p{N}@])@${naam}(?![\\p{L}\\p{N}])`, "giu"), `$1@${hub.roep}`)
      .replace(new RegExp(`^(\\s*(?:\\p{L}+:\\s*)?)${naam}(?=[,:])`, "gimu"), `$1${hub.roep}`)
      .replace(new RegExp(`(,\\s*)${naam}(?=[?!.]*\\s*$)`, "gimu"), `$1${hub.roep}`);
  }
  return uit;
}

/** Of een bericht de assistent aanspreekt: "Bert, …", "@Bert", "wat denk je, Bert?". Enkel de naam die nu geldt telt. */
export function spreektAan(tekst: string, roep: string): boolean {
  return new RegExp(`(^|[^\\p{L}\\p{N}])@?${ontsnap(roep)}(?![\\p{L}\\p{N}])`, "iu").test(tekst);
}

/** Wie in een bericht met @ genoemd wordt, uit deze namen: "@Sandra kan jij…". Zonder dubbels, in de volgorde van de lijst. */
export function genoemd(tekst: string, namen: string[]): string[] {
  return namen.filter((naam) => new RegExp(`(^|[^\\p{L}\\p{N}])@${ontsnap(naam)}(?![\\p{L}\\p{N}])`, "iu").test(tekst));
}

/**
 * Wat de lijst toont terwijl je typt: het stuk na de laatste "@" voor de
 * cursor, als dat het begin van een naam kan zijn. Null als er geen lijst hoort.
 */
export function zoekAanzet(tekst: string, cursor: number): { vanaf: number; begin: string } | null {
  const voor = tekst.slice(0, cursor);
  const gevonden = /(^|[^\p{L}\p{N}@])@([\p{L}'’-]{0,20})$/u.exec(voor);
  return gevonden ? { vanaf: voor.length - gevonden[2].length - 1, begin: gevonden[2] } : null;
}

/** De namen die bij het getypte begin passen, hoofdletters tellen niet. */
export function passend(namen: string[], begin: string): string[] {
  const klein = begin.toLocaleLowerCase("nl-BE");
  return namen.filter((naam) => naam.toLocaleLowerCase("nl-BE").startsWith(klein));
}
