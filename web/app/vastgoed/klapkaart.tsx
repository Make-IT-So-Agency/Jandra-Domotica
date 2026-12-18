import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Een link midden in een zin: binnen de bouwstenen heeft een link geen eigen kleur meer. */
export const tekstlink = "font-medium text-primary underline underline-offset-2";

/** Een gewone opsomming met bolletjes. */
export const opsomming = "flex list-disc flex-col gap-1 pl-5 text-sm";

/**
 * Een vak dat dichtgeklapt begint: de kop is de knop, de inhoud verschijnt
 * eronder. Voor een rij die je opent om ze te wijzigen, zoals een huis of een partij.
 */
export function Klapkaart({ kop, children, id, open, className }: { kop: ReactNode; children: ReactNode; id?: string; open?: boolean; className?: string }) {
  return (
    <details id={id} open={open} className={cn("group/klap rounded-xl border bg-card shadow-xs", className)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open/klap:rotate-90" aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">{kop}</span>
      </summary>
      <div className="flex flex-col gap-3 border-t p-4">{children}</div>
    </details>
  );
}
