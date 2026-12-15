"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Houdt het gesprek bij: schuift naar het laatste bericht, en haalt de pagina
 * om de paar seconden opnieuw op zolang de hub nog aan een bericht werkt.
 * Na drie minuten stopt het: dan staat bij het bericht wat er scheelt.
 */
export function Ververs({ bezig, regels }: { bezig: boolean; regels: number }) {
  const router = useRouter();
  const einde = useRef<HTMLDivElement>(null);

  useEffect(() => {
    einde.current?.scrollIntoView({ block: "end" });
  }, [regels]);

  useEffect(() => {
    if (!bezig) return;
    const start = Date.now();
    const klok = setInterval(() => {
      if (Date.now() - start > 3 * 60 * 1000) clearInterval(klok);
      else router.refresh();
    }, 2500);
    return () => clearInterval(klok);
  }, [bezig, router]);

  return <div ref={einde} aria-hidden />;
}
