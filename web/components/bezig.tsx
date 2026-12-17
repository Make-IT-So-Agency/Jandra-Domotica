"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

const MERK = "data-bezig";
/** Zo lang blijft een knop hoogstens "bezig", ook als de pagina daarna niets wijzigt. */
const MAX_MS = 15_000;

const ONDERWEG = "data-onderweg";

function wis() {
  for (const knop of document.querySelectorAll(`[${MERK}]`)) knop.removeAttribute(MERK);
  document.documentElement.removeAttribute(ONDERWEG);
}

/**
 * Laat meteen zien dat een klik aangekomen is. De knop waarmee je een
 * formulier verstuurt, toont een draaiend rondje tot de pagina antwoordt, en
 * kan in die tijd niet nog eens ingedrukt worden. Na een klik op een link
 * naar een andere pagina loopt er bovenaan een balk tot die pagina er staat.
 * Eén keer in de layout, zodat het voor de hele app geldt.
 */
export function Bezig({ teken }: { teken: number }) {
  const pad = usePathname();
  const zoek = useSearchParams().toString();

  // Een nieuw adres, of een pagina die de server opnieuw opbouwde (een nieuw teken), betekent dat het antwoord er is.
  useEffect(wis, [pad, zoek, teken]);

  useEffect(() => {
    let klok: ReturnType<typeof setTimeout> | undefined;
    const bij = (gebeurtenis: SubmitEvent) => {
      const formulier = gebeurtenis.target as HTMLFormElement;
      const knop = (gebeurtenis.submitter ?? formulier.querySelector("button[type=submit], button:not([type])")) as HTMLElement | null;
      if (!knop) return;
      // Een formulier zonder actie handelt het versturen zelf af (en toont zelf wat het doet).
      if (formulier.getAttribute("action") === null) return;
      knop.setAttribute(MERK, "ja");
      clearTimeout(klok);
      klok = setTimeout(wis, MAX_MS);
    };
    const klik = (gebeurtenis: MouseEvent) => {
      if (gebeurtenis.button !== 0 || gebeurtenis.metaKey || gebeurtenis.ctrlKey || gebeurtenis.shiftKey || gebeurtenis.altKey) return;
      const link = (gebeurtenis.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      // Geen controle op defaultPrevented: Next houdt elke klik op een link zelf tegen om zonder herladen te wisselen.
      if (!link || link.target || link.hasAttribute("download") || link.origin !== location.origin) return;
      // Dezelfde pagina (of enkel een anker erin): daar komt geen nieuwe pagina van.
      if (link.pathname === location.pathname && link.search === location.search) return;
      document.documentElement.setAttribute(ONDERWEG, "ja");
      clearTimeout(klok);
      klok = setTimeout(wis, MAX_MS);
    };
    document.addEventListener("submit", bij);
    document.addEventListener("click", klik);
    return () => {
      document.removeEventListener("submit", bij);
      document.removeEventListener("click", klik);
      clearTimeout(klok);
    };
  }, []);

  return null;
}
