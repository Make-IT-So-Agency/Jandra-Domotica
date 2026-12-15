"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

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
import { magAiDienstBeheren } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

const PAD = "/ai-dienst";

function terug(soort: "goed" | "fout", melding: string): never {
  revalidatePath(PAD);
  redirect(`${PAD}?soort=${soort}&melding=${encodeURIComponent(melding)}`);
}

async function vereistBeheerder(): Promise<void> {
  const ik = await vereistGebruiker();
  if (!magAiDienstBeheren(ik)) throw new Error("Hier heb je geen toegang toe. Vraag het aan de hoofdbeheerder.");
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
