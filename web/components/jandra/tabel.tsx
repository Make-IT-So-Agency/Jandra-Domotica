import type { ComponentProps, ReactNode } from "react";

import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/**
 * Een tabel met gegevens. Ze schuift zelf zijwaarts als ze niet past: de
 * pagina eromheen nooit. Gebruik `getal` voor een kolom met cijfers.
 *
 *   <Tabel>
 *     <Tabelkop><Rij><Kopcel>Wat</Kopcel><Kopcel getal>Bedrag</Kopcel></Rij></Tabelkop>
 *     <Tabelromp><Rij><Cel>Dak</Cel><Cel getal>1.200,00</Cel></Rij></Tabelromp>
 *   </Tabel>
 */
export function Tabel({ className, ...rest }: ComponentProps<typeof Table>) {
  // Een keuzelijst in een cel houdt een leesbare breedte: de tabel schuift dan zijwaarts in plaats van de lijst dicht te knijpen.
  return <Table className={cn("text-sm [&_[data-slot=native-select-wrapper]]:min-w-36", className)} {...rest} />;
}

export const Tabelkop = TableHeader;
export const Tabelromp = TableBody;
export const Tabelvoet = TableFooter;
export const Rij = TableRow;

interface Celopties {
  /** Een cijfer: rechts uitgelijnd, met cijfers van gelijke breedte. */
  getal?: boolean;
  /** Zo smal als de inhoud, voor een icoon of een knop. */
  smal?: boolean;
  /** Tekst die over meer regels mag lopen. Standaard blijft een cel op één regel. */
  loopt?: boolean;
}

const celklasse = ({ getal, smal, loopt }: Celopties) => cn(getal && "text-right tabular-nums", smal && "w-px", loopt && "whitespace-normal");

export function Kopcel({ getal, smal, loopt, className, ...rest }: ComponentProps<typeof TableHead> & Celopties) {
  return <TableHead className={cn("text-xs font-bold tracking-wide text-muted-foreground uppercase", celklasse({ getal, smal, loopt }), className)} {...rest} />;
}

export function Cel({ getal, smal, loopt, className, ...rest }: ComponentProps<typeof TableCell> & Celopties) {
  return <TableCell className={cn("align-top", celklasse({ getal, smal, loopt }), className)} {...rest} />;
}

/** De naam van een rij, vooraan: vet, als kop van die rij. */
export function Rijkop({ loopt, className, children, ...rest }: ComponentProps<typeof TableHead> & { loopt?: boolean; children: ReactNode }) {
  return (
    <TableHead scope="row" className={cn("h-auto py-2 align-top font-semibold text-foreground", loopt && "whitespace-normal", className)} {...rest}>
      {children}
    </TableHead>
  );
}
