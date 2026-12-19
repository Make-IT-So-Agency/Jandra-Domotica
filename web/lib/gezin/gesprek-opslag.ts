import "server-only";

import { db } from "@/lib/supabase";

import { koppelBijlagen, ruimLosseBijlagenOp } from "./bijlagen-opslag";
import { leesBewijs, type Bewijs } from "./begrijpen";
import { isNummer } from "./geheugen";

/**
 * Het gesprek van één gezinslid met de hub. Elke functie krijgt de persoon
 * mee: niemand leest het gesprek van een ander.
 */

export interface Gespreksbron {
  id: string;
  tekst: string;
  staat: "te_verwerken" | "verwerkt" | "mislukt";
  zichtbaar: "gezin" | "eigenaar";
  pogingen: number;
  gestart_op: string | null;
  laatste_fout: string | null;
  created_at: string;
}

export interface Gespreksregel {
  id: string;
  rol: "gebruiker" | "hub";
  tekst: string;
  bewijs: Bewijs;
  created_at: string;
  /** Het bericht waarop dit een antwoord is: uit dit gesprek of uit het gezinsgesprek. */
  antwoord_op: string | null;
  bron: Gespreksbron;
}

const BRONVELDEN = "id, tekst, staat, zichtbaar, pogingen, gestart_op, laatste_fout, created_at";

/** De laatste regels van het gesprek, de oudste eerst. */
export async function lijstGesprek(persoonId: string, max = 80): Promise<Gespreksregel[]> {
  const { data, error } = await db()
    .from("gezin_gesprek")
    .select(`id, rol, tekst, gegevens, created_at, antwoord_op, bron:gezin_bronnen!inner(${BRONVELDEN})`)
    .eq("persoon_id", persoonId)
    .order("created_at", { ascending: false })
    .order("rol", { ascending: false })
    .limit(max);
  if (error) throw new Error(`Het gesprek lezen mislukt: ${error.message}`);
  return ((data ?? []) as unknown as (Omit<Gespreksregel, "bewijs" | "bron"> & { gegevens: unknown; bron: Gespreksbron | Gespreksbron[] })[])
    .map(({ gegevens, bron, ...regel }) => ({ ...regel, antwoord_op: regel.antwoord_op ?? null, bewijs: leesBewijs(gegevens), bron: Array.isArray(bron) ? bron[0] : bron }))
    .reverse();
}

/**
 * Bewaart wat een gezinslid zegt: eerst de bron, dan de foto's eraan, dan de
 * regel in het gesprek. Begrijpen komt daarna. Geeft het nummer van de bron.
 */
export async function bewaarBericht(persoonId: string, wat: { tekst: string; prive: boolean; bijlagen: string[]; antwoordOp?: string | null }): Promise<{ bronId: string; fotos: number }> {
  const { data, error } = await db()
    .from("gezin_bronnen")
    .insert({ kanaal: "chat", van_persoon_id: persoonId, tekst: wat.tekst, vertrouwen: "zelf_gezegd", zichtbaar: wat.prive ? "eigenaar" : "gezin", soort: "invoer" })
    .select("id")
    .single();
  if (error) throw new Error(`Je bericht bewaren mislukt: ${error.message}`);
  const bronId = data.id as string;

  const fotos = await koppelBijlagen(persoonId, bronId, wat.bijlagen).catch((fout) => {
    console.error("Gezin: foto's aan een bericht hangen mislukt", fout instanceof Error ? fout.message : fout);
    return 0;
  });

  const regel = await db().from("gezin_gesprek").insert({ persoon_id: persoonId, rol: "gebruiker", bron_id: bronId, antwoord_op: wat.antwoordOp ?? null });
  if (regel.error) {
    await db().from("gezin_bronnen").delete().eq("id", bronId);
    throw new Error(`Je bericht bewaren mislukt: ${regel.error.message}`);
  }
  return { bronId, fotos };
}

/** Zet een bericht op verwerkt zonder dat de AI het las: de hub handelde het zelf af. */
export async function sluitBericht(bronId: string): Promise<void> {
  const { error } = await db().from("gezin_bronnen").update({ staat: "verwerkt" }).eq("id", bronId).eq("kanaal", "chat").eq("staat", "te_verwerken");
  if (error) throw new Error(`Je bericht bewaren mislukt: ${error.message}`);
}

/** Het antwoord van de hub op een bericht. */
export async function bewaarAntwoord(persoonId: string, bronId: string, tekst: string, bewijs: Bewijs): Promise<void> {
  const { error } = await db().from("gezin_gesprek").insert({ persoon_id: persoonId, rol: "hub", bron_id: bronId, tekst: tekst.slice(0, 8000), gegevens: bewijs });
  if (error) throw new Error(`Het antwoord bewaren mislukt: ${error.message}`);
}

/** Eén regel van de hub in het gesprek van deze persoon; null als ze er niet is. */
export async function zoekAntwoord(persoonId: string, id: string): Promise<{ id: string; bewijs: Bewijs } | null> {
  if (!isNummer(id)) return null;
  const { data, error } = await db().from("gezin_gesprek").select("id, gegevens").eq("id", id).eq("persoon_id", persoonId).eq("rol", "hub").maybeSingle();
  if (error) throw new Error(`Het gesprek lezen mislukt: ${error.message}`);
  return data ? { id: data.id as string, bewijs: leesBewijs(data.gegevens) } : null;
}

export async function bewaarBewijs(id: string, bewijs: Bewijs): Promise<void> {
  const { error } = await db().from("gezin_gesprek").update({ gegevens: bewijs }).eq("id", id);
  if (error) throw new Error(`Het gesprek bijwerken mislukt: ${error.message}`);
}

/** Zet een mislukt of wachtend bericht van deze persoon weer klaar voor een nieuwe poging. */
export async function zetOpnieuwKlaar(persoonId: string, bronId: string): Promise<boolean> {
  if (!isNummer(bronId)) return false;
  const { data, error } = await db()
    .from("gezin_bronnen")
    .update({ staat: "te_verwerken", pogingen: 0, gestart_op: null, laatste_fout: null })
    .eq("id", bronId)
    .eq("kanaal", "chat")
    .eq("van_persoon_id", persoonId)
    .in("staat", ["te_verwerken", "mislukt"])
    .select("id");
  if (error) throw new Error(`Opnieuw proberen mislukt: ${error.message}`);
  return (data ?? []).length > 0;
}

/** Maakt het gesprek leeg. Wat onthouden is, blijft in het geheugen. */
export async function wisGesprek(persoonId: string): Promise<number> {
  const { data, error } = await db().rpc("gezin_wis_gesprek", { p_persoon: persoonId });
  if (error) throw new Error(`Het gesprek leegmaken mislukt: ${error.message}`);
  // De foto's bij een gewiste vraag hangen nu los: hun bestanden gaan mee weg.
  await ruimLosseBijlagenOp().catch((fout) => console.error("Gezin: foto's opruimen na het leegmaken mislukt", fout instanceof Error ? fout.message : fout));
  return Number(data ?? 0);
}

/** De berichten die nog verwerkt moeten worden en waar nu geen poging voor loopt, de oudste eerst. */
export async function lijstTeVerwerken(maxPogingen: number, max = 20): Promise<string[]> {
  const grens = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data, error } = await db()
    .from("gezin_bronnen")
    .select("id")
    .eq("kanaal", "chat")
    .eq("staat", "te_verwerken")
    .lt("pogingen", maxPogingen)
    .or(`gestart_op.is.null,gestart_op.lt.${grens}`)
    .order("created_at")
    .limit(max);
  if (error) throw new Error(`De wachtende berichten lezen mislukt: ${error.message}`);
  return (data ?? []).map((rij) => rij.id as string);
}
