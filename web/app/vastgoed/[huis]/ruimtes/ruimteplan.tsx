import { tredelijnen } from "@/lib/bouw/drie/trappen";
import { kaderVan, middenVan } from "@/lib/bouw/omzetting/geometrie";
import type { Kader, Trapdeel, Xy } from "@/lib/bouw/omzetting/types";
import type { Ruimte } from "@/lib/bouw/types";
import { cn } from "@/lib/utils";

function pad(ringen: Xy[][]): string {
  return ringen.map((ring) => `M${ring.map(([x, y]) => `${x},${y}`).join("L")}Z`).join("");
}

/** De kleur van een vlak, per soort ruimte. De tekst staat op die lichte kleur, ook in donkere modus. */
const VLAKKLEUREN: Record<string, string> = {
  leefruimte: "fill-[#fde68a]",
  keuken: "fill-[#fde68a]",
  slaapkamer: "fill-[#bfdbfe]",
  badkamer: "fill-[#a5f3fc]",
  wc: "fill-[#a5f3fc]",
  inkom: "fill-[#e5e7eb]",
  nachthal: "fill-[#e5e7eb]",
  trap: "fill-[#e5e7eb]",
  berging: "fill-[#d9f99d]",
  technieken: "fill-[#d9f99d]",
  wasplaats: "fill-[#d9f99d]",
  garage: "fill-[#d9f99d]",
  bureau: "fill-[#ddd6fe]",
  dressing: "fill-[#ddd6fe]",
  terras: "fill-[#bbf7d0]",
};

const m2 = (waarde: number) => `${waarde.toFixed(2).replace(".", ",")} m²`;

/**
 * De ruimtes van een verdieping als tekening, in meter. Alle verdiepingen van
 * een gebouw krijgen hetzelfde kader, zodat ze onder elkaar op dezelfde
 * plaats staan. Gewone SVG, zonder JavaScript: ook op de gsm.
 */
export function Ruimteplan({
  ruimtes,
  kader,
  punten = [],
  trappen = [],
}: {
  ruimtes: Ruimte[];
  kader: Kader;
  /** De punten op deze verdieping, als bolletjes in de kleur van hun categorie. */
  punten?: { id: number; x_m: number; y_m: number; kleur: string; naam: string }[];
  /** De trappen van het plan: die hier beginnen met hun treden, die van de verdieping eronder als trapgat in streepjes. */
  trappen?: { delen: Trapdeel[]; vanOnder: boolean }[];
}) {
  const marge = 0.4;
  const x = kader.x0 - marge;
  const y = kader.y0 - marge;
  const breedte = kader.x1 - kader.x0 + 2 * marge;
  const hoogte = kader.y1 - kader.y0 + 2 * marge;
  return (
    <svg
      className="mx-auto mb-[14px] block h-auto w-full max-w-[760px]"
      viewBox={`${x} ${y} ${breedte} ${hoogte}`}
      role="img"
      aria-label={`Tekening met ${ruimtes.length === 1 ? "1 ruimte" : `${ruimtes.length} ruimtes`}`}
    >
      {ruimtes.map((ruimte) => (
        <path
          key={ruimte.id}
          d={pad(ruimte.veelhoek)}
          fillRule="evenodd"
          className={cn("stroke-[#4b5563] [stroke-width:0.04]", VLAKKLEUREN[ruimte.soort] ?? "fill-[#f5f5f4]")}
        >
          {/* Eén tekst: React vergelijkt een <title> met meer stukken anders dan de server hem schreef. */}
          <title>{`${ruimte.naam}, ${m2(ruimte.oppervlakte_m2)}`}</title>
        </path>
      ))}
      {trappen.map((trap, t) => (
        <g key={`t${t}`}>
          <title>{trap.vanOnder ? "Trapgat: de trap van de verdieping eronder" : "Trap naar boven"}</title>
          {trap.delen.map((deel, d) => (
            <path
              key={d}
              d={pad([deel.hoeken])}
              className={
                trap.vanOnder
                  ? "fill-none stroke-muted-foreground [stroke-dasharray:0.12_0.08] [stroke-width:0.03]"
                  : "fill-[#e7dccb] stroke-[#4b5563] [stroke-width:0.03]"
              }
            />
          ))}
          {trap.vanOnder
            ? null
            : trap.delen.flatMap((deel, d) =>
                tredelijnen(deel).map(([p, q], k) => (
                  <line key={`${d}-${k}`} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} className="stroke-[#4b5563] [stroke-width:0.015]" />
                )),
              )}
        </g>
      ))}
      {punten.map((punt) => (
        <circle key={`p${punt.id}`} cx={punt.x_m} cy={punt.y_m} r={0.11} fill={punt.kleur} stroke="#ffffff" strokeWidth={0.03}>
          <title>{punt.naam}</title>
        </circle>
      ))}
      {ruimtes.map((ruimte) => {
        const [mx, my] = middenVan(ruimte.veelhoek);
        // Een kleine of smalle ruimte krijgt een kleinere letter, zodat de naam
        // erin past; een letter is ongeveer 0,55 keer zo breed als hoog.
        const kader = kaderVan(ruimte.veelhoek[0] ?? []);
        const pastIn = ((kader.x1 - kader.x0) * 0.9) / Math.max(4, ruimte.naam.length * 0.55);
        const grootte = Math.max(0.1, Math.min(0.34, Math.sqrt(ruimte.oppervlakte_m2) * 0.08, pastIn));
        return (
          <text key={ruimte.id} x={mx} y={my} fontSize={grootte} className="fill-[#111827] [font-family:system-ui,sans-serif] font-bold [text-anchor:middle]">
            <tspan x={mx}>{ruimte.naam}</tspan>
            <tspan x={mx} dy={grootte * 1.25} className="font-normal">
              {m2(ruimte.oppervlakte_m2)}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}
