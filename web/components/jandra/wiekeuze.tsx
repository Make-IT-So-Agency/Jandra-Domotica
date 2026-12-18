"use client";

import { Check, ChevronDown } from "lucide-react";
import { useTransition } from "react";

import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface Wiekeus {
  waarde: string;
  naam: string;
  kleur?: "jan" | "sandra" | null;
}

/**
 * Wie draagt het: een knopje met de naam. Tik en kies iemand anders; de keuze
 * gaat meteen naar de server. Wat er dan gebeurt, bepaalt wie het gebruikt.
 */
export function Wiekeuze({ nu, keuzes, kies, wat }: { nu: string; keuzes: Wiekeus[]; kies: (waarde: string) => Promise<void>; wat: string }) {
  const [bezig, start] = useTransition();
  const huidig = keuzes.find((keuze) => keuze.waarde === nu);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${wat}: ${huidig?.naam ?? "niemand"}. Tik om te wijzigen`}
        disabled={bezig}
        className={cn(
          "inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60",
          huidig?.kleur === "jan" ? "border-jan/30 bg-jan-zacht text-jan" : huidig?.kleur === "sandra" ? "border-sandra/30 bg-sandra-zacht text-sandra" : nu ? "bg-secondary text-secondary-foreground" : "border-dashed border-let-op/60 bg-let-op-zacht text-let-op",
        )}
      >
        {nu ? (huidig?.naam ?? "Iemand") : "Wie neemt dit?"}
        <ChevronDown className="size-3.5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{wat}</DropdownMenuLabel>
          {keuzes.map((keuze) => (
            <DropdownMenuItem key={keuze.waarde || "niemand"} className="min-h-10" onClick={() => (keuze.waarde === nu ? undefined : start(() => kies(keuze.waarde)))}>
              <span className="flex-1">{keuze.naam}</span>
              {keuze.waarde === nu ? <Check aria-hidden="true" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
