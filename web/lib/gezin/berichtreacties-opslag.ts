import "server-only";

import { db } from "@/lib/supabase";

import { nieuweReactie, type Berichtreactie, type Emoji } from "./berichtreacties";
import { isNummer } from "./geheugen";

/** De reacties op deze berichten uit het gezinsgesprek. */
export async function lijstReacties(berichten: string[]): Promise<Berichtreactie[]> {
  const ids = [...new Set(berichten.filter(isNummer))];
  if (ids.length === 0) return [];
  const { data, error } = await db().from("gezin_berichtreacties").select("bericht_id, persoon_id, emoji").in("bericht_id", ids).order("created_at");
  if (error) throw new Error(`De reacties lezen mislukt: ${error.message}`);
  return (data ?? []) as Berichtreactie[];
}

export interface Reactieuitkomst {
  /** De emoji die er nu staat, of null als de reactie weggehaald is. */
  emoji: Emoji | null;
  /** Wie het bericht schreef; leeg bij de assistent. */
  schrijver: string | null;
  tekst: string;
}

/**
 * Zet, vervangt of verwijdert de reactie van deze persoon op een bericht in
 * het gezinsgesprek. Geeft null terug als dat bericht niet (meer) bestaat:
 * op iets uit een eigen gesprek kan je dus nooit reageren.
 */
export async function reageerOpBericht(persoonId: string, berichtId: string, gekozen: Emoji): Promise<Reactieuitkomst | null> {
  if (!isNummer(berichtId)) return null;
  const bericht = await db().from("gezin_gezinschat").select("id, persoon_id, tekst").eq("id", berichtId).maybeSingle();
  if (bericht.error) throw new Error(`Reageren mislukt: ${bericht.error.message}`);
  if (!bericht.data) return null;

  const huidig = await db().from("gezin_berichtreacties").select("emoji").eq("bericht_id", berichtId).eq("persoon_id", persoonId).maybeSingle();
  if (huidig.error) throw new Error(`Reageren mislukt: ${huidig.error.message}`);
  const emoji = nieuweReactie((huidig.data?.emoji as string | undefined) ?? null, gekozen);

  const gedaan = emoji
    ? await db().from("gezin_berichtreacties").upsert({ bericht_id: berichtId, persoon_id: persoonId, emoji, created_at: new Date().toISOString() }, { onConflict: "bericht_id,persoon_id" })
    : await db().from("gezin_berichtreacties").delete().eq("bericht_id", berichtId).eq("persoon_id", persoonId);
  if (gedaan.error) throw new Error(`Reageren mislukt: ${gedaan.error.message}`);
  return { emoji, schrijver: (bericht.data.persoon_id as string | null) ?? null, tekst: (bericht.data.tekst as string) ?? "" };
}
