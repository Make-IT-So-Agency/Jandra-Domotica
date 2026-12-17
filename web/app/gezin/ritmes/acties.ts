"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { vandaag } from "@/lib/gezin/afspraak";
import { BEGINRITME, RITMES, leesJa } from "@/lib/gezin/ritmes";
import { haalVoorstelTerug, houdRitme, stopRitme, zegJa, zegJaOpHerkend, zegNee, zegNeeOpHerkend } from "@/lib/gezin/ritmes-opslag";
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
  const herkend = sleutel.startsWith("herkend:");
  const soort = gelezen.herhaling;
  if (!herkend && soort === "halfjaarlijks") terug("fout", "Kies hoe vaak het terugkomt.");
  const fout = await probeer(() => (herkend ? zegJaOpHerkend(persoon.id, sleutel, gelezen.dag, soort) : zegJa(persoon.id, sleutel, gelezen.dag, soort as Exclude<typeof soort, "halfjaarlijks">)), "Bewaren mislukt.");
  if (fout) terug("fout", fout);
  terug("goed", `“${BEGINRITME.find((voorstel) => voorstel.sleutel === sleutel)?.titel ?? String(formulier.get("titel") ?? "Het ritme").slice(0, 200)}” staat bij jullie ritmes.`);
}

export async function neeActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const sleutels = formulier.getAll("sleutel").map(String);
  let aantal = 0;
  const fout = await probeer(async () => {
    const herkend = sleutels.filter((sleutel) => sleutel.startsWith("herkend:"));
    for (const sleutel of herkend) await zegNeeOpHerkend(persoon.id, sleutel);
    aantal = herkend.length + (await zegNee(persoon.id, sleutels.filter((sleutel) => !sleutel.startsWith("herkend:"))));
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

/** Een ritme dat twee keer niet nodig was: stoppen of houden. */
export async function nogNodigActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const kaart = String(formulier.get("kaart") ?? "");
  const stoppen = formulier.get("keuze") === "stop";
  const fout = await probeer(() => (stoppen ? stopRitme(persoon.id, kaart) : houdRitme(persoon.id, kaart)), "Bewaren mislukt.");
  if (fout) terug("fout", fout);
  terug("goed", stoppen ? "Gestopt. Het ritme blijft in het geheugen bij wat voorbij is." : "Het ritme blijft. De hub vraagt het niet opnieuw.");
}
