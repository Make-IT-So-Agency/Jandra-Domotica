"use client";

import { Wiekeuze, type Wiekeus } from "@/components/jandra/wiekeuze";

import { zetDragerActie } from "./kaart-acties";

/** Wie een kaart draagt, als knopje op de kaart zelf: tik en kies iemand anders, zonder formulier. */
export function Drager({ kaart, nu, keuzes, naar, compact, anders }: { kaart: string; nu: string; keuzes: Wiekeus[]; naar: "stroom" | "vandaag" | "kaart"; compact?: boolean; anders?: { naam: string; kleur?: "jan" | "sandra" | null } }) {
  return (
    <Wiekeuze
      wat="Wie draagt het"
      compact={compact}
      anders={anders}
      nu={nu}
      keuzes={keuzes}
      kies={async (waarde) => {
        const gegevens = new FormData();
        gegevens.set("kaart", kaart);
        gegevens.set("draagt", waarde);
        gegevens.set("naar", naar);
        await zetDragerActie(gegevens);
      }}
    />
  );
}
