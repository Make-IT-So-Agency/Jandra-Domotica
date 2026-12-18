import "server-only";

import { cache } from "react";

import { db } from "@/lib/supabase";

import { STANDAARD_HUB, leesAssistentnaam, maakHub, type Hub } from "./assistent";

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
    return maakHub(leesAssistentnaam((data.value as { naam?: unknown }).naam));
  } catch {
    return STANDAARD_HUB;
  }
});

/** Bewaart de naam; null zet hem terug op "de hub". */
export async function bewaarAssistentnaam(naam: string | null): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ key: SLEUTEL, value: { naam }, updated_at: new Date().toISOString() });
  if (error) throw new Error(`De naam bewaren mislukt: ${error.message}`);
}
