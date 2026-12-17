import type { Persoon } from "./afspraak";
import { extraTekst } from "./geheugen";
import type { Weekitem } from "./week";

/**
 * Het ochtendbericht van de hub in het gezinsgesprek: wat er vandaag in de
 * agenda staat, in gewone taal. Puur, en zonder AI: de hub zegt enkel wat er
 * al op de kaarten staat. Krijgt enkel kaarten die het hele gezin ziet.
 */

/** Zoveel regels hoogstens; de rest wordt geteld. */
export const MAX_OCHTENDREGELS = 8;

const uur = (tijdstip: string | null) => (tijdstip ? tijdstip.slice(0, 5).replace(/^0/, "").replace(":", "u").replace(/u00$/, "u") : "");

/** Eén regel: "8u30 Zwemmen Finn · Sandra · mee: zwemzak". */
export function ochtendregel(item: Weekitem, personen: Persoon[]): string {
  const voor = [uur(item.kaart.tijdstip), item.kaart.titel.trim()].filter(Boolean).join(" ");
  return [voor, item.drager, extraTekst(item.kaart, personen)].filter(Boolean).join(" · ");
}

/** Het bericht, of null als er vandaag niets in de agenda staat: dan zwijgt de hub. */
export function ochtendbericht(items: Weekitem[], personen: Persoon[]): string | null {
  if (items.length === 0) return null;
  const regels = items.slice(0, MAX_OCHTENDREGELS).map((item) => ochtendregel(item, personen));
  const rest = items.length - regels.length;
  return [`Goedemorgen. Vandaag ${items.length === 1 ? "staat er één ding" : `staan er ${items.length} dingen`} in de agenda:`, ...regels, ...(rest > 0 ? [`En nog ${rest}: zie De week.`] : [])].join("\n");
}
