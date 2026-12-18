import { Keuzebalk } from "@/components/jandra/paneel";
import { huispad } from "@/lib/bouw/paden";

const TABS = [
  { deel: "/werf", naam: "Foto's" },
  { deel: "/werf/dagboek", naam: "Dagboek" },
  { deel: "/werf/actiepunten", naam: "Actiepunten" },
  { deel: "/werf/oplevering", naam: "Oplevering" },
  { deel: "/werf/checklist", naam: "Checklist" },
] as const;

/** De tabs bovenaan de werf van een huis. */
export function Werfmenu({ huisId, actief }: { huisId: number; actief: (typeof TABS)[number]["deel"] }) {
  return <Keuzebalk wat="Werf" keuzes={TABS.map((tab) => ({ href: huispad(huisId, tab.deel), naam: tab.naam, actief: tab.deel === actief }))} />;
}
