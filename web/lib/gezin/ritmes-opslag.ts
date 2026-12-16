import "server-only";

import { createHash } from "node:crypto";

import { db } from "@/lib/supabase";

import { vandaag } from "./afspraak";
import type { Kaart } from "./geheugen";
import { lijstKaarten, priveKaarten, voegKaartToe, zoekKaart } from "./geheugen-opslag";
import { lijstTaken } from "./opslag";
import { BEGINRITME, herkenRitmes, hoeVaak, leerUitReacties, taakVoor, type Herkend, type Ritmereactie, type Ritmevoorstel } from "./ritmes";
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
  const geldig = sleutels.filter((sleutel) => zoek(sleutel) || /^herkend:[0-9a-f]{24}$/.test(sleutel));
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

/* ------------------------------------------------------------------ */
/* Herkennen en leren                                                  */
/* ------------------------------------------------------------------ */

/** Een vaste sleutel voor een herkend ritme: dezelfde titel en hetzelfde ritme geven dezelfde sleutel. */
export const sleutelVoorHerkend = (kern: string, herhaling: string) => `herkend:${createHash("sha256").update(`${kern}|${herhaling}`).digest("hex").slice(0, 24)}`;

/**
 * De ritmes die de hub herkent in wat het gezin ingaf. Enkel uit kaarten die
 * het hele gezin ziet: een voorstel mag niets verraden van wat "enkel voor
 * mij" is. Vaste code, geen AI.
 */
export async function lijstHerkend(kijker: string, beslist: Set<string>): Promise<Herkend[]> {
  const alle = await lijstKaarten(kijker, { ookVoorbij: true });
  const prive = await priveKaarten(alle);
  return herkenRitmes(alle.filter((kaart) => !prive.has(kaart.id)), beslist, vandaag(), sleutelVoorHerkend);
}

/** Ja op een herkend ritme: het wordt een ritme-kaart, met de dagen waarop de hub het zag als bewijs. */
export async function zegJaOpHerkend(persoonId: string, sleutel: string, dag: string, herhaling: Ritmevoorstel["herhaling"]): Promise<string> {
  const beslist = await lijstBeslist();
  const herkend = (await lijstHerkend(persoonId, new Set(beslist.keys()))).find((rij) => rij.sleutel === sleutel);
  if (!herkend) throw new Error("Dat voorstel bestaat niet meer.");
  const genoteerd = await db().from("gezin_ritmevoorstellen").insert({ sleutel, keuze: "ja", door_persoon_id: persoonId });
  if (genoteerd.error) throw new Error(genoteerd.error.code === "23505" ? "Daar is al over beslist." : `De keuze bewaren mislukt: ${genoteerd.error.message}`);
  try {
    const kaart = await voegKaartToe(persoonId, {
      zin: `Ja op een ritme dat de hub herkende: ${herkend.titel}, ${hoeVaak(herhaling)}. Gezien op ${herkend.gezien.join(", ")}.`,
      prive: false,
      dingen: [],
      gegevens: { soort: "ritme", titel: herkend.titel, tekst: "", taak_id: herkend.taak_id, draagt_soort: null, draagt_persoon_id: null, wanneer: dag, tijdstip: null, herhaling, vervalt_op: null },
    });
    await db().from("gezin_ritmevoorstellen").update({ kaart_id: kaart.id }).eq("sleutel", sleutel);
    await zetSignalenKlaar().catch((fout) => console.error("Gezin: signalen klaarzetten na een ritme mislukt:", fout instanceof Error ? fout.message : fout));
    return kaart.id;
  } catch (fout) {
    await db().from("gezin_ritmevoorstellen").delete().eq("sleutel", sleutel).eq("keuze", "ja").is("kaart_id", null);
    throw fout;
  }
}

/** Wat de hub leerde uit Gedaan en Niet nodig op de ritmes: hoe vaak gedaan, en of het nog nodig lijkt. */
export async function geleerdOver(kaarten: Kaart[]): Promise<Map<string, { gedaan: number; nogNodig: boolean }>> {
  const ids = kaarten.map((kaart) => kaart.id);
  if (ids.length === 0) return new Map();
  const { data, error } = await db().from("gezin_signalen").select("kaart_id, dag, reactie").in("kaart_id", ids).eq("soort", "ritme").in("reactie", ["gedaan", "niet_nodig"]).order("dag").limit(2000);
  if (error) throw new Error(`De reacties op de ritmes lezen mislukt: ${error.message}`);
  return leerUitReacties((data ?? []) as Ritmereactie[]);
}

const sleutelHouden = (kaartId: string) => `houden:${kaartId}`;

/** De ritmes waarvan iemand zei ze te houden, ook al waren ze twee keer niet nodig. */
export function gehouden(beslist: Map<string, "ja" | "nee">): Set<string> {
  return new Set([...beslist.keys()].filter((sleutel) => sleutel.startsWith("houden:")).map((sleutel) => sleutel.slice(7)));
}

/** Houdt een ritme dat twee keer niet nodig was: de hub vraagt het niet opnieuw. */
export async function houdRitme(persoonId: string, kaartId: string): Promise<void> {
  if (!(await zoekKaart(persoonId, kaartId))) throw new Error("Dat ritme bestaat niet meer.");
  const { error } = await db().from("gezin_ritmevoorstellen").upsert({ sleutel: sleutelHouden(kaartId), keuze: "ja", door_persoon_id: persoonId }, { onConflict: "sleutel", ignoreDuplicates: true });
  if (error) throw new Error(`De keuze bewaren mislukt: ${error.message}`);
}

/**
 * Stopt een ritme: de kaart geldt tot en met gisteren en blijft in het
 * geheugen bij wat voorbij is. Wat al op Vandaag stond, verdwijnt vanzelf.
 */
export async function stopRitme(persoonId: string, kaartId: string): Promise<void> {
  const kaart = await zoekKaart(persoonId, kaartId);
  if (!kaart || !kaart.herhaling || kaart.opgevolgd_door) throw new Error("Dat ritme bestaat niet meer.");
  const dag = vandaag();
  const gisteren = new Date(Date.parse(`${dag}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const { error } = await db().from("gezin_kaarten").update({ geldig_tot: gisteren }).eq("id", kaartId).is("opgevolgd_door", null);
  if (error) throw new Error(`Het ritme stoppen mislukt: ${error.message}`);
}
