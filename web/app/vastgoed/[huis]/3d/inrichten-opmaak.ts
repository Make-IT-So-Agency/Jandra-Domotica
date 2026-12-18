/**
 * De opmaak die de kaarten Inrichten en Zon, de indeling van maatwerk en het
 * verbeterplan delen: een kaart in de zijbalk, een palet dat openklapt, en
 * een staal. Enkel klassen; geen werking.
 */

/** Een kaart in de zijbalk: alles onder elkaar, met dezelfde tussenruimte. */
export const KAART = "flex min-w-0 flex-col gap-3";

/** De titel van zo'n kaart. */
export const KAARTKOP = "font-heading text-base font-semibold";

/** Een woord uitleg naast een titel of een naam. */
export const BIJTEKST = "text-xs font-normal text-muted-foreground";

/** Een palet dat openklapt: de inhoud staat onder elkaar zodra het open is. */
export const PALET = "min-w-0 open:space-y-2.5";

/** De kop van een palet: de regel waarop je tikt. */
export const PALETKOP = "cursor-pointer text-xs font-bold tracking-[0.03em] uppercase";

/** Een rooster van stalen. */
export const STALENROOSTER = "grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] justify-items-center gap-1";

/** Een staal: een knop met het materiaal en zijn naam. */
export const STAAL =
  "grid min-h-11 w-[68px] content-start justify-items-center gap-1 rounded-[10px] border-2 border-transparent bg-transparent px-0.5 py-1 text-[11px] leading-[1.2] font-normal text-inherit hover:border-border aria-pressed:border-primary aria-pressed:hover:border-primary";

export const STAALBEELD = "block size-11 rounded-lg border border-[rgb(17_24_39/0.2)] bg-repeat";

export const STAALNAAM = "[overflow-wrap:break-word] hyphens-auto";
