"use client";

import { Check, ChevronDown, Sparkles, Users } from "lucide-react";
import { useTransition } from "react";

import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface Wiekeus {
  waarde: string;
  naam: string;
  kleur?: "jan" | "sandra" | null;
  /** Een keuze waarbij de assistent het draagt: die staan apart onderaan, met zijn teken. */
  hub?: boolean;
}

/**
 * Wie draagt het: een knopje met de naam. Tik en kies iemand anders; de keuze
 * gaat meteen naar de server. Wat er dan gebeurt, bepaalt wie het gebruikt.
 */
export function Wiekeuze({
  nu,
  keuzes,
  kies,
  wat,
  compact,
  anders,
}: {
  nu: string;
  keuzes: Wiekeus[];
  kies: (waarde: string) => Promise<void>;
  wat: string;
  /** Enkel een rondje met de eerste letter, voor in een compacte rij. */
  compact?: boolean;
  /** Wie het draagt als de kaart zelf niemand noemt: de drager van de taak. Enkel om te tonen. */
  anders?: { naam: string; kleur?: "jan" | "sandra" | null };
}) {
  const [bezig, start] = useTransition();
  const gekozen = keuzes.find((keuze) => keuze.waarde === nu);
  const huidig = nu ? gekozen : anders ? { waarde: "", naam: anders.naam, kleur: anders.kleur } : undefined;
  const toont = nu ? (gekozen?.naam ?? "Iemand") : (anders?.naam ?? "");
  const kleur = huidig?.kleur === "jan" ? "border-jan/30 bg-jan-zacht text-jan" : huidig?.kleur === "sandra" ? "border-sandra/30 bg-sandra-zacht text-sandra" : toont ? "bg-secondary text-secondary-foreground" : "border-dashed border-let-op/60 bg-let-op-zacht text-let-op";
  const rij = (keuze: Wiekeus) => (
    <DropdownMenuItem key={keuze.waarde || "niemand"} className="min-h-10" onClick={() => (keuze.waarde === nu ? undefined : start(() => kies(keuze.waarde)))}>
      {keuze.hub ? <Sparkles aria-hidden="true" /> : null}
      <span className="flex-1">{keuze.naam}</span>
      {keuze.waarde === nu ? <Check aria-hidden="true" /> : null}
    </DropdownMenuItem>
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${wat}: ${toont || "niemand"}. Tik om te wijzigen`}
        title={`${wat}: ${toont || "niemand"}`}
        disabled={bezig}
        className={cn(
          "inline-flex shrink-0 items-center justify-center border text-xs font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60",
          compact ? "size-8 rounded-full font-heading font-bold" : "h-8 gap-1 rounded-full px-3",
          kleur,
        )}
      >
        {compact ? (
          nu === "samen" || (!nu && toont === "Samen") ? (
            <Users className="size-3.5" aria-hidden="true" />
          ) : gekozen?.hub ? (
            <Sparkles className="size-3.5" aria-hidden="true" />
          ) : (
            (toont.slice(0, 1).toUpperCase() || "?")
          )
        ) : (
          <>
            {toont || "Wie neemt dit?"}
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className={keuzes.some((keuze) => keuze.hub) ? "min-w-60" : "min-w-40"}>
        <DropdownMenuGroup>
          <DropdownMenuLabel>{wat}</DropdownMenuLabel>
          {keuzes.filter((keuze) => !keuze.hub).map(rij)}
        </DropdownMenuGroup>
        {keuzes.some((keuze) => keuze.hub) ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>{keuzes.filter((keuze) => keuze.hub).map(rij)}</DropdownMenuGroup>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
