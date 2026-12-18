/**
 * De opmaak van het plan op het scherm: het vak waarin je sleept en zoomt, en
 * de tekenlagen van een omzetting erover. Tailwind ziet enkel klassen die hier
 * voluit staan: stel ze dus nooit samen uit stukken.
 */

/** Het kader van het plan: een rand, afgeronde hoeken, en niets dat erbuiten steekt. */
export const PLANVAK = "relative min-w-0 overflow-hidden rounded-md border border-border bg-vlak";

/**
 * Het vak waarin je sleept en zoomt. touch-none houdt de browser weg van onze
 * gebaren; niets is te selecteren, ook niet met lang drukken op een iPad.
 */
export const PLANVAK_SLEPEN = "cursor-grab touch-none select-none [-webkit-touch-callout:none] active:cursor-grabbing";

/** De hoogte van een plan dat alleen op een pagina staat. */
export const PLANHOOGTE = "h-[70dvh] min-h-[320px] max-[680px]:h-[60dvh]";

/** De hoogte van een plan met een zijbalk ernaast: zo hoog als het venster toelaat. */
export const PLANHOOGTE_WERKBLAD = "h-[calc(100dvh-200px)] min-h-[460px]";

/** Wat in het vak staat zolang het plan laadt. */
export const PLAN_LEEG = "flex h-full items-center justify-center text-muted-foreground";

/** Bij een tik in plaats van slepen: een kruis als aanwijzer, ook tijdens het drukken. */
export const PLANVAK_TIKKEN = "cursor-crosshair active:cursor-crosshair";

/* De laag over het blad: in paginapunten, dus ze zoomt mee. De lijnen blijven
   even dik dankzij non-scaling-stroke. Het blad is altijd wit, dus de kleuren
   hier ook. */
export const LAAG = {
  /** De muren die de omzetting vond, voor het 3D-model: zacht, onder de ruimtes. */
  muur: "fill-[rgba(109,40,217,0.32)] [fill-opacity:0.28] stroke-[#6d28d9] [stroke-width:1px] [vector-effect:non-scaling-stroke]",
  /** Een trap die de omzetting vond: elke vlucht met een pijl naar boven. */
  trap: "fill-[#ea580c] [fill-opacity:0.16] stroke-[#ea580c] [stroke-width:1.5px] [vector-effect:non-scaling-stroke]",
  traplijn: "fill-none stroke-[#ea580c] [stroke-width:2px] [vector-effect:non-scaling-stroke]",
  kandidaat: "fill-[rgba(124,58,237,0.12)] stroke-[#7c3aed] [stroke-width:1.5px] [stroke-dasharray:5_4] [vector-effect:non-scaling-stroke]",
  referentie: "fill-none stroke-[#2563eb] [stroke-width:1.5px] opacity-[0.85] [vector-effect:non-scaling-stroke]",
  naam: "fill-[#111827] stroke-[#ffffff] [paint-order:stroke] [font-weight:700] [text-anchor:middle] [font-family:system-ui,sans-serif]",
  deur: "fill-[#0891b2]",
  raam: "fill-[#7c3aed]",
  borstwering: "fill-[#c026d3]",
  /** Een luifel: de lijn in streepjes van het plan, en het vlak tot tegen de gevel. */
  luifel: "fill-[#0d9488] [fill-opacity:0.14] stroke-none",
  luifellijn: "fill-none stroke-[#0d9488] [stroke-width:2px] [stroke-dasharray:6_3] [vector-effect:non-scaling-stroke]",
  punt: "fill-[#dc2626]",
  lijn: "stroke-[#dc2626] [stroke-width:2px] [stroke-dasharray:6_4] [vector-effect:non-scaling-stroke]",
} as const;

/** De vulling van een ruimte, per stand. */
const RUIMTEVLAK = {
  goed: "fill-[rgba(4,120,87,0.16)]",
  nakijken: "fill-[rgba(180,83,9,0.2)]",
  uit: "fill-[rgba(107,114,128,0.08)] [stroke-dasharray:4_3]",
} as const;

/** De rand van een ruimte, per stand; de gekozen ruimte krijgt een dikke blauwe rand. */
const RUIMTERAND = {
  goed: "stroke-[#047857] [stroke-width:1.5px]",
  nakijken: "stroke-[#b45309] [stroke-width:1.5px]",
  uit: "stroke-[#9ca3af] [stroke-width:1.5px]",
} as const;

/** Een ruimte op het plan: groen als ze goed is, oranje als ze na te kijken is, grijs als ze niet meegaat. */
export function ruimteklasse(stand: keyof typeof RUIMTEVLAK, gekozen: boolean): string {
  return `${RUIMTEVLAK[stand]} ${gekozen ? "stroke-[#1d4ed8] [stroke-width:3px]" : RUIMTERAND[stand]} [vector-effect:non-scaling-stroke]`;
}
