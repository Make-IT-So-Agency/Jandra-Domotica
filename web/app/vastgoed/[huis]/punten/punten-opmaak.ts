import { cn } from "@/lib/utils";

/**
 * De opmaak die het puntenplan en het leidingenplan delen: het plan links, de
 * zijbalk rechts, het palet met soorten, en de laag over het blad.
 */

/** Het plan links, de stappen rechts; onder 1240 px komt de zijbalk onder het plan. */
export const planraster = "grid min-w-0 grid-cols-1 items-start gap-4 ruim:grid-cols-[minmax(0,1fr)_360px]";

/** Het vak rond het planvlak. De hoogte naast een zijbalk zet het planvlak zelf. */
export const planvak = "min-w-0";

export const zijbalk = "grid min-w-0 gap-3 pr-[2px] ruim:max-h-[calc(100dvh-200px)] ruim:overflow-y-auto";

/** Een kaart in de zijbalk: een Paneel, wat krapper. */
export const zijkaart = "p-3.5 breed:p-3.5";

export const zijkop = "mb-2 font-heading text-[15px] leading-tight font-semibold";

/** Een paar velden naast elkaar, zoveel als er passen. */
export const velden = "mb-3 grid grid-cols-[repeat(auto-fit,minmax(min(140px,100%),1fr))] items-start gap-3";

/** Het vak waarin het plan komt, zolang het laadt: even groot als het planvlak. */
export const laadvak =
  "relative h-[70dvh] min-h-[320px] overflow-hidden rounded-md border bg-vlak max-[680.98px]:h-[60dvh]";

export const laadtekst = "flex h-full items-center justify-center text-sm text-muted-foreground";

/** Het vakje dat er staat voor het onderdeel zelf geladen is. */
export const laadregel =
  "relative flex items-center justify-center overflow-hidden rounded-md border bg-vlak text-muted-foreground select-none [-webkit-touch-callout:none]";

export const palet = "mb-2.5";

export const paletkop = "mb-1 text-xs font-bold tracking-[0.03em] uppercase";

export const paletknoppen = "grid grid-cols-2 gap-1";

/** Een soort in het palet; de gekozen soort staat in de accentkleur. */
export function paletknop(gekozen: boolean): string {
  return cn(
    "flex min-h-0 min-w-0 items-center gap-1.5 rounded-lg border bg-vlak px-1.5 py-1 text-left text-xs leading-[1.25] font-normal text-foreground hover:border-muted-foreground",
    gekozen && "border-primary bg-secondary hover:border-primary",
  );
}

/** De code van een soort punt, wit op de kleur van haar categorie. */
export const paletcode = "inline-block min-w-[2.6em] rounded-[4px] px-1 py-px text-center text-[11px] font-bold text-white";

/** Een leiding in een lijst of het palet: een streepje in haar kleur. */
export const leidingstaal = "inline-block h-[5px] w-4 flex-none rounded-[3px] align-middle";

export const opsomming = "list-disc pl-[18px] text-sm";

/** Een ruimte als lichte achtergrond onder de punten of leidingen; het blad is altijd wit. */
export const ruimtelaag =
  "fill-[rgba(29,78,216,0.04)] stroke-[rgba(29,78,216,0.35)] [stroke-width:1.5px] [vector-effect:non-scaling-stroke]";
