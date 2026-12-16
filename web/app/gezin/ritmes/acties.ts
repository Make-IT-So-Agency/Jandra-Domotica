"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { vandaag } from "@/lib/gezin/afspraak";
import { BEGINRITME, RITMES, leesJa } from "@/lib/gezin/ritmes";
import { haalVoorstelTerug, zegJa, zegNee } from "@/lib/gezin/ritmes-opslag";
import { vereistGezinslid } from "@/lib/toegang";

function terug(soort: "goed" | "fout", melding: string): never {
  revalidatePath(RITMES);
  redirect(`${RITMES}?soort=${soort}&melding=${encodeURIComponent(melding)}`);
}

/** Voert uit en geeft de fout terug als zin; `terug` staat nooit in een try. */
async function probeer(werk: () => Promise<unknown>, anders: string): Promise<string | null> {
  try {
    await werk();
    return null;
  } catch (fout) {
    return fout instanceof Error ? fout.message : anders;
  }
}

export async function jaActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const sleutel = String(formulier.get("sleutel") ?? "");
  const gelezen = leesJa(String(formulier.get("dag") ?? ""), String(formulier.get("herhaling") ?? ""), vandaag());
  if (typeof gelezen === "string") terug("fout", gelezen);
  const fout = await probeer(() => zegJa(persoon.id, sleutel, gelezen.dag, gelezen.herhaling), "Bewaren mislukt.");
  if (fout) terug("fout", fout);
  terug("goed", `“${BEGINRITME.find((voorstel) => voorstel.sleutel === sleutel)?.titel ?? "Het ritme"}” staat bij jullie ritmes.`);
}

export async function neeActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const sleutels = formulier.getAll("sleutel").map(String);
  let aantal = 0;
  const fout = await probeer(async () => {
    aantal = await zegNee(persoon.id, sleutels);
  }, "Bewaren mislukt.");
  if (fout) terug("fout", fout);
  terug("goed", aantal === 1 ? "Dat voorstel komt niet terug." : `${aantal} voorstellen komen niet terug.`);
}

export async function terughalenActie(formulier: FormData): Promise<void> {
  await vereistGezinslid();
  const fout = await probeer(() => haalVoorstelTerug(String(formulier.get("sleutel") ?? "")), "Terughalen mislukt.");
  if (fout) terug("fout", fout);
  terug("goed", "Het voorstel staat weer open.");
}
