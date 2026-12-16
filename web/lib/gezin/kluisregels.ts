/**
 * De kluis van Gezin, het deel zonder databank: welke geheimen erin kunnen,
 * of een ingegeven sleutel bruikbaar is, en wat het scherm ervan mag tonen.
 * Zie tests/gezin-kluis.test.ts.
 */

/** De sleutel van de AI-dienst Claude. */
export const KLUIS_CLAUDE = "ai:claude";
/** Het sleutelpaar waarmee de server zich bij de meldingsdiensten bekendmaakt. */
export const KLUIS_MELDINGEN = "vapid";

export const MAX_SLEUTEL = 300;

/**
 * Leest een sleutel die iemand in een veld plakte. Geeft de sleutel terug, of
 * een zin die zegt wat er scheelt. Die zin bevat nooit de sleutel zelf.
 */
export function leesSleutelinvoer(invoer: string): { sleutel: string } | { fout: string } {
  const sleutel = invoer.trim();
  if (!sleutel) return { fout: "Plak de sleutel in het veld." };
  if (sleutel.length > MAX_SLEUTEL) return { fout: `Dat is te lang voor een sleutel: hoogstens ${MAX_SLEUTEL} tekens.` };
  if (sleutel.length < 20) return { fout: "Dat is te kort voor een sleutel. Kopieer hem volledig." };
  if (/[^\x21-\x7e]/.test(sleutel)) return { fout: "Er staat een spatie, een regeleinde of een vreemd teken in. Kopieer enkel de sleutel." };
  return { sleutel };
}

/** Wat het scherm van een sleutel mag tonen: enkel de laatste vier tekens. */
export function staart(sleutel: string): string {
  return `…${sleutel.slice(-4)}`;
}

export interface Meldsleutels {
  publiek: string;
  geheim: string;
}

/** Leest het sleutelpaar voor de meldingen uit wat in de kluis zat. Null als het niet klopt. */
export function leesMeldsleutels(tekst: string | null): Meldsleutels | null {
  if (!tekst) return null;
  try {
    const gelezen = JSON.parse(tekst) as Partial<Meldsleutels> | null;
    const goed = (waarde: unknown): waarde is string => typeof waarde === "string" && /^[A-Za-z0-9_-]{20,200}$/.test(waarde);
    return gelezen && goed(gelezen.publiek) && goed(gelezen.geheim) ? { publiek: gelezen.publiek, geheim: gelezen.geheim } : null;
  } catch {
    return null;
  }
}

export type Bronvansleutel = "app" | "omgeving" | "onleesbaar" | "geen";

/**
 * Waar een sleutel vandaan komt. Wat in de app ingegeven is, wint van wat bij
 * Vercel staat. Staat er iets in de kluis dat niet meer te lezen valt (een
 * andere AUTH_SECRET), dan telt de omgeving als die er is, en anders zegt het
 * scherm dat de sleutel opnieuw ingegeven moet worden.
 */
export function bronVanSleutel(inKluis: boolean, leesbaar: boolean, inOmgeving: boolean): Bronvansleutel {
  if (inKluis && leesbaar) return "app";
  if (inOmgeving) return "omgeving";
  return inKluis ? "onleesbaar" : "geen";
}
