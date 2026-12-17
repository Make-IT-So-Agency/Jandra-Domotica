"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { GEZIN } from "@/lib/gezin/afspraak";
import { AiFout } from "@/lib/gezin/ai/soorten";
import { isDossiersoort, type Dossiersoort } from "@/lib/gezin/dossier";
import { schrijfDossier, wisDossier } from "@/lib/gezin/dossier-opslag";
import { GEHEUGEN } from "@/lib/gezin/geheugen";
import { vereistGezinslid } from "@/lib/toegang";

const isNummer = (waarde: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(waarde);
const pagina = (soort: Dossiersoort, id: string) => (soort === "ding" ? `${GEHEUGEN}/ding/${id}` : `${GEZIN}/afspraak/${id}`);

function terug(pad: string, soort: "goed" | "fout", melding: string): never {
  revalidatePath(pad);
  redirect(`${pad}?soort=${soort}&melding=${encodeURIComponent(melding)}#dossier`);
}

function lees(formulier: FormData): { soort: Dossiersoort; id: string } | null {
  const soort = String(formulier.get("soort") ?? "");
  const id = String(formulier.get("id") ?? "");
  return isDossiersoort(soort) && isNummer(id) ? { soort, id } : null;
}

/** Laat de hub het dossier schrijven over één ding of één taak, voor wie het vraagt. */
export async function schrijfDossierActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const wat = lees(formulier);
  if (!wat) redirect(GEHEUGEN);
  let fout: string | null = null;
  try {
    await schrijfDossier(persoon.id, wat.soort, wat.id);
  } catch (gevangen) {
    fout = gevangen instanceof AiFout || gevangen instanceof Error ? gevangen.message : "Het dossier schrijven mislukt.";
  }
  if (fout) terug(pagina(wat.soort, wat.id), "fout", fout);
  terug(pagina(wat.soort, wat.id), "goed", "Het dossier is geschreven.");
}

export async function wisDossierActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const wat = lees(formulier);
  if (!wat) redirect(GEHEUGEN);
  let fout: string | null = null;
  try {
    await wisDossier(persoon.id, wat.soort, wat.id);
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Het dossier wissen mislukt.";
  }
  if (fout) terug(pagina(wat.soort, wat.id), "fout", fout);
  terug(pagina(wat.soort, wat.id), "goed", "Het dossier is gewist.");
}
