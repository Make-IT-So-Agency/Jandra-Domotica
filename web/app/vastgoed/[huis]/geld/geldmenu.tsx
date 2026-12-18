import { Keuzebalk } from "@/components/jandra/paneel";
import { buttonVariants } from "@/components/ui/button";
import { huispad } from "@/lib/bouw/paden";

/** De tabs bovenaan Geld, met de Excel ernaast. */
export function Geldmenu({ huisId, actief }: { huisId: number; actief: "posten" | "facturen" | "kasplanning" }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Keuzebalk
        wat="Geld"
        keuzes={[
          { href: huispad(huisId, "/geld"), naam: "Posten", actief: actief === "posten" },
          { href: huispad(huisId, "/geld/facturen"), naam: "Facturen", actief: actief === "facturen" },
          { href: huispad(huisId, "/geld/kasplanning"), naam: "Kasplanning", actief: actief === "kasplanning" },
        ]}
      />
      {/* Geen keuze in de balk: dit is een bestand om af te halen, geen pagina. */}
      <a href={`/api/bouw/geld/excel?huis=${huisId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
        Excel ↓
      </a>
    </div>
  );
}
