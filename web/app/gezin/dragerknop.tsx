import { heeftDrager } from "@/lib/gezin/aanpassen";
import type { Persoon } from "@/lib/gezin/afspraak";
import type { Kaart } from "@/lib/gezin/geheugen";

import { Drager } from "./drager";

/** Het knopje met wie een kaart draagt, of niets als de kaart geen drager kan hebben. */
export function Dragerknop({ kaart, personen, naar, compact, anders }: { kaart: Kaart; personen: Persoon[]; naar: "stroom" | "vandaag"; compact?: boolean; anders?: { naam: string; kleur?: "jan" | "sandra" | null } }) {
  if (!heeftDrager(kaart.soort) || kaart.opgevolgd_door) return null;
  return (
    <Drager
      kaart={kaart.id}
      naar={naar}
      compact={compact}
      anders={anders}
      nu={kaart.draagt_soort === "samen" ? "samen" : kaart.draagt_soort === "persoon" ? (kaart.draagt_persoon_id ?? "") : ""}
      keuzes={[...personen.filter((persoon) => persoon.soort === "volwassene").map((persoon) => ({ waarde: persoon.id, naam: persoon.naam, kleur: persoon.kleur })), { waarde: "samen", naam: "Samen" }, { waarde: "", naam: "Niemand" }]}
    />
  );
}
