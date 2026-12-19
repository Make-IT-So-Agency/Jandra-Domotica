/**
 * Licht of donker. Standaard volgt de app het toestel; wie zelf kiest, krijgt
 * die keuze op dit toestel tot hij ze weer loslaat. De keuze staat in een
 * cookie, zodat de server de pagina meteen in de juiste weergave tekent en ze
 * niet eerst even in de andere opflitst.
 */

export type Weergave = "toestel" | "licht" | "donker";

export const WEERGAVEN: Weergave[] = ["toestel", "licht", "donker"];
export const WEERGAVENAMEN: Record<Weergave, string> = { toestel: "Zoals mijn toestel", licht: "Licht", donker: "Donker" };
export const WEERGAVE_COOKIE = "weergave";

/** De gekozen weergave; al wat vreemd of leeg is, volgt het toestel. */
export function leesWeergave(ruw: unknown): Weergave {
  return ruw === "licht" || ruw === "donker" ? ruw : "toestel";
}

/** Wat er op <html> komt te staan. Leeg: de stijl kijkt naar het toestel. */
export function themaVan(weergave: Weergave): "light" | "dark" | undefined {
  return weergave === "licht" ? "light" : weergave === "donker" ? "dark" : undefined;
}
