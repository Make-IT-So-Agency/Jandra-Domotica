"use client";

import { Reply } from "lucide-react";
import { useEffect, useRef } from "react";

import { Icoonknop } from "@/components/jandra/icoonknop";
import type { Tekenkleur } from "@/components/jandra/persoonsteken";

/** Wat het invoerveld moet weten over het bericht waarop je antwoordt. */
export interface Antwoorddoel {
  id: string;
  naam: string;
  kleur: Tekenkleur | null;
  tekst: string;
  /** Enkel voor jou: je antwoord is dat dan ook. */
  prive: boolean;
  /** Uit je eigen gesprek met de assistent: je antwoord blijft daar. */
  eigen: boolean;
}

export const ANTWOORD_GEBEURTENIS = "gezin:antwoord";

const VEEG_VER = 64;

/**
 * Het pijltje onder een ballon: zet dat bericht klaar boven het invoerveld.
 * Op een aanraakscherm doet het bericht naar rechts vegen hetzelfde.
 */
export function Antwoordknop({ doel }: { doel: Antwoorddoel }) {
  const knop = useRef<HTMLSpanElement>(null);
  const kies = () => window.dispatchEvent(new CustomEvent<Antwoorddoel>(ANTWOORD_GEBEURTENIS, { detail: doel }));
  const laatste = useRef(kies);
  laatste.current = kies;

  useEffect(() => {
    const rij = knop.current?.closest("li");
    if (!rij) return;
    let begin: { x: number; y: number } | null = null;
    let ver = 0;
    const zet = (afstand: number) => {
      ver = afstand;
      rij.style.transform = afstand > 0 ? `translateX(${Math.min(afstand, VEEG_VER + 16)}px)` : "";
    };
    const start = (gebeurtenis: TouchEvent) => {
      // Niet vanop een knop, een link of een veld: daar wil je tikken, niet vegen.
      if (gebeurtenis.touches.length !== 1 || (gebeurtenis.target as HTMLElement).closest("button, a, input, textarea, summary")) return;
      begin = { x: gebeurtenis.touches[0].clientX, y: gebeurtenis.touches[0].clientY };
      rij.style.transition = "";
    };
    const beweeg = (gebeurtenis: TouchEvent) => {
      if (!begin) return;
      const dx = gebeurtenis.touches[0].clientX - begin.x;
      const dy = gebeurtenis.touches[0].clientY - begin.y;
      // Wie vooral naar boven of beneden beweegt, scrolt gewoon.
      if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx)) {
        begin = null;
        zet(0);
        return;
      }
      zet(dx > 12 ? dx - 12 : 0);
    };
    const stop = () => {
      if (!begin) return;
      const genoeg = ver >= VEEG_VER;
      begin = null;
      rij.style.transition = "transform 150ms ease-out";
      zet(0);
      if (genoeg) laatste.current();
    };
    rij.addEventListener("touchstart", start, { passive: true });
    rij.addEventListener("touchmove", beweeg, { passive: true });
    rij.addEventListener("touchend", stop);
    rij.addEventListener("touchcancel", stop);
    return () => {
      rij.removeEventListener("touchstart", start);
      rij.removeEventListener("touchmove", beweeg);
      rij.removeEventListener("touchend", stop);
      rij.removeEventListener("touchcancel", stop);
    };
  }, []);

  return (
    <span ref={knop} className="inline-flex">
      <Icoonknop type="button" wat={`Antwoord op dit bericht van ${doel.naam === "Jij" ? "jezelf" : doel.naam}`} onClick={kies}>
        <Reply />
      </Icoonknop>
    </span>
  );
}
