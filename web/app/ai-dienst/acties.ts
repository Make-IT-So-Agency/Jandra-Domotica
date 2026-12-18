"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { leesAssistentnaam, naamfout } from "@/lib/gezin/assistent";
import { bewaarAssistentnaam } from "@/lib/gezin/assistent-opslag";
import { lijstPersonen } from "@/lib/gezin/opslag";
import { vraagAi } from "@/lib/gezin/ai/dienst";
import { bewaarInstellingen } from "@/lib/gezin/ai/opslag";
import {
  AiFout,
  WERKNAMEN,
  WERKSOORTEN,
  dollar,
  duurTekst,
  isInspanning,
  isWerk,
  leesModelkeuze,
  zoekModel,
  type Instelling,
} from "@/lib/gezin/ai/soorten";
import { bewaarGeheim, wisGeheim } from "@/lib/gezin/kluis";
import { KLUIS_CLAUDE, leesSleutelinvoer, staart } from "@/lib/gezin/kluisregels";
import { magAiDienstBeheren } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

const PAD = "/ai-dienst";

function terug(soort: "goed" | "fout", melding: string): never {
  revalidatePath(PAD);
  redirect(`${PAD}?soort=${soort}&melding=${encodeURIComponent(melding)}`);
}

async function vereistBeheerder(): Promise<string> {
  const ik = await vereistGebruiker();
  if (!magAiDienstBeheren(ik)) throw new Error("Hier heb je geen toegang toe. Vraag het aan de hoofdbeheerder.");
  return ik.email;
}

/**
 * Bewaart de sleutel van de AI-dienst in de kluis: versleuteld in de databank.
 * De sleutel komt daarna nooit meer op een scherm, in een adres of in een log;
 * enkel de laatste vier tekens blijven zichtbaar.
 */
export async function bewaarAiSleutelActie(formulier: FormData): Promise<void> {
  const door = await vereistBeheerder();
  const gelezen = leesSleutelinvoer(String(formulier.get("sleutel") ?? ""));
  if ("fout" in gelezen) terug("fout", gelezen.fout);
  let fout: string | null = null;
  try {
    await bewaarGeheim(KLUIS_CLAUDE, gelezen.sleutel, { zichtbaar: staart(gelezen.sleutel), door });
  } catch (reden) {
    fout = reden instanceof Error ? reden.message : "De sleutel bewaren mislukt.";
  }
  if (fout) terug("fout", fout);
  terug("goed", "De sleutel is bewaard. Druk op Test om te zien of hij werkt.");
}

export async function wisAiSleutelActie(): Promise<void> {
  await vereistBeheerder();
  let fout: string | null = null;
  try {
    await wisGeheim(KLUIS_CLAUDE);
  } catch (reden) {
    fout = reden instanceof Error ? reden.message : "De sleutel wissen mislukt.";
  }
  if (fout) terug("fout", fout);
  terug("goed", "De sleutel is uit de app gewist.");
}

export async function bewaarAiInstellingenActie(formulier: FormData): Promise<void> {
  await vereistBeheerder();

  const instellingen: Instelling[] = [];
  for (const werk of WERKSOORTEN) {
    const keuze = leesModelkeuze(String(formulier.get(`model-${werk}`) ?? ""));
    const inspanning = String(formulier.get(`inspanning-${werk}`) ?? "");
    if (!keuze || !isInspanning(inspanning)) terug("fout", `Kies een model en een inspanning voor ${WERKNAMEN[werk].toLowerCase()}.`);
    instellingen.push({ werk, ...keuze, inspanning });
  }

  let fout: string | null = null;
  try {
    await bewaarInstellingen(instellingen);
  } catch (reden) {
    fout = reden instanceof Error ? reden.message : "Bewaren mislukt.";
  }
  if (fout) terug("fout", fout);
  terug("goed", "De keuzes zijn bewaard. Ze gelden vanaf de volgende oproep.");
}

/** Stelt één korte vraag met de bewaarde keuze, en toont wat terugkwam, hoe lang het duurde en wat het kostte. */
export async function testAiActie(werk: string): Promise<void> {
  await vereistBeheerder();

  if (!isWerk(werk)) terug("fout", "Kies wat je wil testen.");

  let melding: string;
  let gelukt = false;
  try {
    const resultaat = await vraagAi(werk, {
      systeem: "Je bent de gezinshub van een Vlaams gezin. Dit is een test van de verbinding.",
      berichten: [{ rol: "gebruiker", delen: [{ soort: "tekst", tekst: "Zeg in één korte Nederlandse zin dat je er bent." }] }],
      maxTokens: 2_000,
    });
    const naam = zoekModel("claude", resultaat.model)?.naam ?? resultaat.model;
    melding = `${WERKNAMEN[werk]} werkt. ${naam} antwoordde: “${resultaat.tekst.slice(0, 200)}” · ${duurTekst(resultaat.duurMs)} · ${dollar(resultaat.kost)}`;
    gelukt = true;
  } catch (fout) {
    melding = fout instanceof AiFout ? `${WERKNAMEN[werk]} werkt niet. ${fout.message}` : "De test mislukte door een onverwachte fout.";
  }
  terug(gelukt ? "goed" : "fout", melding);
}

/**
 * De naam van de assistent van het gezin. Leeg laten zet hem terug op "de
 * hub". De naam is ook hoe je hem aanspreekt in het gesprek.
 */
export async function bewaarAssistentnaamActie(formulier: FormData): Promise<void> {
  await vereistBeheerder();
  const ruw = String(formulier.get("naam") ?? "").trim();
  let fout: string | null = null;
  let naam: string | null = null;
  try {
    if (ruw) {
      fout = naamfout(ruw, await lijstPersonen());
      naam = leesAssistentnaam(ruw);
    }
    if (!fout) await bewaarAssistentnaam(naam);
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "De naam bewaren mislukt.";
  }
  if (fout) terug("fout", fout);
  revalidatePath("/gezin", "layout");
  terug("goed", naam ? `De assistent heet nu ${naam}. Spreek hem zo aan in het gesprek: “${naam}, …”.` : "De assistent heet weer de hub.");
}
