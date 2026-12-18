import { dagenTussen, korteDatum, maandnaam } from "@/lib/bouw/kalender";
import { groepeer, standVan, tijdasVan, type Planningsitem } from "@/lib/bouw/planning";
import { cn } from "@/lib/utils";

import { Scrollvak } from "./scrollvak";

/**
 * De planning als tijdlijn: per fase een rij met de taken eronder, de
 * mijlpalen als ruit, de deadlines van de keuzes op een eigen rij, en een lijn
 * op vandaag. Links de namen, die blijven staan; rechts de tekening, die
 * zijwaarts scrolt en bij vandaag opent. Dezelfde gegevens staan als lijst
 * onder de tekening.
 */

const RIJ = 26;
const KOP = 36;
const LINKS = 8;
/** Ruimte rechts voor de naam van een aannemer naast de laatste balk. */
const RECHTS = 180;

export interface Markering {
  id: number;
  titel: string;
  datum: string;
  href: string;
}

type Rij = { soort: "item"; item: Planningsitem; fase: boolean } | { soort: "kop"; tekst: string };

/** Eén naam links: precies één rij hoog, zodat ze gelijk loopt met haar balk. */
const NAAM = "flex items-center overflow-hidden pr-2 text-ellipsis whitespace-nowrap text-foreground no-underline";
const naamklasse = (fase: boolean) => cn(NAAM, fase ? "pl-2 font-semibold" : "pl-5 max-[680.98px]:pl-3");

/** De kleur van een balk en van een mijlpaal, naar hun stand. */
const BALK: Record<ReturnType<typeof standVan>, string> = {
  gepland: "fill-primary opacity-55",
  bezig: "fill-primary opacity-100",
  klaar: "fill-(--goed) opacity-80",
  te_laat: "fill-destructive opacity-85",
};
const MIJLPAAL: Record<ReturnType<typeof standVan>, string> = {
  gepland: "fill-foreground",
  bezig: "fill-foreground",
  klaar: "fill-(--goed) opacity-80",
  te_laat: "fill-destructive opacity-85",
};

const kort = (tekst: string, max: number) => (tekst.length > max ? `${tekst.slice(0, max - 1)}…` : tekst);
export function Tijdlijn({
  items,
  partijnamen,
  deadlines,
  vandaag,
  planningpad,
}: {
  items: Planningsitem[];
  partijnamen: Map<number, string>;
  deadlines: Markering[];
  vandaag: string;
  /**
   * De planning van het huis, waar een taak naartoe linkt. Zonder, voor wie
   * via een link kijkt: geen links naar schermen die enkel wij zien.
   */
  planningpad?: string;
}) {
  const alleenLezen = !planningpad;
  const link = (item: Planningsitem) => `${planningpad}?item=${item.id}#wijzigen`;
  const rijen: Rij[] = [];
  for (const groep of groepeer(items)) {
    if (groep.fase) rijen.push({ soort: "item", item: groep.fase, fase: true });
    else rijen.push({ soort: "kop", tekst: groep.items.every((item) => item.soort === "mijlpaal") ? "Mijlpalen" : "Zonder fase" });
    for (const item of groep.items) rijen.push({ soort: "item", item, fase: false });
  }

  const as = tijdasVan(
    [...items.flatMap((item) => [item.begindatum, item.einddatum ?? item.begindatum]), ...deadlines.map((d) => d.datum)],
    vandaag,
  );
  // Ongeveer 90 pixels per maand; een lange planning wat dichter.
  const px = as.dagen > 730 ? 2 : 3;
  const x = (datum: string) => LINKS + dagenTussen(as.begin, datum) * px;
  const aantalRijen = rijen.length + (deadlines.length > 0 ? 1 : 0);
  const hoogte = KOP + aantalRijen * RIJ + 6;
  const breedte = LINKS + as.dagen * px + RECHTS;
  const y = (rij: number) => KOP + rij * RIJ;
  const opVandaag = vandaag >= as.begin && vandaag <= as.einde;

  return (
    <div className="mb-[18px] flex min-w-0 overflow-hidden rounded-md border bg-card">
      <div className="w-[230px] flex-none border-r text-[13px] max-[680.98px]:w-[132px] max-[680.98px]:text-[12px]" style={{ paddingTop: KOP }}>
        {rijen.map((rij) =>
          rij.soort === "kop" ? (
            <div key="los" className={naamklasse(true)} style={{ height: RIJ }}>
              {rij.tekst}
            </div>
          ) : alleenLezen ? (
            <div key={rij.item.id} className={naamklasse(rij.fase)} style={{ height: RIJ }} title={rij.item.titel}>
              <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">
                {rij.item.soort === "mijlpaal" ? "◆ " : ""}
                {rij.item.titel}
              </span>
            </div>
          ) : (
            <a
              key={rij.item.id}
              href={link(rij.item)}
              // Een flexbox kapt geen tekst af met een beletselteken; een blok wel.
              className={cn(naamklasse(rij.fase), "block leading-[26px] hover:underline")}
              style={{ height: RIJ }}
              title={rij.item.titel}
            >
              {rij.item.soort === "mijlpaal" ? "◆ " : ""}
              {rij.item.titel}
            </a>
          ),
        )}
        {deadlines.length > 0 ? (
          <div className={naamklasse(true)} style={{ height: RIJ }}>
            Keuzes: beslissen
          </div>
        ) : null}
      </div>

      <Scrollvak className="min-w-0 flex-1 overflow-x-auto [-webkit-overflow-scrolling:touch]" start={opVandaag ? x(vandaag) - 120 : 0}>
        <svg
          width={breedte}
          height={hoogte}
          viewBox={`0 0 ${breedte} ${hoogte}`}
          className="block max-w-none text-[12px]"
          role="img"
          aria-label={`Tijdlijn van ${korteDatum(as.begin)} tot ${korteDatum(as.einde)}, met ${items.length} fasen, taken en mijlpalen`}
        >
          {as.maanden.map((maand, index) => {
            const volgende = as.maanden[index + 1];
            const eind = volgende ? x(volgende) : x(as.einde) + px;
            const jaar = index === 0 || maand.slice(5, 7) === "01";
            return (
              <g key={maand}>
                {index % 2 === 1 ? (
                  <rect className="fill-vlak" x={x(maand)} y={KOP - 6} width={eind - x(maand)} height={hoogte - KOP + 6} />
                ) : null}
                <line className="stroke-border [stroke-width:1]" x1={x(maand)} x2={x(maand)} y1={4} y2={hoogte} />
                <text className="fill-muted-foreground" x={x(maand) + 4} y={16}>
                  {maandnaam(maand)}
                </text>
                {jaar ? (
                  <text className="fill-foreground font-semibold" x={x(maand) + 4} y={29}>
                    {maand.slice(0, 4)}
                  </text>
                ) : null}
              </g>
            );
          })}

          {rijen.map((rij, index) => {
            if (rij.soort === "kop") return null;
            const { item, fase } = rij;
            const boven = y(index);
            const begin = x(item.begindatum);
            const breedteBalk = (dagenTussen(item.begindatum, item.einddatum ?? item.begindatum) + 1) * px;
            const partij = item.partij_id ? partijnamen.get(item.partij_id) : undefined;
            const periode =
              item.einddatum && item.einddatum !== item.begindatum
                ? `${korteDatum(item.begindatum)} – ${korteDatum(item.einddatum)}`
                : korteDatum(item.begindatum);
            const stand = standVan(item, vandaag);
            return (
              <a key={item.id} href={alleenLezen ? undefined : link(item)}>
                <title>{[item.titel, periode, partij].filter(Boolean).join(" · ")}</title>
                {item.soort === "mijlpaal" ? (
                  <path className={MIJLPAAL[stand]} d={`M ${begin + px / 2} ${boven + 5} l 8 8 l -8 8 l -8 -8 z`} />
                ) : (
                  <rect
                    className={fase ? "fill-muted-foreground opacity-35" : BALK[stand]}
                    x={begin}
                    y={fase ? boven + 9 : boven + 6}
                    width={breedteBalk}
                    height={fase ? 8 : RIJ - 12}
                    rx={3}
                  />
                )}
                {partij && !fase && item.soort !== "mijlpaal" ? (
                  <text className="fill-muted-foreground text-[11px]" x={begin + breedteBalk + 6} y={boven + RIJ / 2 + 4}>
                    {kort(partij, 26)}
                  </text>
                ) : null}
              </a>
            );
          })}

          {deadlines.map((deadline) => (
            <a key={deadline.id} href={deadline.href}>
              {/* Eén tekst: React verwacht in een title geen losse stukken. */}
              <title>{`${deadline.titel}: beslissen tegen ${korteDatum(deadline.datum)}`}</title>
              <circle className="fill-let-op stroke-card [stroke-width:2]" cx={x(deadline.datum) + px / 2} cy={y(rijen.length) + RIJ / 2} r={6} />
            </a>
          ))}

          {opVandaag ? (
            <line className="stroke-destructive [stroke-dasharray:4_3] [stroke-width:2]" x1={x(vandaag) + px / 2} x2={x(vandaag) + px / 2} y1={KOP - 6} y2={hoogte} />
          ) : null}
        </svg>
      </Scrollvak>
    </div>
  );
}
