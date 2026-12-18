/**
 * De opmaak die de materialen en de beelden in 3D delen: de kaarten in het
 * paneel, de rij velden, en de knoppen op het beeld. Enkel klassen, geen
 * onderdelen.
 */

/** Een kaart in het paneel naast het beeld. */
export const paneelkaart =
  "flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-4 text-sm shadow-xs";

/** De titel van zo'n kaart. */
export const paneelkop = "font-heading text-[15px] leading-tight font-semibold";

/** Een tussentitel in een kaart: boven de stalen, de delen, een foto. */
export const staalkop = "text-[13px] font-semibold text-muted-foreground";

/** Een blok onder een lijn, voor de velden van wat gekozen is. */
export const onderlijn = "mt-1 flex flex-col gap-2 border-t pt-3";

/** Velden naast elkaar zolang ze passen: het paneel is smal, dus telt de breedte van het vak en niet die van het scherm. */
export const veldenrij =
  "grid grid-cols-[repeat(auto-fit,minmax(min(180px,100%),1fr))] items-end gap-3";

/** Een kleurkiezer. */
export const kleurkiezer =
  "block h-[34px] w-12 cursor-pointer rounded-lg border border-input bg-vlak p-0.5";

/** Een raster met stalen. */
export const stalenraster =
  "grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] justify-items-center gap-1";

/** Een kleine knop op het 3D-beeld: altijd licht, want het beeld eronder is licht. */
const beeldknop =
  "inline-block min-h-[36px] rounded-[8px] border border-[rgb(17_24_39/0.18)] bg-[rgb(255_255_255/0.94)] px-[10px] py-1 text-center text-[14px] leading-[1.35] font-bold text-[#111827] select-none touch-none aria-pressed:border-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-45";

/** Zo'n knop los op de strook, met een schaduw. */
export const strookknop = `${beeldknop} shadow-[0_1px_4px_rgb(0_0_0/0.2)]`;

/** Zo'n knop in een rij keuzes: zonder schaduw, en kleiner op een gsm. */
export const bereikknop = `${beeldknop} max-[640px]:min-h-[32px] max-[640px]:px-2 max-[640px]:py-0.5 max-[640px]:text-[13px]`;

/** Een vak dat over het beeld zweeft, onderaan: de stalen, of de balk van een beeld. */
export const zweefvak =
  "rounded-[8px] border border-[rgb(17_24_39/0.18)] bg-[rgb(255_255_255/0.95)] text-[#111827] shadow-[0_1px_4px_rgb(0_0_0/0.2)]";
