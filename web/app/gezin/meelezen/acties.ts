"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { BRONNAMEN, MEELEZEN, isMeeleesbron } from "@/lib/gezin/meelezen";
import { leesMee, zetBron } from "@/lib/gezin/meelezen-opslag";
import { isHoofdbeheerder } from "@/lib/rollen";
import { vereistGezinslid } from "@/lib/toegang";

function terug(soort: "goed" | "fout", melding: string): never {
  revalidatePath(MEELEZEN);
  redirect(`${MEELEZEN}?soort=${soort}&melding=${encodeURIComponent(melding)}`);
}

const verslagTekst = (verslagen: Awaited<ReturnType<typeof leesMee>>) =>
  verslagen
    .map((verslag) => (verslag.fout ? `${BRONNAMEN[verslag.bron].naam}: mislukt (${verslag.fout})` : `${BRONNAMEN[verslag.bron].naam}: ${verslag.nieuw} nieuw, ${verslag.gewijzigd} gewijzigd, ${verslag.weg} afgesloten${verslag.rest > 0 ? `, nog ${verslag.rest} volgen` : ""}`))
    .join(". ");

/**
 * Zet een bron aan of uit. Door de hoofdbeheerder: het gaat over wat uit een
 * ander deel van de app voor het hele gezin zichtbaar wordt.
 */
export async function zetBronActie(formulier: FormData): Promise<void> {
  const { persoon, gebruiker } = await vereistGezinslid();
  if (!isHoofdbeheerder(gebruiker)) terug("fout", "Dat doet de hoofdbeheerder.");
  const bron = String(formulier.get("bron") ?? "");
  if (!isMeeleesbron(bron)) terug("fout", "Die bron bestaat niet.");
  const aan = formulier.get("aan") === "ja";
  const huis = Number(formulier.get("huis") ?? 0);
  let fout: string | null = null;
  let verslagen: Awaited<ReturnType<typeof leesMee>> = [];
  try {
    await zetBron(bron, { aan, huisId: Number.isSafeInteger(huis) && huis > 0 ? huis : null, door: persoon.id });
    verslagen = await leesMee(bron);
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Bewaren mislukt.";
  }
  if (fout) terug("fout", fout);
  if (verslagen.some((verslag) => verslag.fout)) terug("fout", verslagTekst(verslagen));
  terug("goed", aan ? `${BRONNAMEN[bron].naam} staat aan. ${verslagTekst(verslagen)}.` : `${BRONNAMEN[bron].naam} staat uit. Wat nog moest komen, is afgesloten; wat voorbij is, blijft in het geheugen.`);
}

/** Leest nu mee, zonder op de nacht te wachten. */
export async function leesNuActie(): Promise<void> {
  await vereistGezinslid();
  let fout: string | null = null;
  let verslagen: Awaited<ReturnType<typeof leesMee>> = [];
  try {
    verslagen = await leesMee();
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Meelezen mislukt.";
  }
  if (fout) terug("fout", fout);
  if (verslagen.length === 0) terug("goed", "Er staat geen bron aan.");
  terug(verslagen.some((verslag) => verslag.fout) ? "fout" : "goed", `${verslagTekst(verslagen)}.`);
}
