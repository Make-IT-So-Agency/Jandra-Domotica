"use server";

import { revalidatePath } from "next/cache";

import { DELEN } from "@/lib/gezin/delen";
import { maakIngang, wisIngang } from "@/lib/gezin/ingangen-opslag";
import { vereistGezinslid } from "@/lib/toegang";

/**
 * Maakt een sleutel voor een Opdracht. Geeft ze terug aan de browser in
 * plaats van door te sturen: ze mag nooit in een adres of in de geschiedenis
 * van de browser belanden.
 */
export async function maakIngangActie(naam: string): Promise<{ ok: true; sleutel: string } | { ok: false; melding: string }> {
  const { persoon } = await vereistGezinslid();
  const schoon = String(naam ?? "").trim().slice(0, 60);
  if (!schoon) return { ok: false, melding: "Geef het toestel een naam, bijvoorbeeld “iPhone Sandra”." };
  try {
    const sleutel = await maakIngang(persoon.id, schoon);
    revalidatePath(DELEN);
    return { ok: true, sleutel };
  } catch (fout) {
    return { ok: false, melding: fout instanceof Error ? fout.message : "De sleutel maken mislukt." };
  }
}

export async function wisIngangActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  await wisIngang(persoon.id, String(formulier.get("id") ?? ""));
  revalidatePath(DELEN);
}
