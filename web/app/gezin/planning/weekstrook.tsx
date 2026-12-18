"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

export interface Strookdag {
  dag: string;
  /** "vr" */
  kort: string;
  /** "18" */
  nummer: string;
  aantal: number;
}

/**
 * De dagen bovenaan de planning, als wegwijzer. De bolletjes tonen hoe vol een
 * dag zit; een tik springt naar die dag in de lijst, en wie zelf scrolt ziet
 * de dag oplichten waar hij is. De strook filtert niets weg.
 */
export function Weekstrook({ dagen }: { dagen: Strookdag[] }) {
  const [hier, setHier] = useState(dagen[0]?.dag ?? "");
  const [blad, setBlad] = useState(0);
  const bladen = Math.ceil(dagen.length / 7);

  useEffect(() => {
    const koppen = dagen.map(({ dag }) => document.getElementById(`dag-${dag}`)).filter((kop): kop is HTMLElement => !!kop);
    const kijk = () => {
      // De laatste dagkop die boven het midden van het scherm staat, is de dag waar je bent.
      const grens = window.innerHeight * 0.4;
      let nu = koppen[0]?.id.slice(4) ?? "";
      for (const kop of koppen) if (kop.getBoundingClientRect().top <= grens) nu = kop.id.slice(4);
      setHier(nu);
    };
    kijk();
    window.addEventListener("scroll", kijk, { passive: true });
    return () => window.removeEventListener("scroll", kijk);
  }, [dagen]);

  // Wie tot in de tweede week scrolt, krijgt ook die dagen in de strook.
  useEffect(() => {
    const plaats = dagen.findIndex(({ dag }) => dag === hier);
    if (plaats >= 0) setBlad(Math.floor(plaats / 7));
  }, [hier, dagen]);

  const spring = (dag: string) => {
    const eerste = dag === dagen[0]?.dag;
    if (eerste) window.scrollTo({ top: 0, behavior: "smooth" });
    else document.getElementById(`dag-${dag}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const pijl = "grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-30";
  return (
    <nav aria-label="Spring naar een dag" className="flex items-center gap-0.5">
      <button type="button" className={pijl} disabled={blad === 0} onClick={() => spring(dagen[(blad - 1) * 7].dag)} aria-label="Vorige zeven dagen">
        <ChevronLeft className="size-4" aria-hidden="true" />
      </button>
      <ol className="grid min-w-0 flex-1 grid-cols-7 gap-1">
        {dagen.slice(blad * 7, blad * 7 + 7).map((dag) => (
          <li key={dag.dag}>
            <button
              type="button"
              onClick={() => spring(dag.dag)}
              aria-current={dag.dag === hier ? "date" : undefined}
              aria-label={`${dag.kort} ${dag.nummer}: ${dag.aantal === 0 ? "niets" : dag.aantal === 1 ? "1 ding" : `${dag.aantal} dingen`}`}
              className={cn(
                "flex w-full flex-col items-center rounded-xl py-1 text-[0.7rem] leading-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                dag.dag === hier ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              <span>{dag.kort}</span>
              <span className={cn("font-heading text-base font-bold", dag.dag === hier ? "" : "text-foreground")}>{dag.nummer}</span>
              <span className={cn("h-2 text-[0.6rem] leading-none tracking-[1px]", dag.dag === hier ? "" : "text-primary")} aria-hidden="true">
                {"•".repeat(Math.min(dag.aantal, 3))}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className={pijl} disabled={blad >= bladen - 1} onClick={() => spring(dagen[(blad + 1) * 7].dag)} aria-label="Volgende zeven dagen">
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  );
}
