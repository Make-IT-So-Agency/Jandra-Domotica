import { dagenTekst, dagenTussen, korteDatum } from "@/lib/bouw/kalender";
import { factuurstand, vervaldagVan, type Factuur } from "@/lib/bouw/geld";

import { Vlag, tekstlink } from "./opmaak";

/** Hoe het met een factuur staat: betaald, te laat, binnenkort of later te betalen. */
export function Factuurlabel({ factuur, vandaag }: { factuur: Factuur; vandaag: string }) {
  if (factuur.bedrag < 0) {
    return factuur.betaald_op ? (
      <Vlag soort="goed">verrekend {korteDatum(factuur.betaald_op, vandaag)}</Vlag>
    ) : (
      <Vlag>creditnota</Vlag>
    );
  }
  const stand = factuurstand(factuur, vandaag);
  if (stand === "betaald") return <Vlag soort="goed">betaald {korteDatum(factuur.betaald_op!, vandaag)}</Vlag>;
  const dagen = dagenTussen(vandaag, vervaldagVan(factuur));
  return (
    <Vlag soort={stand === "te_laat" ? "fout" : stand === "binnenkort" ? "let-op" : ""}>
      {stand === "te_laat" ? dagenTekst(dagen) : `betalen ${dagenTekst(dagen)}`}
    </Vlag>
  );
}

/** Een streepje waar geen bedrag of bestand is. */
export function Geen() {
  return <span className="text-muted-foreground">—</span>;
}

/** Een link naar de PDF van een offerte of factuur, in een nieuw tabblad. */
export function Pdflink({ huisId, bestandId }: { huisId: number; bestandId: number | null }) {
  if (!bestandId) return <Geen />;
  return (
    <a href={`/api/bouw/document/${bestandId}?huis=${huisId}`} target="_blank" rel="noopener noreferrer" className={tekstlink}>
      PDF
    </a>
  );
}
