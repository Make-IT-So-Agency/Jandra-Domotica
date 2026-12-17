import type { Gespreksregel } from "./gesprek-opslag";
import type { Chatregel } from "./gezinschat-opslag";

/**
 * De stroom: het gezinsgesprek en je eigen gesprek met de hub door elkaar, in
 * de volgorde waarin het gezegd is. Puur, zodat het apart te testen is.
 *
 * Wat "eigen" is, ziet enkel wie het schreef: de pagina haalt het per persoon
 * op, en hier komt nooit iets bij van iemand anders.
 */

export const STROOM = "/gezin";

export type Stroomregel = { soort: "gezin"; regel: Chatregel } | { soort: "eigen"; regel: Gespreksregel };

/** De oudste eerst. Op hetzelfde ogenblik: wat iemand zei voor wat de hub erop antwoordde. */
export function voegSamen(gezin: Chatregel[], eigen: Gespreksregel[]): Stroomregel[] {
  const alles: Stroomregel[] = [...gezin.map((regel) => ({ soort: "gezin" as const, regel })), ...eigen.map((regel) => ({ soort: "eigen" as const, regel }))];
  return alles.sort((a, b) => {
    const tijd = new Date(a.regel.created_at).getTime() - new Date(b.regel.created_at).getTime();
    if (tijd !== 0) return tijd;
    return (a.regel.rol === "gebruiker" ? 0 : 1) - (b.regel.rol === "gebruiker" ? 0 : 1);
  });
}

/** Waar een nieuw bericht heen gaat. */
export type Bestemming = "gezin" | "hub_gedeeld" | "prive";

/**
 * Het slotje aan: enkel voor jou, ook wat de hub eruit onthoudt. Het slotje
 * uit: voor het gezin. Een foto kan de gezinschat niet dragen; die gaat naar
 * de hub, en wat hij eruit onthoudt is voor het gezin.
 */
export function bestemming(prive: boolean, fotos: number): Bestemming {
  if (prive) return "prive";
  return fotos > 0 ? "hub_gedeeld" : "gezin";
}
