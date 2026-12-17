import "server-only";

import { db } from "@/lib/supabase";

import { type Drager, type Fase, type HoeVaak, type Keuze, type Persoon, type Taak } from "./afspraak";

/**
 * Lezen en schrijven van de afspraak van Gezin. Alles loopt server-side met
 * de service-sleutel; wie iets mag, beslist lib/toegang.ts.
 */

const PERSOONVELDEN = "id, naam, soort, kleur, volgorde, gebruiker_id";
const TAAKVELDEN = "id, naam, domein, volgorde, af_is, actief, hoe_vaak";
const DRAGERVELDEN = "id, taak_id, fase, soort, persoon_id, geldig_van, geldig_tot, gewijzigd_door";

export async function lijstPersonen(): Promise<Persoon[]> {
  const { data, error } = await db().from("gezin_personen").select(PERSOONVELDEN).order("volgorde");
  if (error) throw new Error(`Personen lezen mislukt: ${error.message}`);
  return (data ?? []) as Persoon[];
}

/** De persoon achter een aanmelding; null als die gebruiker geen gezinslid is. */
export async function persoonVanGebruiker(gebruikerId: string): Promise<Persoon | null> {
  // Een vaste beheerder zonder rij heeft geen echt nummer, en kan dus nog niet gekoppeld zijn.
  if (!/^[0-9a-f-]{36}$/i.test(gebruikerId)) return null;
  const { data, error } = await db()
    .from("gezin_personen")
    .select(PERSOONVELDEN)
    .eq("gebruiker_id", gebruikerId)
    .maybeSingle();
  if (error) throw new Error(`Gezinslid opzoeken mislukt: ${error.message}`);
  return (data as Persoon | null) ?? null;
}

/**
 * Koppelt een gebruiker aan een persoon van het gezin, of maakt die koppeling
 * los met null. Een gebruiker is hoogstens één persoon, en omgekeerd.
 */
export async function koppelGezinslid(gebruikerId: string, persoonId: string | null): Promise<void> {
  const los = await db().from("gezin_personen").update({ gebruiker_id: null }).eq("gebruiker_id", gebruikerId);
  if (los.error) throw new Error(`Koppeling losmaken mislukt: ${los.error.message}`);
  if (persoonId === null) return;

  const { data, error } = await db()
    .from("gezin_personen")
    .update({ gebruiker_id: gebruikerId })
    .eq("id", persoonId)
    .eq("soort", "volwassene")
    .is("gebruiker_id", null)
    .select("id");
  if (error) throw new Error(`Koppelen mislukt: ${error.message}`);
  if ((data ?? []).length === 0) {
    throw new Error("Deze persoon is al aan iemand anders gekoppeld. Maak die koppeling eerst los.");
  }
}

export async function lijstTaken(): Promise<Taak[]> {
  const { data, error } = await db().from("gezin_taken").select(TAAKVELDEN).order("volgorde").order("naam");
  if (error) throw new Error(`Taken lezen mislukt: ${error.message}`);
  return (data ?? []) as Taak[];
}

export async function zoekTaak(id: string): Promise<Taak | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().from("gezin_taken").select(TAAKVELDEN).eq("id", id).maybeSingle();
  if (error) throw new Error(`Taak lezen mislukt: ${error.message}`);
  return (data as Taak | null) ?? null;
}

/** Alle rijen van de afspraak, ook de afgesloten: de geschiedenis hoort erbij. */
export async function lijstDragers(taakId?: string): Promise<Drager[]> {
  let vraag = db().from("gezin_dragers").select(DRAGERVELDEN).order("geldig_van");
  if (taakId) vraag = vraag.eq("taak_id", taakId);
  const { data, error } = await vraag;
  if (error) throw new Error(`De afspraak lezen mislukt: ${error.message}`);
  return (data ?? []) as Drager[];
}

export interface Taakgegevens {
  naam: string;
  domein: string;
  af_is: string | null;
  actief: boolean;
  hoe_vaak: HoeVaak | null;
}

function dubbel(error: { code?: string; message: string }, wat: string): Error {
  return new Error(error.code === "23505" ? "Er bestaat al een taak met deze naam." : `${wat} mislukt: ${error.message}`);
}

export async function voegTaakToe(gegevens: Taakgegevens & { volgorde: number }): Promise<string> {
  const { data, error } = await db().from("gezin_taken").insert(gegevens).select("id").single();
  if (error) throw dubbel(error, "Taak toevoegen");
  return String(data.id);
}

export async function wijzigTaak(id: string, gegevens: Taakgegevens): Promise<void> {
  const { error } = await db().from("gezin_taken").update(gegevens).eq("id", id);
  if (error) throw dubbel(error, "Taak wijzigen");
}

export type Wijzigingsuitkomst = "nieuw" | "opgevolgd" | "verbeterd" | "ongewijzigd";

/**
 * Wijzigt wie een fase draagt, vanaf een dag. De databank doet het in één
 * beweging (zie gezin_wijzig_drager): de oude rij afsluiten, de nieuwe maken.
 */
export async function wijzigDrager(
  taakId: string,
  fase: Fase,
  keuze: Keuze,
  vanaf: string,
  door: string,
): Promise<Wijzigingsuitkomst> {
  const { data, error } = await db().rpc("gezin_wijzig_drager", {
    p_taak: taakId,
    p_fase: fase,
    p_soort: keuze.soort,
    p_persoon: keuze.persoon_id,
    p_vanaf: vanaf,
    p_door: door,
  });
  if (error) {
    // De eigen weigering van de functie is al een zin voor de gebruiker.
    if (error.code === "P0001") throw new Error(`${error.message}. Kies die dag of een latere.`);
    throw new Error(`De afspraak wijzigen mislukt: ${error.message}`);
  }
  return data as Wijzigingsuitkomst;
}
