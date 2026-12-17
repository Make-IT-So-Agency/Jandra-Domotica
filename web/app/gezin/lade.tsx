"use client";

import { useEffect, useState, type ReactNode } from "react";

const SLEUTEL = "jandra-lade-dicht";

/**
 * "Open voor jou": wat nog van jou verwacht wordt, vast bovenaan de stroom.
 * Dichtklappen kan, en de app onthoudt dat op dit toestel; komt er iets
 * nieuws bij, dan gaat ze vanzelf weer open.
 */
export function Lade({ aantal, kop, eerste, children }: { aantal: number; kop: string; eerste?: string; children: ReactNode }) {
  // Dicht tot de browser weet hoe breed het scherm is: op een gsm is er geen plaats om ze standaard open te zetten.
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const breed = window.matchMedia("(min-width: 900px)").matches;
    try {
      const bewaard = window.localStorage.getItem(SLEUTEL);
      // Wie ze zelf dichtklapte: dicht zolang er niets bijkomt. Anders: open op een breed scherm.
      setOpen(bewaard === null ? breed : aantal > Number(bewaard));
    } catch {
      setOpen(breed);
    }
  }, [aantal]);

  function wissel() {
    const nieuw = !open;
    setOpen(nieuw);
    try {
      // Zelf geopend: bij een volgende keer weer open, wat het aantal ook is.
      window.localStorage.setItem(SLEUTEL, nieuw ? "-1" : String(aantal));
    } catch {
      // Zonder opslag werkt het ook, enkel niet onthouden.
    }
  }

  return (
    <section className="lade" data-open={open ? "" : undefined} aria-labelledby="lade-kop">
      <button type="button" className="ladekop" aria-expanded={open} aria-controls="lade-inhoud" onClick={wissel}>
        <span className="ladetitel">
          <strong id="lade-kop">{kop}</strong>
          {!open && eerste ? <span className="hulp">{eerste}</span> : null}
        </span>
        <span aria-hidden>{open ? "Inklappen" : "Tonen"}</span>
      </button>
      <div id="lade-inhoud" hidden={!open}>
        {children}
      </div>
    </section>
  );
}
