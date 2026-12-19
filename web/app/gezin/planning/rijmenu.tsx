"use client";

import { CalendarX, Clock, EllipsisVertical, Pencil, RotateCcw, Undo2, X } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";

import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import { haalTerugActie, reageerActie, zetWeerOpenActie } from "../vandaag/acties";

const TEKENS = { later: Clock, niet_nodig: X, kan_niet: CalendarX } as const;

/**
 * Wat je zelden nodig hebt bij een rij: later, niet nodig, kan deze week niet,
 * en de weg naar de kaart. Achter drie puntjes, zodat de rij rustig blijft.
 */
export function Rijmenu({
  titel,
  signalen,
  keuzes,
  kaart,
  naar,
  terughalen,
  heropen,
}: {
  titel: string;
  signalen: string[];
  keuzes: { reactie: string; naam: string }[];
  kaart?: string;
  naar?: "stroom";
  terughalen?: boolean;
  /** Bij iets dat afgevinkt is: de kaart en de dag, om het weer open te zetten. */
  heropen?: { kaart: string; dag: string };
}) {
  const [bezig, start] = useTransition();
  const stuur = (reactie: string) =>
    start(async () => {
      const gegevens = new FormData();
      for (const id of signalen) gegevens.append("signaal", id);
      gegevens.set("reactie", reactie);
      if (naar) gegevens.set("naar", naar);
      await reageerActie(gegevens);
    });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Meer bij ${titel}`} title="Meer" disabled={bezig} className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50">
        <EllipsisVertical className="size-4.5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuGroup>
          {heropen ? (
            <DropdownMenuItem
              className="min-h-10"
              onClick={() =>
                start(async () => {
                  const gegevens = new FormData();
                  gegevens.set("kaart", heropen.kaart);
                  gegevens.set("dag", heropen.dag);
                  await zetWeerOpenActie(gegevens);
                })
              }
            >
              <RotateCcw aria-hidden="true" />
              Toch niet gedaan
            </DropdownMenuItem>
          ) : null}
          {terughalen ? (
            <DropdownMenuItem
              className="min-h-10"
              onClick={() =>
                start(async () => {
                  const gegevens = new FormData();
                  gegevens.set("signaal", signalen[0]);
                  await haalTerugActie(gegevens);
                })
              }
            >
              <Undo2 aria-hidden="true" />
              Nu terughalen
            </DropdownMenuItem>
          ) : null}
          {keuzes.map((keuze) => {
            const Teken = TEKENS[keuze.reactie as keyof typeof TEKENS] ?? Clock;
            return (
              <DropdownMenuItem key={keuze.reactie} className="min-h-10" onClick={() => stuur(keuze.reactie)}>
                <Teken aria-hidden="true" />
                {keuze.naam}
              </DropdownMenuItem>
            );
          })}
          {kaart ? (
            <DropdownMenuItem className="min-h-10" render={<Link href={kaart} />}>
              <Pencil aria-hidden="true" />
              Aanpassen
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
