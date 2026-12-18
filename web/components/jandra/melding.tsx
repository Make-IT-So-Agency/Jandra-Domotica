import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const SOORTEN = {
  goed: { klasse: "border-primary/30 bg-secondary text-foreground", Teken: CircleCheck, tekenklasse: "text-primary" },
  fout: { klasse: "border-destructive/30 bg-fout-zacht text-foreground", Teken: CircleAlert, tekenklasse: "text-destructive" },
  info: { klasse: "bg-card text-foreground", Teken: Info, tekenklasse: "text-muted-foreground" },
  "let-op": { klasse: "border-let-op/30 bg-let-op-zacht text-foreground", Teken: TriangleAlert, tekenklasse: "text-let-op" },
} as const;

/** Een melding boven of tussen de inhoud: gelukt, mislukt, of let op. */
export function Melding({ soort = "goed", actie, children }: { soort?: keyof typeof SOORTEN; actie?: ReactNode; children: ReactNode }) {
  const { klasse, Teken, tekenklasse } = SOORTEN[soort];
  return (
    <div role={soort === "fout" ? "alert" : "status"} className={cn("flex flex-wrap items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm", klasse)}>
      <Teken className={cn("mt-0.5 size-4 shrink-0", tekenklasse)} aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-40">{children}</div>
      {actie}
    </div>
  );
}

/** De melding die een actie via het adres meegeeft (?soort=goed|fout&melding=…). Zonder melding: niets. */
export function Urlmelding({ soort, melding }: { soort?: string; melding?: string }) {
  if (!melding) return null;
  return <Melding soort={soort === "fout" ? "fout" : "goed"}>{melding}</Melding>;
}
