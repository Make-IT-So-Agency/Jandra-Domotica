import { heeftDrager } from "@/lib/gezin/aanpassen";
import type { Persoon } from "@/lib/gezin/afspraak";
import type { Kaart } from "@/lib/gezin/geheugen";
import { hubkeuzes, hubwaardeVan, hubwerkTekst, leesHubwerk } from "@/lib/gezin/hubwerk";

import { Drager } from "./drager";

/**
 * Het knopje met wie een kaart draagt, of niets als de kaart geen drager kan
 * hebben. Onderaan de lijst staat wat de assistent zelf kan dragen: iemand
 * herinneren, het opvolgen of het uitzoeken.
 */
export function Dragerknop({
  kaart,
  personen,
  naar,
  compact,
  anders,
  hubnaam = "De hub",
}: {
  kaart: Kaart;
  personen: Persoon[];
  naar: "stroom" | "vandaag" | "kaart";
  compact?: boolean;
  anders?: { naam: string; kleur?: "jan" | "sandra" | null };
  /** Hoe de assistent heet. */
  hubnaam?: string;
}) {
  if (!heeftDrager(kaart.soort) || kaart.opgevolgd_door) return null;
  const volwassenen = personen.filter((persoon) => persoon.soort === "volwassene");
  const hubwerk = kaart.draagt_soort === "hub" ? leesHubwerk(kaart.kenmerken) : null;
  const vanHub = hubwaardeVan(kaart);
  // Opvolgen en uitzoeken zijn voor wie kiest; dat vult de server in. Hier telt enkel dat de waarde van nu in de lijst staat.
  const hub = hubkeuzes(hubnaam, volwassenen, hubwerk?.voor ?? null).map((keuze) => ({ ...keuze, hub: true }));
  if (vanHub && hubwerk && !hub.some((keuze) => keuze.waarde === vanHub)) hub.push({ waarde: vanHub, naam: `${hubnaam} ${hubwerkTekst(hubwerk, personen)}`, hub: true });
  return (
    <Drager
      kaart={kaart.id}
      naar={naar}
      compact={compact}
      anders={anders}
      nu={kaart.draagt_soort === "samen" ? "samen" : vanHub || (kaart.draagt_soort === "persoon" ? (kaart.draagt_persoon_id ?? "") : "")}
      keuzes={[...volwassenen.map((persoon) => ({ waarde: persoon.id, naam: persoon.naam, kleur: persoon.kleur })), { waarde: "samen", naam: "Samen" }, { waarde: "", naam: "Niemand" }, ...hub]}
    />
  );
}
