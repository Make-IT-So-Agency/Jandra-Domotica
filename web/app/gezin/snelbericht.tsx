"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { STROOM } from "@/lib/gezin/stroom";
import { useHub } from "./hubnaam";

/**
 * Op elke pagina van Gezin behalve het gesprek zelf: één tik naar het
 * invoerveld. Zo hoef je nergens te zoeken waar je iets kan zeggen.
 */
export function Snelbericht() {
  const hub = useHub();
  const pad = usePathname();
  if (pad === STROOM) return null;
  return (
    <Link href={`${STROOM}#bericht`} className="snelbericht">
      <span>Zeg iets tegen het gezin of {hub.de}…</span>
      <span aria-hidden>Schrijven</span>
    </Link>
  );
}
