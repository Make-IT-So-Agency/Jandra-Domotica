"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { isDag, vandaag } from "@/lib/gezin/afspraak";
import { isNummer } from "@/lib/gezin/geheugen";
import { zoekTaak } from "@/lib/gezin/opslag";
import { VANDAAG, isReactie } from "@/lib/gezin/signalen";
import { STROOM } from "@/lib/gezin/stroom";
import { haalTerug, hefPauzeOp, reageer, vinkAfVoor, zetPauze, zetSignalenKlaar, zetWeerOpen } from "@/lib/gezin/signalen-opslag";
import { MAX_VRAAG } from "@/lib/gezin/gezinschat";
import { bergVraagOp, stelVraag, stelVraagUit } from "@/lib/gezin/gezinschat-opslag";
import { antwoordOpVraag, meldMeteen, meldVraag } from "@/lib/gezin/meteen-opslag";
import { lijstPersonen } from "@/lib/gezin/opslag";
import { vereistGezinslid } from "@/lib/toegang";

type Terug = (soort?: "goed" | "fout", melding?: string) => never;

function terugNaar(doel: string, soort?: "goed" | "fout", melding?: string): never {
  revalidatePath("/gezin", "layout");
  redirect(soort && melding ? `${doel}?soort=${soort}&melding=${encodeURIComponent(melding)}` : doel);
}

const terug: Terug = (soort, melding) => terugNaar(VANDAAG, soort, melding);

/** Wie vanuit de stroom antwoordt, komt daar ook terug; anders op Vandaag. */
function terugVoor(formulier: FormData): Terug {
  const doel = formulier.get("naar") === "stroom" ? STROOM : VANDAAG;
  return (soort, melding) => terugNaar(doel, soort, melding);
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
  const terug: Terug = terugVoor(formulier);
  const { persoon } = await vereistGezinslid();
  const reactie = String(formulier.get("reactie") ?? "");
  if (!isReactie(reactie)) terug("fout", "Die keuze bestaat niet.");
  // Meestal één signaal; vanuit "Open voor jou" kunnen het de signalen van dezelfde kaart samen zijn.
  const signalen = [...new Set(formulier.getAll("signaal").map(String))].slice(0, 6);
  if (signalen.length === 0) terug("fout", "Dat signaal bestaat niet meer.");
  const fout = await probeer(async () => {
    for (const signaal of signalen) await reageer(persoon.id, signaal, reactie);
  }, "Reageren mislukt.");
  if (fout) terug("fout", fout);
  terug();
}

/**
 * Afvinken zonder dat het op je eigen lijst staat: voor de ander, of vóór het
 * op iemands lijst komt. Wie het aanging, krijgt een seintje.
 */
export async function vinkAfVoorActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  let uit: { titel: string; anderen: string[] } | null = null;
  const fout = await probeer(async () => {
    uit = await vinkAfVoor(persoon, String(formulier.get("kaart") ?? ""), String(formulier.get("dag") ?? ""));
  }, "Afvinken mislukt.");
  if (fout || !uit) terug("fout", fout ?? "Afvinken mislukt.");
  const { titel, anderen } = uit as { titel: string; anderen: string[] };
  if (anderen.length > 0) {
    after(async () => {
      for (const ander of anderen) await meldMeteen(ander, "antwoord", { titel: `${persoon.naam} vinkte dit af`, tekst: titel }, { pad: VANDAAG });
    });
  }
  terug();
}

/** Toch niet gedaan: wat afgevinkt was, staat weer open. */
export async function zetWeerOpenActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const fout = await probeer(() => zetWeerOpen(persoon, String(formulier.get("kaart") ?? ""), String(formulier.get("dag") ?? "")), "Terug openzetten mislukt.");
  if (fout) terug("fout", fout);
  terug("goed", "Dit staat weer open.");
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

/** Een vraag aan de andere volwassene: ze komt bij die persoon op Vandaag. */
export async function stelVraagActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const tekst = String(formulier.get("vraag") ?? "").trim().replace(/\s+/g, " ");
  const aan = String(formulier.get("aan") ?? "");
  if (tekst.length < 3) terug("fout", "Typ wat je wil vragen.");
  if (tekst.length > MAX_VRAAG) terug("fout", `Dat is te lang: hoogstens ${MAX_VRAAG} tekens.`);
  const ander = (await lijstPersonen()).find((kandidaat) => kandidaat.id === aan && kandidaat.soort === "volwassene" && kandidaat.id !== persoon.id);
  if (!ander) terug("fout", "Kies aan wie je het vraagt.");
  const fout = await probeer(async () => {
    const vraagId = await stelVraag(persoon.id, ander.id, tekst);
    after(() => meldVraag(persoon, ander.id, vraagId, tekst));
  }, "De vraag bewaren mislukt.");
  if (fout) terug("fout", fout);
  terug("goed", `Gevraagd aan ${ander.naam}. Het antwoord komt hier.`);
}

export async function antwoordVraagActie(formulier: FormData): Promise<void> {
  const terug: Terug = terugVoor(formulier);
  const { persoon } = await vereistGezinslid();
  const id = String(formulier.get("vraag") ?? "");
  const keuze = String(formulier.get("keuze") ?? "");
  if (keuze !== "ja" && keuze !== "nee" && keuze !== "later") terug("fout", "Die keuze bestaat niet.");
  let gelukt = false;
  const fout = await probeer(async () => {
    gelukt = keuze === "later" ? await stelVraagUit(persoon.id, id) : await antwoordOpVraag(persoon, id, keuze);
  }, "Antwoorden mislukt.");
  if (fout) terug("fout", fout);
  if (!gelukt) terug("fout", "Die vraag is al beantwoord, of ingetrokken.");
  terug();
}

/** De vrager bergt een antwoord op, of trekt een vraag in waar nog geen antwoord op kwam. */
export async function bergVraagOpActie(formulier: FormData): Promise<void> {
  const terug: Terug = terugVoor(formulier);
  const { persoon } = await vereistGezinslid();
  const fout = await probeer(() => bergVraagOp(persoon.id, String(formulier.get("vraag") ?? "")), "Opbergen mislukt.");
  if (fout) terug("fout", fout);
  terug();
}
