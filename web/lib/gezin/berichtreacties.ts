/**
 * Reageren met een emoji op een bericht in het gezinsgesprek. Hier staan
 * enkel de regels; bewaren gebeurt elders.
 *
 * Een reactie is een gebaar tussen mensen. De assistent leest ze niet en
 * doet er niets mee: een duimpje op een toewijzing is geen "ik neem het".
 */

/** De emoji waaruit je kiest. Een vaste, korte rij: zo staat er nooit iets anders in de databank dan dit. */
export const EMOJI = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;
export type Emoji = (typeof EMOJI)[number];

export const EMOJINAMEN: Record<Emoji, string> = { "👍": "duim omhoog", "❤️": "hartje", "😂": "lachen", "😮": "verbaasd", "😢": "verdrietig", "🙏": "dank je" };

/** De gekozen emoji, of null als het geen van de vaste rij is. */
export function leesEmoji(ruw: unknown): Emoji | null {
  return typeof ruw === "string" && (EMOJI as readonly string[]).includes(ruw) ? (ruw as Emoji) : null;
}

/** Dezelfde emoji nog eens tikken haalt je reactie weg; een andere vervangt ze. */
export function nieuweReactie(nu: string | null, gekozen: Emoji): Emoji | null {
  return nu === gekozen ? null : gekozen;
}

export interface Berichtreactie {
  bericht_id: string;
  persoon_id: string;
  emoji: string;
}

export interface Reactiegroep {
  emoji: Emoji;
  aantal: number;
  /** Of wie kijkt er zelf bij is. */
  vanMij: boolean;
  /** De namen, wie kijkt als "jij" en vooraan. */
  wie: string[];
}

/** De reacties op één bericht, per emoji en in de vaste volgorde. */
export function groepeer(reacties: Berichtreactie[], kijker: string, naam: (id: string) => string): Reactiegroep[] {
  return EMOJI.flatMap((emoji) => {
    const van = reacties.filter((reactie) => reactie.emoji === emoji);
    if (van.length === 0) return [];
    const vanMij = van.some((reactie) => reactie.persoon_id === kijker);
    const anderen = van.filter((reactie) => reactie.persoon_id !== kijker).map((reactie) => naam(reactie.persoon_id));
    return [{ emoji, aantal: van.length, vanMij, wie: [...(vanMij ? ["jij"] : []), ...anderen] }];
  });
}

/** Wat een schermlezer en de tooltip zeggen bij een groepje: "Hartje: jij en Sandra". */
export function groepstekst(groep: Reactiegroep): string {
  const wie = groep.wie.length > 1 ? `${groep.wie.slice(0, -1).join(", ")} en ${groep.wie[groep.wie.length - 1]}` : (groep.wie[0] ?? "");
  const naam = EMOJINAMEN[groep.emoji];
  return `${naam.charAt(0).toUpperCase()}${naam.slice(1)}: ${wie}`;
}
