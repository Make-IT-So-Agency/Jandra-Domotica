/**
 * De opmaak van het 3D-scherm (drie.tsx en drie-lader.tsx), als Tailwind-klassen.
 * Maten, plaatsing en aanraakgedrag zijn getrouw overgenomen uit de vroegere
 * regels in globals.css: het slepen, zoomen en meten hangt eraan.
 */

/** Het vak waarin three.js tekent: het venster min de titel erboven, en op een smal scherm ook min de balk met de menuknop. */
export const VAK =
  "relative w-full overflow-hidden rounded-[8px] border border-border bg-[#cfe3f2] touch-none [&_canvas]:block";
/** De hoogte van het vak op de pagina. */
export const VAK_OP_PAGINA = "h-[calc(100dvh-170px)] min-h-[380px] max-breed:h-[calc(100dvh-220px)]";
/** In volledig scherm vult het vak (en wat eromheen staat) de hoogte. */
export const VULT_HOOGTE = "h-full min-h-0";

/** Een knop op het beeld: altijd licht, want het beeld eronder is licht. */
export const KNOP =
  "inline-block min-h-[44px] rounded-[10px] border border-[rgb(17_24_39/0.18)] bg-[rgb(255_255_255/0.94)] px-[14px] py-[8px] text-center leading-[1.35] font-bold text-[#111827] shadow-[0_1px_4px_rgb(0_0_0/0.2)] select-none touch-none aria-pressed:border-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-45";
/** De ronde knoppen + en −. */
export const KNOP_ROND = "h-[48px] w-[48px] p-0 text-[26px] leading-none";
/** Een knop om te wandelen. */
export const KNOP_WANDEL = "h-[48px] p-0 text-[20px] leading-[1.35]";

/** De labels van de maten, boven het beeld; een tik gaat erdoor naar het beeld. */
export const LABELS = "pointer-events-none absolute top-0 left-0";
/** Het label van een punt dat je in 3D aantikt. */
export const PUNTLABEL = "rounded-full bg-[rgb(17_24_39/0.86)] px-[8px] py-[2px] text-[13px] font-semibold whitespace-nowrap text-[#ffffff]";

/**
 * Een kaart in het paneel naast het beeld. Alle kaarten daar gebruiken deze
 * ene opmaak: Bekijken, Beelden, Lagen, Materialen, Inrichten, Zon, en de
 * kaarten van het verbeterplan.
 */
export const KAART = "flex min-w-0 flex-col gap-2.5 rounded-xl border bg-card p-4 text-sm shadow-xs";
/** De titel van een kaart in het paneel. */
export const KOP = "font-heading text-[15px] leading-[1.3] font-semibold";
/** Een rooster van stalen. */
export const STALENROOSTER = "grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] justify-items-center gap-1";
/** Een staal: een knop met het materiaal en zijn naam eronder. De kleuren van rand en tekst komen erbij, naargelang het in het paneel of op het beeld staat. */
export const STAAL = "grid min-h-[44px] w-[68px] content-start justify-items-center gap-1 rounded-[10px] border-2 border-transparent bg-transparent px-0.5 py-1 text-[11px] leading-[1.2] font-normal";
/** Een staal in het paneel: het volgt het thema. */
export const STAAL_IN_PANEEL = "text-inherit hover:border-border aria-pressed:border-primary aria-pressed:hover:border-primary";
/** Het vierkantje met het materiaal. */
export const STAALBEELD = "block size-[44px] rounded-[8px] border border-[rgb(17_24_39/0.2)] bg-repeat";
/** De naam onder een staal: breekt af als hij niet past. */
export const STAALNAAM = "max-w-full break-words hyphens-auto";
/** Een lijstje met bolletjes in een kaart. */
export const LIJST = "list-disc space-y-1 pl-[18px] text-sm";
/** Een link in lopende tekst. */
export const LINK = "underline underline-offset-2";
/** De knoppen om iets te draaien en te verschuiven, onder een lijn. */
export const VERPLAATSEN = "border-t pt-2.5";
/** Een kruis van vier pijlknoppen: boven, links, onder, rechts. */
export const PIJLEN = "mt-[8px] grid grid-cols-[repeat(3,44px)] gap-[6px]";
export const PIJL = "h-[40px] px-2 text-[18px]";
export const PIJL_OP = "col-start-2 row-start-1";
export const PIJL_LINKS = "col-start-1 row-start-2";
export const PIJL_NEER = "col-start-2 row-start-2";
export const PIJL_RECHTS = "col-start-3 row-start-2";
/** Velden naast elkaar zodra er plaats is: in het smalle paneel staan ze onder elkaar. */
export const VELDEN = "grid grid-cols-[repeat(auto-fit,minmax(min(180px,100%),1fr))] items-start gap-3";
