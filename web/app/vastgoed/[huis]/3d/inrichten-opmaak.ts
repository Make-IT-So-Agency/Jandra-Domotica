/**
 * De opmaak die de kaarten Inrichten en Zon, de indeling van maatwerk en het
 * verbeterplan delen: een kaart in de zijbalk, een palet dat openklapt, en
 * een staal. Enkel klassen; geen werking.
 */

/** De kaart, haar titel en de stalen: dezelfde als elders in het paneel. */
export { KAART, KOP as KAARTKOP, STAALBEELD, STAALNAAM, STALENROOSTER } from "./drie-opmaak";
import { STAAL as STAALVORM, STAAL_IN_PANEEL } from "./drie-opmaak";

/** Een staal in het paneel. */
export const STAAL = `${STAALVORM} ${STAAL_IN_PANEEL}`;

/** Een woord uitleg naast een titel of een naam. */
export const BIJTEKST = "text-xs font-normal text-muted-foreground";

/** Een palet dat openklapt: de inhoud staat onder elkaar zodra het open is. */
export const PALET = "min-w-0 open:space-y-2.5";

/** De kop van een palet: de regel waarop je tikt. */
export const PALETKOP = "cursor-pointer text-xs font-bold tracking-[0.03em] uppercase";
