import "server-only";

import { createHash } from "node:crypto";

import { db } from "@/lib/supabase";

import { vandaag } from "./afspraak";
import { heeftSleutel, vraagAi } from "./ai/dienst";
import { lijstInstellingen } from "./ai/opslag";
import { DOSSIER_SYSTEEM, MAX_DOSSIER, dossierinvoer, leesDossier, type Dossiersoort } from "./dossier";
import { lijstKaarten, zoekDing } from "./geheugen-opslag";
import { lijstPersonen, lijstTaken } from "./opslag";

/** Wat de hub over het onderwerp weet, voor deze persoon: de naam en de regels voor de AI. */
async function invoerVoor(kijker: string, soort: Dossiersoort, id: string): Promise<{ naam: string; tekst: string; aantal: number; afdruk: string } | null> {
  const [personen, taken] = await Promise.all([lijstPersonen(), lijstTaken()]);
  const taaknaam = new Map(taken.map((taak) => [taak.id, taak.naam]));
  let naam: string;
  let kaarten;
  if (soort === "ding") {
    const ding = await zoekDing(kijker, id);
    if (!ding) return null;
    naam = ding.soort ? `${ding.naam} (${ding.soort})` : ding.naam;
    kaarten = await lijstKaarten(kijker, { ding: ding.id, ookVoorbij: true });
  } else {
    const taak = taken.find((kandidaat) => kandidaat.id === id);
    if (!taak) return null;
    naam = `de taak “${taak.naam}”`;
    kaarten = (await lijstKaarten(kijker, { ookVoorbij: true })).filter((kaart) => kaart.taak_id === id);
  }
  const invoer = dossierinvoer(naam, kaarten, personen, (taak) => taaknaam.get(taak) ?? "", vandaag());
  return { naam, ...invoer, afdruk: createHash("sha256").update(invoer.tekst).digest("hex") };
}

export interface Dossier {
  alineas: string[];
  geschreven_op: string;
}

export interface Dossierstand {
  /** Het dossier, als het er is en nog klopt met de kaarten. */
  dossier: Dossier | null;
  /** Er was een dossier, maar de kaarten wijzigden: het is weggehaald. */
  verouderd: boolean;
  /** Hoeveel kaarten er nu over het onderwerp zijn. */
  kaarten: number;
  /** Of de AI-dienst een sleutel heeft. */
  kan: boolean;
}

/**
 * Het dossier van deze persoon over dit onderwerp. Wijzigden de kaarten sinds
 * het geschreven werd (of werd er één gewist), dan gaat het weg: wat vergeten
 * is, blijft niet in een samenvatting staan.
 */
export async function leesDossierstand(kijker: string, soort: Dossiersoort, id: string): Promise<Dossierstand> {
  const nadenken = (await lijstInstellingen()).find((instelling) => instelling.werk === "nadenken");
  const kan = nadenken ? await heeftSleutel(nadenken.dienst) : false;
  const invoer = await invoerVoor(kijker, soort, id);
  if (!invoer) return { dossier: null, verouderd: false, kaarten: 0, kan };
  const { data, error } = await db().from("gezin_dossiers").select("id, tekst, invoer, created_at").eq("soort", soort).eq("onderwerp_id", id).eq("voor_persoon_id", kijker).maybeSingle();
  if (error) throw new Error(`Het dossier lezen mislukt: ${error.message}`);
  if (!data) return { dossier: null, verouderd: false, kaarten: invoer.aantal, kan };
  if (data.invoer !== invoer.afdruk) {
    await db().from("gezin_dossiers").delete().eq("id", data.id);
    return { dossier: null, verouderd: true, kaarten: invoer.aantal, kan };
  }
  return { dossier: { alineas: leesDossier(data.tekst as string), geschreven_op: data.created_at as string }, verouderd: false, kaarten: invoer.aantal, kan };
}

/** Laat de AI het dossier schrijven uit de kaarten die deze persoon mag zien, en bewaart het voor die persoon. */
export async function schrijfDossier(kijker: string, soort: Dossiersoort, id: string): Promise<void> {
  const invoer = await invoerVoor(kijker, soort, id);
  if (!invoer) throw new Error("Dat onderwerp bestaat niet meer.");
  if (invoer.aantal === 0) throw new Error("De hub weet hier nog niets over: er valt geen dossier te schrijven.");
  const antwoord = await vraagAi("nadenken", { systeem: DOSSIER_SYSTEEM, berichten: [{ rol: "gebruiker", delen: [{ soort: "tekst", tekst: invoer.tekst }] }], maxTokens: 1500 });
  const tekst = antwoord.tekst.trim().slice(0, MAX_DOSSIER);
  if (leesDossier(tekst).length === 0) throw new Error("De AI-dienst gaf geen bruikbaar dossier terug. Probeer het opnieuw.");
  const { error } = await db()
    .from("gezin_dossiers")
    .upsert({ soort, onderwerp_id: id, voor_persoon_id: kijker, tekst, invoer: invoer.afdruk, created_at: new Date().toISOString() }, { onConflict: "soort,onderwerp_id,voor_persoon_id" });
  if (error) throw new Error(`Het dossier bewaren mislukt: ${error.message}`);
}

export async function wisDossier(kijker: string, soort: Dossiersoort, id: string): Promise<void> {
  const { error } = await db().from("gezin_dossiers").delete().eq("soort", soort).eq("onderwerp_id", id).eq("voor_persoon_id", kijker);
  if (error) throw new Error(`Het dossier wissen mislukt: ${error.message}`);
}
