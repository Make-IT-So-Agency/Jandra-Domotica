"use client";

import { Melding } from "@/components/jandra/melding";
import { cn } from "@/lib/utils";

import { PLANHOOGTE, PLANVAK, PLAN_LEEG } from "../plan-opmaak";
import { usePlanblad } from "./planblad";
import { Planvlak } from "./planvlak";

/**
 * De planviewer: het blad ophalen en tonen, om te verschuiven en te zoomen.
 * Het nakijkscherm van de omzetting gebruikt dezelfde onderdelen, met een
 * laag met de ruimtes erover.
 */
export default function Viewer({
  huisId,
  versieId,
  bestandId,
  pagina,
}: {
  huisId: number;
  versieId: number;
  bestandId: number;
  pagina: number;
}) {
  const { blad, fout } = usePlanblad(huisId, versieId, bestandId, pagina);

  if (fout) return <Melding soort="fout">{fout}</Melding>;
  if (!blad) {
    return (
      <div className={cn(PLANVAK, PLANHOOGTE)}>
        <div className={PLAN_LEEG}>Plan laden…</div>
      </div>
    );
  }
  return <Planvlak blad={blad} klasse={PLANHOOGTE} info={blad.aantal > 1 ? `blad ${pagina} van ${blad.aantal}` : null} />;
}
