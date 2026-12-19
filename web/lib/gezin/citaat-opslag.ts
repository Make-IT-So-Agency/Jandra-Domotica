import "server-only";

import { db } from "@/lib/supabase";

import { leesBewijs } from "./begrijpen";
import { leesAntwoordOp, type Doel } from "./citaat";

/**
 * Zoekt de berichten waarop geantwoord is. Uit het gezinsgesprek mag iedereen
 * citeren; uit een eigen gesprek enkel wie het voerde. Wat hier niet uitkomt,
 * bestaat niet meer of is niet voor wie kijkt: het gesprek toont dan "gewist".
 *
 * `kijker` leeg: enkel het gezinsgesprek, voor wat de assistent daar leest.
 */
export async function zoekDoelen(kijker: string | null, nummers: (string | null | undefined)[]): Promise<Map<string, Doel>> {
  const ids = [...new Set(nummers.map(leesAntwoordOp).filter((id): id is string => id !== null))];
  const doelen = new Map<string, Doel>();
  if (ids.length === 0) return doelen;

  const [gezin, eigen] = await Promise.all([
    db().from("gezin_gezinschat").select("id, rol, persoon_id, tekst, gegevens").in("id", ids),
    kijker ? db().from("gezin_gesprek").select("id, rol, tekst, gegevens, bron:gezin_bronnen!inner(tekst, zichtbaar)").eq("persoon_id", kijker).in("id", ids) : Promise.resolve({ data: [], error: null }),
  ]);
  if (gezin.error) throw new Error(`Het gesprek lezen mislukt: ${gezin.error.message}`);
  if (eigen.error) throw new Error(`Het gesprek lezen mislukt: ${eigen.error.message}`);

  for (const rij of (gezin.data ?? []) as { id: string; rol: Doel["rol"]; persoon_id: string | null; tekst: string; gegevens: unknown }[]) {
    doelen.set(rij.id, { id: rij.id, soort: "gezin", rol: rij.rol, persoon_id: rij.persoon_id, tekst: rij.tekst, kaarten: leesBewijs(rij.gegevens).kaarten.map((kaart) => kaart.id), prive: false });
  }
  type Eigen = { id: string; rol: Doel["rol"]; tekst: string; gegevens: unknown; bron: { tekst: string; zichtbaar: string } | { tekst: string; zichtbaar: string }[] };
  for (const rij of (eigen.data ?? []) as unknown as Eigen[]) {
    const bron = Array.isArray(rij.bron) ? rij.bron[0] : rij.bron;
    doelen.set(rij.id, {
      id: rij.id,
      soort: "eigen",
      rol: rij.rol,
      persoon_id: rij.rol === "gebruiker" ? kijker : null,
      // Van jezelf staat de tekst in het bericht; van de assistent in haar antwoord.
      tekst: rij.rol === "gebruiker" ? (bron?.tekst ?? "") : rij.tekst,
      kaarten: leesBewijs(rij.gegevens).kaarten.map((kaart) => kaart.id),
      prive: bron?.zichtbaar === "eigenaar",
    });
  }
  return doelen;
}

/** Het bericht waarop een bericht in het eigen gesprek antwoordt, als dat er is. */
export async function antwoordOpVanBron(persoonId: string, bronId: string): Promise<string | null> {
  const { data, error } = await db().from("gezin_gesprek").select("antwoord_op").eq("persoon_id", persoonId).eq("bron_id", bronId).eq("rol", "gebruiker").maybeSingle();
  if (error) throw new Error(`Het gesprek lezen mislukt: ${error.message}`);
  return leesAntwoordOp((data as { antwoord_op?: unknown } | null)?.antwoord_op);
}
