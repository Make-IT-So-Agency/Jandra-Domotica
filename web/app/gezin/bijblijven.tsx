"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Houdt de stroom bij: haalt de pagina geregeld opnieuw op zolang ze open en
 * zichtbaar is, zodat je ziet wat de ander of de hub zegt. Sneller zolang de
 * hub nog iets moet lezen. Schuift mee naar het laatste bericht, maar enkel
 * als je al onderaan stond: wie terugleest, blijft waar hij is.
 */
export function Bijblijven({ regels, snel }: { regels: number; snel: boolean }) {
  const router = useRouter();
  const einde = useRef<HTMLDivElement>(null);
  const eerste = useRef(true);

  useEffect(() => {
    const onderaan = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 240;
    if (eerste.current || onderaan) einde.current?.scrollIntoView({ block: "end" });
    eerste.current = false;
  }, [regels]);

  useEffect(() => {
    const klok = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, snel ? 3000 : 6000);
    const terug = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", terug);
    return () => {
      clearInterval(klok);
      document.removeEventListener("visibilitychange", terug);
    };
  }, [snel, router]);

  return <div ref={einde} aria-hidden />;
}
