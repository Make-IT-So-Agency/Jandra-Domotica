"use client";

import { ListChecks, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * "Open voor jou": wat nog van jou verwacht wordt, als een bolletje rechts
 * boven het invoerveld. Een tik schuift de lijst naar boven open; nog een tik,
 * Escape of een tik ernaast sluit ze weer. Staat er niets open, dan is er geen
 * bolletje.
 */
export function Lade({ aantal, children }: { aantal: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const doos = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const ernaast = (gebeurtenis: PointerEvent) => {
      // Een menu van een rij (drie puntjes, wie draagt het) tekent buiten de lade: dat telt niet als ernaast.
      const doel = gebeurtenis.target as Element | null;
      if (doel?.closest('[data-slot^="dropdown-menu"]')) return;
      if (doos.current && doel && !doos.current.contains(doel)) setOpen(false);
    };
    const toets = (gebeurtenis: KeyboardEvent) => {
      if (gebeurtenis.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", ernaast);
    document.addEventListener("keydown", toets);
    return () => {
      document.removeEventListener("pointerdown", ernaast);
      document.removeEventListener("keydown", toets);
    };
  }, [open]);

  if (aantal === 0) return null;
  return (
    <div ref={doos} className="pointer-events-none absolute right-4 bottom-full z-10 mb-2 flex w-[min(calc(100%-2rem),24rem)] flex-col items-end gap-2 breed:right-0 breed:w-[min(100%,24rem)]">
      <section
        id="lade-inhoud"
        aria-labelledby="lade-kop"
        // Dicht staat de lijst onder het bolletje, onzichtbaar en niet aan te raken; open schuift ze naar boven.
        inert={!open}
        className={cn(
          "w-full origin-bottom-right rounded-2xl border bg-card shadow-lg transition-[opacity,transform] duration-200 motion-reduce:transition-none",
          open ? "pointer-events-auto translate-y-0 scale-100 opacity-100" : "translate-y-4 scale-95 opacity-0",
        )}
      >
        <h2 id="lade-kop" className="border-b px-3.5 py-2.5 font-heading text-sm font-semibold">
          Open voor jou
        </h2>
        <div className="max-h-[min(55dvh,28rem)] overflow-y-auto px-3.5 py-1">{children}</div>
      </section>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="lade-inhoud"
        aria-label={open ? "Open voor jou sluiten" : `Open voor jou: ${aantal}`}
        onClick={() => setOpen((was) => !was)}
        className={cn(
          "pointer-events-auto flex h-11 items-center gap-2 rounded-full border pr-3.5 pl-3 text-sm font-semibold shadow-md outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
          open ? "bg-card text-foreground" : "border-primary bg-primary text-primary-foreground",
        )}
      >
        {open ? <X className="size-4.5" aria-hidden="true" /> : <ListChecks className="size-4.5" aria-hidden="true" />}
        {open ? "Sluiten" : <span className="tabular-nums">{aantal} open</span>}
      </button>
    </div>
  );
}
