"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  telHoofdbeheerders,
  voegGebruikerToe,
  verwijderGebruiker,
  wijzigGebruiker,
  zoekGebruikerOpId,
} from "@/lib/gebruikers";
import { koppelGezinslid, lijstPersonen } from "@/lib/gezin/opslag";
import {
  isGeldigeRol,
  magGezinsledenAanduiden,
  magGebruikersBeheren,
  magGebruikerVerwijderen,
  magGebruikerWijzigen,
  magUitnodigen,
  normaliseerEmail,
  type Rol,
} from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

function terug(soort: "goed" | "fout", melding: string): never {
  revalidatePath("/gebruikers");
  redirect(`/gebruikers?soort=${soort}&melding=${encodeURIComponent(melding)}`);
}

/** Leest rol en vennootschap uit het formulier en controleert ze meteen. */
function leesRolKeuze(formulier: FormData): { rol: Rol; vennootschapId: string | null } {
  const ruweRol = String(formulier.get("rol") ?? "");
  if (!isGeldigeRol(ruweRol)) terug("fout", "Kies een geldige rol.");

  const ruweVennootschap = String(formulier.get("vennootschap") ?? "").trim();
  return {
    rol: ruweRol,
    // Een hoofdbeheerder hangt aan geen enkele vennootschap; een meegestuurde
    // keuze negeren we dan bewust in plaats van ze te weigeren.
    vennootschapId: ruweRol === "hoofdbeheerder" ? null : ruweVennootschap || null,
  };
}

export async function nodigGebruikerUit(formulier: FormData): Promise<void> {
  const actor = await vereistGebruiker();
  if (!magGebruikersBeheren(actor)) {
    terug("fout", "Je hebt geen rechten om mensen uit te nodigen.");
  }

  const email = normaliseerEmail(String(formulier.get("email") ?? ""));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    terug("fout", "Vul een geldig e-mailadres in.");
  }

  const { rol, vennootschapId } = leesRolKeuze(formulier);
  const beslissing = magUitnodigen(actor, { email, rol, vennootschap_id: vennootschapId });
  if (!beslissing.toegestaan) terug("fout", beslissing.reden!);

  try {
    await voegGebruikerToe({
      email,
      rol,
      vennootschap_id: vennootschapId,
      uitgenodigd_door: actor.email,
    });
  } catch (fout) {
    terug("fout", fout instanceof Error ? fout.message : "Toevoegen mislukt.");
  }

  terug(
    "goed",
    `${email} heeft nu toegang. Die persoon meldt zich aan met Google op ditzelfde adres; ` +
      `een uitnodigingsmail is niet nodig.`,
  );
}

export async function wijzigGebruikerActie(formulier: FormData): Promise<void> {
  const actor = await vereistGebruiker();

  const id = String(formulier.get("id") ?? "");
  const doelwit = id ? await zoekGebruikerOpId(id) : null;
  if (!doelwit) terug("fout", "Deze gebruiker bestaat niet meer.");

  const { rol, vennootschapId } = leesRolKeuze(formulier);
  const beslissing = magGebruikerWijzigen(
    actor,
    doelwit,
    { rol, vennootschap_id: vennootschapId },
    await telHoofdbeheerders(),
  );
  if (!beslissing.toegestaan) terug("fout", beslissing.reden!);

  try {
    await wijzigGebruiker(id, rol, vennootschapId);
  } catch (fout) {
    terug("fout", fout instanceof Error ? fout.message : "Wijzigen mislukt.");
  }

  terug("goed", `De rechten van ${doelwit.email} zijn aangepast.`);
}

export async function verwijderGebruikerActie(formulier: FormData): Promise<void> {
  const actor = await vereistGebruiker();

  const id = String(formulier.get("id") ?? "");
  const doelwit = id ? await zoekGebruikerOpId(id) : null;
  if (!doelwit) terug("fout", "Deze gebruiker bestaat niet meer.");

  const beslissing = magGebruikerVerwijderen(actor, doelwit, await telHoofdbeheerders());
  if (!beslissing.toegestaan) terug("fout", beslissing.reden!);

  try {
    await verwijderGebruiker(id);
  } catch (fout) {
    terug("fout", fout instanceof Error ? fout.message : "Verwijderen mislukt.");
  }

  terug("goed", `${doelwit.email} heeft geen toegang meer.`);
}

/** Duidt aan welke persoon van het gezin achter een aanmelding zit, of maakt dat los. */
export async function koppelGezinslidActie(formulier: FormData): Promise<void> {
  const actor = await vereistGebruiker();
  if (!magGezinsledenAanduiden(actor)) {
    terug("fout", "Enkel de hoofdbeheerder duidt aan wie een gezinslid is.");
  }

  const id = String(formulier.get("id") ?? "");
  const doelwit = id ? await zoekGebruikerOpId(id) : null;
  if (!doelwit) terug("fout", "Deze gebruiker bestaat niet meer.");

  const persoonId = String(formulier.get("persoon") ?? "").trim() || null;
  let naam: string | null = null;
  if (persoonId) {
    const personen = await lijstPersonen().catch(() => []);
    const persoon = personen.find((kandidaat) => kandidaat.id === persoonId && kandidaat.soort === "volwassene");
    if (!persoon) terug("fout", "Kies een volwassene van het gezin.");
    naam = persoon.naam;
  }
  try {
    await koppelGezinslid(doelwit.id, persoonId);
  } catch (fout) {
    terug("fout", fout instanceof Error ? fout.message : "Koppelen mislukt.");
  }

  // Het menu hangt ervan af: Gezin komt erbij of valt weg.
  revalidatePath("/", "layout");
  terug("goed", naam ? `${doelwit.email} is nu ${naam} in Gezin.` : `${doelwit.email} is geen gezinslid meer.`);
}
