"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { isDag, vandaag } from "@/lib/gezin/afspraak";
import { isNummer } from "@/lib/gezin/geheugen";
import { zoekTaak } from "@/lib/gezin/opslag";
import { VANDAAG, isReactie } from "@/lib/gezin/signalen";
import { haalTerug, hefPauzeOp, reageer, zetPauze, zetSignalenKlaar } from "@/lib/gezin/signalen-opslag";
import { vereistGezinslid } from "@/lib/toegang";

function terug(soort?: "goed" | "fout", melding?: string): never {
  revalidatePath("/gezin", "layout");
  redirect(soort && melding ? `${VANDAAG}?soort=${soort}&melding=${encodeURIComponent(melding)}` : VANDAAG);
}

/** Voert iets uit en geeft de foutzin terug, of null als het lukte. Zo staat `terug` nooit in een try. */
async function probeer(werk: () => Promise<unknown>, anders: string): Promise<string | null> {
  try {
    await werk();
    return null;
  } catch (fout) {
    return fout instanceof Error ? fout.message : anders;
  }
}

export async function reageerActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const reactie = String(formulier.get("reactie") ?? "");
  if (!isReactie(reactie)) terug("fout", "Die keuze bestaat niet.");
  const fout = await probeer(() => reageer(persoon.id, String(formulier.get("signaal") ?? ""), reactie), "Reageren mislukt.");
  if (fout) terug("fout", fout);
  terug();
}

export async function haalTerugActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const fout = await probeer(() => haalTerug(persoon.id, String(formulier.get("signaal") ?? "")), "Terughalen mislukt.");
  if (fout) terug("fout", fout);
  terug();
}

export async function zetPauzeActie(formulier: FormData): Promise<void> {
  const { gebruiker } = await vereistGezinslid();
  const wat = String(formulier.get("wat") ?? "");
  const van = String(formulier.get("van") ?? "") || vandaag();
  const tot = String(formulier.get("tot") ?? "") || null;
  if (!isDag(van) || (tot && !isDag(tot))) terug("fout", "Kies een geldige dag.");
  if (tot && tot < van) terug("fout", "De pauze eindigt voor ze begint.");
  if (tot && tot < vandaag()) terug("fout", "Die pauze is al voorbij.");
  let taakId: string | null = null;
  if (wat !== "gezin") {
    const taak = isNummer(wat) ? await zoekTaak(wat) : null;
    if (!taak) terug("fout", "Kies het hele gezin of een taak.");
    taakId = taak.id;
  }
  const fout = await probeer(() => zetPauze({ taakId, van, tot, door: gebruiker.email }), "De pauze bewaren mislukt.");
  if (fout) terug("fout", fout);
  terug("goed", "De pauze staat aan. Zolang komt er niets nieuws bij, en wat er stond zwijgt.");
}

export async function hefPauzeOpActie(formulier: FormData): Promise<void> {
  await vereistGezinslid();
  const fout = await probeer(() => hefPauzeOp(String(formulier.get("pauze") ?? "")), "De pauze opheffen mislukt.");
  if (fout) terug("fout", fout);
  // Wat tijdens de pauze niet klaargezet werd, komt er nu bij.
  await zetSignalenKlaar();
  terug("goed", "De pauze is opgeheven.");
}
