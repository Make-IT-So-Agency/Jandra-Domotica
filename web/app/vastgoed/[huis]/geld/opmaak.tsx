import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";

/** Een link midden in een zin of een cel: onderlijnd, zodat ze als link te zien is. */
export const tekstlink = "font-medium underline underline-offset-2";

/** Kleine grijze tekst, voor een regel uitleg in een cel of naast een waarde. */
export const zacht = "text-xs text-muted-foreground";

/** Een label bij een rij: goed, let op, fout, of zonder kleur. */
export function Vlag({ soort = "", children }: { soort?: "goed" | "let-op" | "fout" | ""; children: ReactNode }) {
  if (soort === "fout") return <Badge variant="destructive">{children}</Badge>;
  return (
    <Badge
      variant="outline"
      className={soort === "goed" ? "border-primary/30 bg-secondary text-primary" : soort === "let-op" ? "border-let-op/40 bg-let-op-zacht text-let-op" : undefined}
    >
      {children}
    </Badge>
  );
}
