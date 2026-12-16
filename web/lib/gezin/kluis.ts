import "server-only";

import { ontsleutel, versleutel } from "@/lib/bouw/geheim";
import { db } from "@/lib/supabase";

/**
 * De kluis van Gezin: geheimen die je in de app ingeeft, versleuteld in de
 * databank (zie lib/bouw/geheim.ts: AES-256-GCM, de sleutel afgeleid uit
 * AUTH_SECRET, die enkel bij Vercel staat). Een geheim verlaat de server
 * nooit: de schermen krijgen enkel `zichtbaar` te zien.
 *
 * Lezen gebeurt vaak (bij elke vraag aan de AI-dienst), dus wat gelezen is,
 * blijft een halve minuut in het geheugen van de server.
 */

const LABEL = (naam: string) => `gezin-kluis:${naam}`;
const HOUDBAAR_MS = 30_000;

interface Vak {
  /** Het geheim zelf; null als er niets staat of als het niet meer te lezen valt. */
  geheim: string | null;
  aanwezig: boolean;
  zichtbaar: string;
  updated_at: string | null;
  gelezen: number;
}

const geheugen = new Map<string, Vak>();

async function vak(naam: string): Promise<Vak> {
  const bekend = geheugen.get(naam);
  if (bekend && Date.now() - bekend.gelezen < HOUDBAAR_MS) return bekend;
  const { data, error } = await db().from("gezin_kluis").select("waarde, zichtbaar, updated_at").eq("naam", naam).maybeSingle();
  if (error) throw new Error(`De kluis lezen mislukt: ${error.message}`);
  const gelezen: Vak = data
    ? { geheim: ontsleutel(data.waarde as string, LABEL(naam)), aanwezig: true, zichtbaar: (data.zichtbaar as string) ?? "", updated_at: data.updated_at as string, gelezen: Date.now() }
    : { geheim: null, aanwezig: false, zichtbaar: "", updated_at: null, gelezen: Date.now() };
  geheugen.set(naam, gelezen);
  return gelezen;
}

/** Het geheim, of null als het er niet is of niet meer te lezen valt. Gooit nooit: een kluis die niet antwoordt, is een lege kluis. */
export async function leesGeheim(naam: string): Promise<string | null> {
  try {
    return (await vak(naam)).geheim;
  } catch (fout) {
    console.error("Gezin: de kluis lezen mislukt:", fout instanceof Error ? fout.message : fout);
    return null;
  }
}

export interface Kluisstand {
  aanwezig: boolean;
  leesbaar: boolean;
  zichtbaar: string;
  updated_at: string | null;
}

/** Wat een scherm over een geheim mag weten. Nooit het geheim zelf. */
export async function kluisstand(naam: string): Promise<Kluisstand> {
  try {
    const gelezen = await vak(naam);
    return { aanwezig: gelezen.aanwezig, leesbaar: gelezen.geheim !== null, zichtbaar: gelezen.zichtbaar, updated_at: gelezen.updated_at };
  } catch (fout) {
    console.error("Gezin: de kluis lezen mislukt:", fout instanceof Error ? fout.message : fout);
    return { aanwezig: false, leesbaar: false, zichtbaar: "", updated_at: null };
  }
}

/** Bewaart een geheim, versleuteld. Met `enkelNieuw` wordt een bestaand geheim nooit overschreven; geeft dan false terug als er al een stond. */
export async function bewaarGeheim(naam: string, geheim: string, wat: { zichtbaar: string; door: string; enkelNieuw?: boolean }): Promise<boolean> {
  const rij = { naam, waarde: versleutel(geheim, LABEL(naam)), zichtbaar: wat.zichtbaar, gewijzigd_door: wat.door, updated_at: new Date().toISOString() };
  const { error } = wat.enkelNieuw ? await db().from("gezin_kluis").insert(rij) : await db().from("gezin_kluis").upsert(rij, { onConflict: "naam" });
  geheugen.delete(naam);
  if (error?.code === "23505" && wat.enkelNieuw) return false;
  if (error) throw new Error(`In de kluis bewaren mislukt: ${error.message}`);
  return true;
}

export async function wisGeheim(naam: string): Promise<void> {
  const { error } = await db().from("gezin_kluis").delete().eq("naam", naam);
  geheugen.delete(naam);
  if (error) throw new Error(`Uit de kluis wissen mislukt: ${error.message}`);
}
