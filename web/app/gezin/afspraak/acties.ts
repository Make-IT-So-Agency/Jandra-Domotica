"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  FASEN,
  FASENAMEN,
  GEZIN,
  dagTekst,
  isDag,
  isHoeVaak,
  leesKeuze,
  vandaag,
  volgordeVoorNieuw,
  type Fase,
  type Keuze,
} from "@/lib/gezin/afspraak";
import {
  lijstPersonen,
  lijstTaken,
  voegTaakToe,
  wijzigDrager,
  wijzigTaak,
  zoekTaak,
  type Taakgegevens,
} from "@/lib/gezin/opslag";
import { meldAfspraak } from "@/lib/gezin/signalen-opslag";
import { vereistGezinslid } from "@/lib/toegang";

const AFSPRAAK = `${GEZIN}/afspraak`;

function terug(pad: string, soort: "goed" | "fout", melding: string): never {
  revalidatePath(AFSPRAAK, "layout");
  redirect(`${pad}?soort=${soort}&melding=${encodeURIComponent(melding)}`);
}

function boodschap(fout: unknown, anders: string): string {
  return fout instanceof Error ? fout.message : anders;
}

/** Naam, domein en "af is" uit het formulier, of een zin over wat eraan scheelt. */
function leesTaak(formulier: FormData): Taakgegevens | string {
  const naam = String(formulier.get("naam") ?? "").trim();
  const domein = String(formulier.get("domein") ?? "").trim();
  const afIs = String(formulier.get("af_is") ?? "").trim();
  if (!naam) return "Geef de taak een naam.";
  if (naam.length > 80) return "De naam is te lang: hoogstens 80 tekens.";
  if (!domein) return "Kies een domein, of typ een nieuw.";
  if (domein.length > 60) return "Het domein is te lang: hoogstens 60 tekens.";
  if (afIs.length > 500) return "De tekst bij “af is” is te lang: hoogstens 500 tekens.";
  const hoeVaak = String(formulier.get("hoe_vaak") ?? "");
  if (hoeVaak && !isHoeVaak(hoeVaak)) return "Kies hoe vaak het werk terugkomt uit de lijst.";
  return { naam, domein, af_is: afIs || null, actief: formulier.get("actief") !== "nee", hoe_vaak: isHoeVaak(hoeVaak) ? hoeVaak : null };
}

export async function voegTaakToeActie(formulier: FormData): Promise<void> {
  await vereistGezinslid();

  const gegevens = leesTaak(formulier);
  if (typeof gegevens === "string") terug(AFSPRAAK, "fout", gegevens);

  let id: string;
  try {
    const taken = await lijstTaken();
    id = await voegTaakToe({ ...gegevens, actief: true, volgorde: volgordeVoorNieuw(taken, gegevens.domein) });
  } catch (fout) {
    terug(AFSPRAAK, "fout", boodschap(fout, "Taak toevoegen mislukt."));
  }
  terug(`${AFSPRAAK}/${id}`, "goed", `“${gegevens.naam}” is toegevoegd. Kies nu wie welke fase draagt.`);
}

export async function bewaarTaakActie(formulier: FormData): Promise<void> {
  await vereistGezinslid();

  const taak = await zoekTaak(String(formulier.get("id") ?? ""));
  if (!taak) terug(AFSPRAAK, "fout", "Deze taak bestaat niet meer.");
  const pad = `${AFSPRAAK}/${taak.id}`;

  const gegevens = leesTaak(formulier);
  if (typeof gegevens === "string") terug(pad, "fout", gegevens);

  try {
    await wijzigTaak(taak.id, gegevens);
  } catch (fout) {
    terug(pad, "fout", boodschap(fout, "Taak wijzigen mislukt."));
  }
  terug(pad, "goed", "De taak is bewaard.");
}

/**
 * Bewaart wie welke fase draagt, vanaf de gekozen dag. Enkel de fasen die je
 * anders zette dan wat het formulier toonde, worden gewijzigd.
 */
export async function bewaarDragersActie(formulier: FormData): Promise<void> {
  const { gebruiker, persoon } = await vereistGezinslid();

  const taak = await zoekTaak(String(formulier.get("id") ?? ""));
  if (!taak) terug(AFSPRAAK, "fout", "Deze taak bestaat niet meer.");
  const pad = `${AFSPRAAK}/${taak.id}`;

  const vanaf = String(formulier.get("vanaf") ?? "").trim() || vandaag();
  if (!isDag(vanaf)) terug(pad, "fout", "Kies een geldige dag bij “vanaf”.");

  const personen = await lijstPersonen();

  // Enkel wat je zelf anders zette dan wat er stond, is een wijziging.
  const wijzigingen: { fase: Fase; keuze: Keuze }[] = [];
  for (const fase of FASEN) {
    const gekozen = String(formulier.get(`fase-${fase}`) ?? "");
    if (gekozen === String(formulier.get(`was-${fase}`) ?? "")) continue;
    const keuze = leesKeuze(gekozen, personen);
    if (!keuze) terug(pad, "fout", `Kies wie ${FASENAMEN[fase].toLowerCase()} draagt.`);
    wijzigingen.push({ fase, keuze });
  }

  const gewijzigd: string[] = [];
  try {
    for (const { fase, keuze } of wijzigingen) {
      const uitkomst = await wijzigDrager(taak.id, fase, keuze, vanaf, gebruiker.email);
      if (uitkomst !== "ongewijzigd") gewijzigd.push(FASENAMEN[fase].toLowerCase());
    }
  } catch (fout) {
    if (gewijzigd.length > 0) await meldAfspraak(persoon.id, `${persoon.naam} wijzigde de afspraak voor ${taak.naam}: ${gewijzigd.join(", ")}, vanaf ${dagTekst(vanaf)}.`);
    const al = gewijzigd.length > 0 ? ` Wel al gewijzigd: ${gewijzigd.join(", ")}.` : "";
    terug(pad, "fout", `${boodschap(fout, "De afspraak wijzigen mislukt.")}${al}`);
  }

  if (gewijzigd.length === 0) terug(pad, "goed", "Er was niets te wijzigen.");
  await meldAfspraak(persoon.id, `${persoon.naam} wijzigde de afspraak voor ${taak.naam}: ${gewijzigd.join(", ")}, vanaf ${dagTekst(vanaf)}.`);
  terug(pad, "goed", `Gewijzigd vanaf ${dagTekst(vanaf)}: ${gewijzigd.join(", ")}.`);
}
