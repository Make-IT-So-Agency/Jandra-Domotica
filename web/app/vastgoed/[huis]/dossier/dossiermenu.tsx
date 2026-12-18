import { Keuzebalk } from "@/components/jandra/paneel";
import { huispad } from "@/lib/bouw/paden";

const TABS = [
  { deel: "/dossier", naam: "Documenten" },
  { deel: "/dossier/garanties", naam: "Garanties" },
  { deel: "/dossier/onderhoud", naam: "Onderhoud" },
] as const;

/** De tabs bovenaan het woningdossier van een huis. */
export function Dossiermenu({ huisId, actief }: { huisId: number; actief: (typeof TABS)[number]["deel"] }) {
  return <Keuzebalk wat="Woningdossier" keuzes={TABS.map((tab) => ({ href: huispad(huisId, tab.deel), naam: tab.naam, actief: tab.deel === actief }))} />;
}
