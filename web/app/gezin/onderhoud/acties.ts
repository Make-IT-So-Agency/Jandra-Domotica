"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ONDERHOUD, REGELS, isRegel, type Regelstand } from "@/lib/gezin/onderhoud";
import { beslis, draaiTerug, zetRegel } from "@/lib/gezin/onderhoud-opslag";
import { VANDAAG } from "@/lib/gezin/signalen";
import { vereistGezinslid } from "@/lib/toegang";

function terug(soort: "goed" | "fout", melding: string): never {
  revalidatePath(ONDERHOUD);
  revalidatePath(VANDAAG);
  redirect(`${ONDERHOUD}?soort=${soort}&melding=${encodeURIComponent(melding)}`);
}

/** Ja of nee op een voorstel van de hub. */
export async function beslisActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const antwoord = formulier.get("antwoord") === "ja" ? "ja" : "nee";
  let fout: string | null = null;
  let uitkomst: Awaited<ReturnType<typeof beslis>> | null = null;
  try {
    uitkomst = await beslis(persoon.id, String(formulier.get("id") ?? ""), antwoord);
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Bewaren mislukt.";
  }
  if (fout || !uitkomst) terug("fout", fout ?? "Bewaren mislukt.");
  if (uitkomst.vervallen) terug("fout", "De kaart is intussen gewijzigd: dat voorstel klopt niet meer en is weggehaald.");
  const extra = uitkomst.vraag === "vanzelf" ? " Dat was de derde keer ja op rij: bovenaan vraagt de hub of ze dit voortaan zelf mag doen." : uitkomst.vraag === "nooit" ? " Dat was de derde keer nee op rij: bovenaan vraagt de hub of ze hierover moet zwijgen." : "";
  terug("goed", `${antwoord === "ja" ? "Gedaan. Je kan het hieronder nog terugdraaien." : "Genoteerd: dit voorstel komt niet terug."}${extra}`);
}

export async function draaiTerugActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  let fout: string | null = null;
  let uitkomst: Awaited<ReturnType<typeof draaiTerug>> | null = null;
  try {
    uitkomst = await draaiTerug(persoon.id, String(formulier.get("id") ?? ""));
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Terugdraaien mislukt.";
  }
  if (fout || !uitkomst) terug("fout", fout ?? "Terugdraaien mislukt.");
  terug("goed", uitkomst.weerVragen ? "Teruggedraaid. Dat was de tweede keer: de hub vraagt dit voortaan weer eerst." : "Teruggedraaid. De hub houdt er rekening mee.");
}

/** Hoe de hub met een regel omgaat: vragen, zelf doen of zwijgen. Ook het antwoord op "zal ik dit voortaan zelf doen?". */
export async function zetRegelActie(formulier: FormData): Promise<void> {
  await vereistGezinslid();
  const regel = String(formulier.get("regel") ?? "");
  const stand = String(formulier.get("stand") ?? "") as Regelstand;
  if (!isRegel(regel) || !["vragen", "vanzelf", "nooit"].includes(stand)) terug("fout", "Die keuze bestaat niet.");
  if (stand === "vanzelf" && !REGELS[regel].magVanzelf) terug("fout", "Hier is de hub niet zeker genoeg van om het zelf te doen: ze blijft het vragen.");
  let fout: string | null = null;
  try {
    await zetRegel(regel, stand);
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Bewaren mislukt.";
  }
  if (fout) terug("fout", fout);
  terug("goed", stand === "vanzelf" ? "De hub doet dit voortaan zelf, vanaf de volgende nacht. Wat ze deed, staat hier en is terug te draaien." : stand === "nooit" ? "De hub vraagt dit niet meer." : "De hub blijft dit vragen.");
}
