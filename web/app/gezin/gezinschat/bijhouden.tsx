"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Houdt de gezinschat bij: schuift naar het laatste bericht en haalt de pagina
 * geregeld opnieuw op zolang ze open en zichtbaar is, zodat je ziet wat de
 * ander of de hub zegt. Sneller als de hub net aangesproken is.
 */
export function Bijhouden({ regels, snel }: { regels: number; snel: boolean }) {
  const router = useRouter();
  const einde = useRef<HTMLDivElement>(null);

  useEffect(() => {
    einde.current?.scrollIntoView({ block: "end" });
  }, [regels]);

  useEffect(() => {
    const klok = setInterval(() => {
      const veld = document.getElementById("bericht") as HTMLTextAreaElement | null;
      // Niet verversen terwijl iemand typt of de pagina op de achtergrond staat.
      if (document.visibilityState === "visible" && !veld?.value) router.refresh();
    }, snel ? 3000 : 20000);
    return () => clearInterval(klok);
  }, [router, snel]);

  return <div ref={einde} aria-hidden />;
}
