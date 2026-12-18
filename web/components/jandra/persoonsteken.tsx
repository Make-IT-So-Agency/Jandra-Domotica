import { Sparkles } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

const KLEUREN = {
  jan: "bg-jan-zacht text-jan",
  sandra: "bg-sandra-zacht text-sandra",
  assistent: "bg-primary text-primary-foreground",
  geen: "bg-muted text-muted-foreground",
} as const;

export type Tekenkleur = keyof typeof KLEUREN;

/** Het rondje van een persoon: de eerste letter in zijn of haar kleur. De assistent krijgt een sterretje. */
export function Persoonsteken({ naam, kleur, groot, className }: { naam: string; kleur?: Tekenkleur | null; groot?: boolean; className?: string }) {
  const soort = kleur ?? "geen";
  return (
    <Avatar size={groot ? "lg" : "default"} className={cn("after:hidden", className)} aria-hidden="true">
      <AvatarFallback className={cn("font-heading text-sm font-bold", KLEUREN[soort])}>{soort === "assistent" ? <Sparkles className="size-4" /> : naam.slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

/** De naam van wie iets draagt, als label in zijn of haar kleur. Zonder kleur: samen, of niemand. */
export function Dragerlabel({ naam, kleur, niemand }: { naam: string; kleur?: "jan" | "sandra" | null; niemand?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-semibold",
        kleur === "jan" ? "border-jan/30 bg-jan-zacht text-jan" : kleur === "sandra" ? "border-sandra/30 bg-sandra-zacht text-sandra" : niemand ? "border-dashed border-let-op/60 bg-let-op-zacht text-let-op" : "bg-secondary text-secondary-foreground",
      )}
    >
      {naam}
    </span>
  );
}
