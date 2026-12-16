import "server-only";

import { db } from "@/lib/supabase";

import { voegKaartToe } from "./geheugen-opslag";
import { lijstTaken } from "./opslag";
import { BEGINRITME, hoeVaak, taakVoor, type Ritmevoorstel } from "./ritmes";
import { zetSignalenKlaar } from "./signalen-opslag";

/** Wat het gezin over de voorstellen besliste: per sleutel ja of nee. */
export async function lijstBeslist(): Promise<Map<string, "ja" | "nee">> {
  const { data, error } = await db().from("gezin_ritmevoorstellen").select("sleutel, keuze");
  if (error) throw new Error(`De keuzes over de ritmes lezen mislukt: ${error.message}`);
  return new Map((data ?? []).map((rij) => [rij.sleutel as string, rij.keuze as "ja" | "nee"]));
}

const zoek = (sleutel: string): Ritmevoorstel | null => BEGINRITME.find((voorstel) => voorstel.sleutel === sleutel) ?? null;

/**
 * Ja op een voorstel: het wordt een ritme in het geheugen, gezegd door wie ja
 * zei, bij de taak waar het bij hoort. De keuze wordt eerst genoteerd, zodat
 * twee keer klikken geen twee kaarten geeft.
 */
export async function zegJa(persoonId: string, sleutel: string, dag: string, herhaling: Ritmevoorstel["herhaling"]): Promise<string> {
  const voorstel = zoek(sleutel);
  if (!voorstel) throw new Error("Dat voorstel bestaat niet meer.");
  const genoteerd = await db().from("gezin_ritmevoorstellen").insert({ sleutel, keuze: "ja", door_persoon_id: persoonId });
  if (genoteerd.error) throw new Error(genoteerd.error.code === "23505" ? "Daar is al over beslist." : `De keuze bewaren mislukt: ${genoteerd.error.message}`);
  try {
    const taak = taakVoor(voorstel, await lijstTaken());
    const kaart = await voegKaartToe(persoonId, {
      zin: `Ja op een voorstel van de hub: ${voorstel.titel}, ${hoeVaak(herhaling)}.`,
      prive: false,
      dingen: [],
      gegevens: { soort: "ritme", titel: voorstel.titel, tekst: "", taak_id: taak?.id ?? null, draagt_soort: null, draagt_persoon_id: null, wanneer: dag, tijdstip: null, herhaling, vervalt_op: null },
    });
    await db().from("gezin_ritmevoorstellen").update({ kaart_id: kaart.id }).eq("sleutel", sleutel);
    // Valt de eerste keer morgen, dan moet dat niet op de nachtelijke ronde wachten.
    await zetSignalenKlaar().catch((fout) => console.error("Gezin: signalen klaarzetten na een ritme mislukt:", fout instanceof Error ? fout.message : fout));
    return kaart.id;
  } catch (fout) {
    await db().from("gezin_ritmevoorstellen").delete().eq("sleutel", sleutel).eq("keuze", "ja").is("kaart_id", null);
    throw fout;
  }
}

/** Nee op één of meer voorstellen: ze komen niet terug, tot iemand ze terughaalt. */
export async function zegNee(persoonId: string, sleutels: string[]): Promise<number> {
  const geldig = sleutels.filter((sleutel) => zoek(sleutel));
  if (geldig.length === 0) return 0;
  const { data, error } = await db()
    .from("gezin_ritmevoorstellen")
    .upsert(geldig.map((sleutel) => ({ sleutel, keuze: "nee", door_persoon_id: persoonId })), { onConflict: "sleutel", ignoreDuplicates: true })
    .select("sleutel");
  if (error) throw new Error(`De keuze bewaren mislukt: ${error.message}`);
  return (data ?? []).length;
}

/** Haalt een geweigerd voorstel terug: het staat weer open. */
export async function haalVoorstelTerug(sleutel: string): Promise<void> {
  const { error } = await db().from("gezin_ritmevoorstellen").delete().eq("sleutel", sleutel).eq("keuze", "nee");
  if (error) throw new Error(`Terughalen mislukt: ${error.message}`);
}
