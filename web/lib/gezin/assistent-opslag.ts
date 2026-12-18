import "server-only";

import { cache } from "react";

import { db } from "@/lib/supabase";

import { STANDAARD_HUB, leesAssistentnaam, maakHub, naWissel, type Hub } from "./assistent";

const SLEUTEL = "gezin_assistent";

/**
 * Hoe de assistent van het gezin heet. Eén keer per pagina opgezocht. Lukt
 * het lezen niet, dan heet hij "de hub": een naam mag nooit een scherm
 * onderuit halen.
 */
export const leesHub = cache(async (): Promise<Hub> => {
  try {
    const { data, error } = await db().from("app_settings").select("value").eq("key", SLEUTEL).maybeSingle();
    if (error || !data?.value) return STANDAARD_HUB;
    const waarde = data.value as { naam?: unknown; vroeger?: unknown };
    const vroeger = Array.isArray(waarde.vroeger) ? waarde.vroeger.map(leesAssistentnaam).filter((naam): naam is string => naam !== null) : [];
    return maakHub(leesAssistentnaam(waarde.naam), vroeger);
  } catch {
    return STANDAARD_HUB;
  }
});

/** Bewaart de naam; null zet hem terug op "de hub". De vorige naam blijft bewaard, zodat oude berichten mee van naam wisselen. */
export async function bewaarAssistentnaam(naam: string | null): Promise<void> {
  const nu = await leesHub();
  const vroeger = naWissel(nu.vroeger, nu.naam, naam);
  const { error } = await db().from("app_settings").upsert({ key: SLEUTEL, value: { naam, vroeger }, updated_at: new Date().toISOString() });
  if (error) throw new Error(`De naam bewaren mislukt: ${error.message}`);
}
