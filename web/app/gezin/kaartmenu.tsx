"use client";

import { EllipsisVertical, Lock, Pencil, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";

import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import { wisItemActie, zetItemZichtbaarActie } from "./chat/acties";

/**
 * Wat je met een kaart in het gesprek kan doen, achter drie puntjes:
 * aanpassen, enkel voor jou houden of weer delen, en wissen.
 */
export function Kaartmenu({ id, titel, href, prive, zichtbaarheid }: { id: string; titel: string; href: string; prive: boolean; zichtbaarheid: boolean }) {
  const [bezig, start] = useTransition();
  const stuur = (actie: (formulier: FormData) => Promise<void>, velden: Record<string, string>) =>
    start(async () => {
      const gegevens = new FormData();
      for (const [naam, waarde] of Object.entries(velden)) gegevens.set(naam, waarde);
      await actie(gegevens);
    });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Meer bij ${titel}`} title="Meer" disabled={bezig} className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50">
        <EllipsisVertical className="size-4.5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuItem className="min-h-10" render={<Link href={href} />}>
            <Pencil aria-hidden="true" />
            Aanpassen
          </DropdownMenuItem>
          {zichtbaarheid ? (
            <DropdownMenuItem className="min-h-10" onClick={() => stuur(zetItemZichtbaarActie, { id, prive: prive ? "nee" : "ja" })}>
              {prive ? <Users aria-hidden="true" /> : <Lock aria-hidden="true" />}
              {prive ? "Delen met het gezin" : "Enkel voor mij"}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem className="min-h-10" variant="destructive" onClick={() => stuur(wisItemActie, { id })}>
            <Trash2 aria-hidden="true" />
            Wissen
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
