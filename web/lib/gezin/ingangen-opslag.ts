import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { db } from "@/lib/supabase";

import { vandaag, type Persoon } from "./afspraak";
import { maakSleutel, telMee } from "./delen";
import { isNummer } from "./geheugen";

/**
 * De persoonlijke sleutels waarmee een Opdracht iets naar de hub stuurt. De
 * databank kent enkel de vingerafdruk: wie de databank leest, kan er niets
 * mee sturen.
 */

export interface Ingang {
  id: string;
  naam: string;
  laatst_gebruikt: string | null;
  gebruikt: number;
  created_at: string;
}

const afdruk = (sleutel: string) => createHash("sha256").update(sleutel).digest("hex");

export async function lijstIngangen(persoonId: string): Promise<Ingang[]> {
  const { data, error } = await db().from("gezin_ingangen").select("id, naam, laatst_gebruikt, gebruikt, created_at").eq("persoon_id", persoonId).order("created_at");
  if (error) throw new Error(`De sleutels lezen mislukt: ${error.message}`);
  return (data ?? []) as Ingang[];
}

/** Maakt een sleutel. Dit is de enige keer dat ze leesbaar bestaat. */
export async function maakIngang(persoonId: string, naam: string): Promise<string> {
  const bestaand = await lijstIngangen(persoonId);
  if (bestaand.length >= 5) throw new Error("Je hebt al vijf sleutels. Haal er eerst een weg.");
  const sleutel = maakSleutel(randomBytes(32));
  const { error } = await db().from("gezin_ingangen").insert({ persoon_id: persoonId, naam, sleutel_hash: afdruk(sleutel) });
  if (error) throw new Error(`De sleutel bewaren mislukt: ${error.message}`);
  return sleutel;
}

export async function wisIngang(persoonId: string, id: string): Promise<void> {
  if (!isNummer(id)) return;
  const { error } = await db().from("gezin_ingangen").delete().eq("id", id).eq("persoon_id", persoonId);
  if (error) throw new Error(`De sleutel weghalen mislukt: ${error.message}`);
}

export type Toegang = { soort: "ok"; persoon: Persoon } | { soort: "onbekend" } | { soort: "te-veel" };

/**
 * Wie er achter een sleutel zit. Telt het gebruik mee en houdt bij wanneer
 * de sleutel laatst werkte. Enkel een volwassene met een aanmelding komt
 * binnen: wie bij Gebruikers losgekoppeld is, kan ook hierlangs niets meer.
 */
export async function persoonMetSleutel(sleutel: string): Promise<Toegang> {
  const { data, error } = await db()
    .from("gezin_ingangen")
    .select("id, teldag, telling, gebruikt, persoon:gezin_personen!inner(id, naam, soort, kleur, volgorde, gebruiker_id)")
    .eq("sleutel_hash", afdruk(sleutel))
    .maybeSingle();
  if (error) throw new Error(`De sleutel nakijken mislukt: ${error.message}`);
  if (!data) return { soort: "onbekend" };
  const persoon = (Array.isArray(data.persoon) ? data.persoon[0] : data.persoon) as unknown as Persoon;
  if (!persoon || persoon.soort !== "volwassene" || !persoon.gebruiker_id) return { soort: "onbekend" };

  const stand = telMee({ teldag: data.teldag as string | null, telling: data.telling as number }, vandaag());
  if (!stand.mag) return { soort: "te-veel" };
  const bijgewerkt = await db()
    .from("gezin_ingangen")
    .update({ teldag: stand.teldag, telling: stand.telling, gebruikt: (data.gebruikt as number) + 1, laatst_gebruikt: new Date().toISOString() })
    .eq("id", data.id);
  if (bijgewerkt.error) console.error("Gezin: het gebruik van een sleutel bijhouden mislukt:", bijgewerkt.error.message);
  return { soort: "ok", persoon };
}
