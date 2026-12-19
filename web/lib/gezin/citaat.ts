/**
 * Antwoorden op een bericht: het oorspronkelijke bericht staat klein boven je
 * antwoord. Hier staan enkel de regels; ophalen en bewaren gebeurt elders.
 *
 * Wat "enkel voor jou" is, staat nooit als citaat in het gezinsgesprek: wie
 * op zo'n bericht antwoordt, antwoordt in het eigen gesprek.
 */

/** Het bericht waarop geantwoord wordt, zoals de pagina en de assistent het nodig hebben. */
export interface Doel {
  id: string;
  /** In welk gesprek het staat: dat van het gezin, of het eigen gesprek van wie kijkt. */
  soort: "gezin" | "eigen";
  rol: "gebruiker" | "hub";
  /** Wie het schreef; leeg bij de assistent. */
  persoon_id: string | null;
  tekst: string;
  /** De kaarten die de assistent in dat bericht toonde. */
  kaarten: string[];
  /** Enkel voor wie het schreef, ook wat eruit onthouden is. */
  prive: boolean;
}

export const MAX_CITAAT = 140;

const kort = (tekst: string, lengte: number) => {
  const net = tekst.trim().replace(/\s+/g, " ");
  return net.length > lengte ? `${net.slice(0, lengte - 1).trimEnd()}…` : net;
};

/** Het nummer van het bericht waarop geantwoord wordt, of null als het veld leeg of vreemd is. */
export function leesAntwoordOp(ruw: unknown): string | null {
  return typeof ruw === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ruw) ? ruw.toLowerCase() : null;
}

/** Wat er in het citaat staat: de tekst, anders de kaarten die er stonden, anders dat het een foto was. */
export function citaattekst(tekst: string, titels: string[] = [], lengte = MAX_CITAAT): string {
  if (tekst.trim()) return kort(tekst, lengte);
  if (titels.length > 0) return kort(titels.join(" · "), lengte);
  return "Foto";
}

/**
 * Waar een antwoord heen moet. Een antwoord op iets uit je eigen gesprek
 * blijft in je eigen gesprek, en is het oorspronkelijke bericht enkel voor
 * jou, dan is je antwoord dat ook: het slotje kan dan niet uit.
 */
export function antwoordregels(doel: Pick<Doel, "soort" | "prive"> | null): { naarEigen: boolean; moetPrive: boolean } {
  if (!doel || doel.soort === "gezin") return { naarEigen: false, moetPrive: false };
  return { naarEigen: true, moetPrive: doel.prive };
}

/** Een antwoord op een ballon van de assistent in het gezinsgesprek spreekt haar aan, ook zonder haar naam. */
export function spreektAanMetAntwoord(doel: Pick<Doel, "soort" | "rol"> | null): boolean {
  return doel?.soort === "gezin" && doel.rol === "hub";
}

/** Wie een melding krijgt omdat er op zijn bericht geantwoord is: de schrijver, als dat iemand anders is. */
export function gemeldeSchrijver(doel: Pick<Doel, "soort" | "rol" | "persoon_id"> | null, schrijver: string): string | null {
  if (!doel || doel.soort !== "gezin" || doel.rol !== "gebruiker" || !doel.persoon_id || doel.persoon_id === schrijver) return null;
  return doel.persoon_id;
}

/** De regel die de assistent leest voor een antwoord: waarop het een antwoord is, tussen haakjes. */
export function citaatregel(naam: string, tekst: string): string {
  return `(antwoordt op ${naam}: “${citaattekst(tekst, [], 300)}”)`;
}
