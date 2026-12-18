"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

const SLEUTEL = "jandra-lade-dicht";

/**
 * "Open voor jou": wat nog van jou verwacht wordt, vast bovenaan de stroom.
 * Dichtklappen kan, en de app onthoudt dat op dit toestel; komt er iets
 * nieuws bij, dan gaat ze vanzelf weer open.
 */
export function Lade({ aantal, kop, eerste, children, className }: { aantal: number; kop: string; eerste?: string; children: ReactNode; className?: string }) {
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

  function wissel(nieuw: boolean) {
    setOpen(nieuw);
    try {
      // Zelf geopend: bij een volgende keer weer open, wat het aantal ook is.
      window.localStorage.setItem(SLEUTEL, nieuw ? "-1" : String(aantal));
    } catch {
      // Zonder opslag werkt het ook, enkel niet onthouden.
    }
  }

  return (
    <Collapsible open={open} onOpenChange={wissel} render={<section aria-labelledby="lade-kop" />} className={cn("rounded-xl border bg-card shadow-xs", className)}>
      <CollapsibleTrigger className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        {aantal > 0 ? <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{aantal}</span> : null}
        <span className="flex min-w-0 flex-1 flex-col">
          <strong id="lade-kop" className="font-heading text-sm font-semibold">
            {kop}
          </strong>
          {!open && eerste ? <span className="truncate text-xs text-muted-foreground">{eerste}</span> : null}
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden="true" />
        <span className="sr-only">{open ? "Inklappen" : "Tonen"}</span>
      </CollapsibleTrigger>
      <CollapsibleContent className="max-h-[60dvh] overflow-y-auto border-t px-3.5 py-3 ruim:max-h-[calc(100dvh-140px)]">{children}</CollapsibleContent>
    </Collapsible>
  );
}
