"use server";

import { leesHub } from "@/lib/gezin/assistent-opslag";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { leesBijlageIds } from "@/lib/gezin/bijlagen";
import { isNummer } from "@/lib/gezin/geheugen";
import { wisKaart, zetKaartZichtbaar } from "@/lib/gezin/geheugen-opslag";
import { CHAT, LEEG_BEWIJS, MAX_BERICHT } from "@/lib/gezin/begrijpen";
import { bewaarAntwoord, bewaarBericht, bewaarBewijs, sluitBericht, wisGesprek, zetOpnieuwKlaar, zoekAntwoord } from "@/lib/gezin/gesprek-opslag";
import { leesVraagAan } from "@/lib/gezin/gezinschat";
import { stelVraag } from "@/lib/gezin/gezinschat-opslag";
import { dagTekst } from "@/lib/gezin/afspraak";
import { lijstPersonen, wijzigDrager } from "@/lib/gezin/opslag";
import { meldAfspraak } from "@/lib/gezin/signalen-opslag";
import { verwerkBron } from "@/lib/gezin/verwerken";
import { vereistGezinslid } from "@/lib/toegang";

function terug(soort?: "goed" | "fout", melding?: string): never {
  revalidatePath("/gezin", "layout");
  redirect(soort && melding ? `${CHAT}?soort=${soort}&melding=${encodeURIComponent(melding)}` : CHAT);
}

function boodschap(fout: unknown, anders: string): string {
  return fout instanceof Error ? fout.message : anders;
}

/** Voert iets uit en geeft de foutzin terug, of null als het lukte. Zo staat `terug` nooit in een try. */
async function probeer(werk: () => Promise<unknown>, anders: string): Promise<string | null> {
  try {
    await werk();
    return null;
  } catch (fout) {
    return boodschap(fout, anders);
  }
}

/**
 * Iets tegen de hub zeggen. Het bericht wordt eerst bewaard en je krijgt
 * meteen je scherm terug; het begrijpen loopt daarna. Lukt dat niet, dan
 * blijft het bericht staan en probeert de nachtelijke ronde het opnieuw.
 */
export async function stuurBerichtActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const tekst = String(formulier.get("bericht") ?? "").trim();
  const bijlagen = leesBijlageIds(formulier.getAll("bijlage"));
  if (!tekst && bijlagen.length === 0) terug("fout", "Typ iets, of voeg een foto toe.");
  if (tekst.length > MAX_BERICHT) terug("fout", `Dat is te lang: hoogstens ${MAX_BERICHT} tekens.`);

  let bronId = "";
  let fotos = 0;
  const fout = await probeer(async () => {
    ({ bronId, fotos } = await bewaarBericht(persoon.id, { tekst, prive: formulier.get("prive") === "ja", bijlagen }));
  }, "Je bericht bewaren mislukt.");
  if (fout) terug("fout", fout);

  // "Vraag Sandra of ze…" gaat letterlijk naar de ander, zonder AI.
  let gevraagdAan = "";
  if (bijlagen.length === 0 && formulier.get("prive") !== "ja") {
    const vraagFout = await probeer(async () => {
      const vraag = leesVraagAan(tekst, await lijstPersonen(), persoon.id, (await leesHub()).roep);
      if (!vraag) return;
      await stelVraag(persoon.id, vraag.aan.id, vraag.tekst);
      await sluitBericht(bronId);
      await bewaarAntwoord(persoon.id, bronId, `Ik vroeg het aan ${vraag.aan.naam}. Het antwoord zie je in de planning; komt er na twee dagen geen, dan zeg ik het je.`, LEEG_BEWIJS);
      gevraagdAan = vraag.aan.naam;
    }, "De vraag doorgeven mislukt.");
    if (vraagFout) console.error("Gezin: een vraag aan de ander doorgeven mislukt:", vraagFout);
  }
  if (gevraagdAan) terug();

  after(() => verwerkBron(bronId));
  if (fotos < bijlagen.length) terug("fout", "Je bericht is bewaard, maar niet elke foto hangt eraan.");
  terug();
}

export async function probeerOpnieuwActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const bronId = String(formulier.get("bron") ?? "");
  let klaar = false;
  const fout = await probeer(async () => {
    klaar = await zetOpnieuwKlaar(persoon.id, bronId);
  }, "Opnieuw proberen mislukt.");
  if (fout) terug("fout", fout);
  if (!klaar) terug("fout", "Dat bericht is al verwerkt, of bestaat niet meer.");
  after(() => verwerkBron(bronId));
  terug();
}

/** Een item uit een ontvangstbewijs echt wissen: de kaart, haar vorige versies en de bron waar niets meer aan hangt. */
export async function wisItemActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const fout = await probeer(() => wisKaart(persoon.id, String(formulier.get("id") ?? "")), "Wissen mislukt.");
  if (fout) terug("fout", fout);
  terug("goed", "Gewist.");
}

export async function zetItemZichtbaarActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const prive = formulier.get("prive") === "ja";
  const fout = await probeer(() => zetKaartZichtbaar(persoon.id, String(formulier.get("id") ?? ""), prive), "Wijzigen mislukt.");
  if (fout) terug("fout", fout);
  terug("goed", prive ? "Dit is nu enkel voor jou. Alles uit hetzelfde bericht gaat mee." : "Dit is nu voor het gezin. Alles uit hetzelfde bericht gaat mee.");
}

/**
 * Een voorstel om de afspraak te wijzigen bevestigen of afwijzen. Enkel hier
 * wijzigt de afspraak: nooit door het bericht zelf.
 */
export async function beslisVoorstelActie(formulier: FormData): Promise<void> {
  const { persoon, gebruiker } = await vereistGezinslid();
  const id = String(formulier.get("id") ?? "");
  const ja = formulier.get("keuze") === "ja";
  if (!isNummer(id)) terug("fout", "Dat voorstel bestaat niet meer.");

  const antwoord = await zoekAntwoord(persoon.id, id);
  const voorstel = antwoord?.bewijs.voorstel;
  if (!antwoord || !voorstel) terug("fout", "Dat voorstel bestaat niet meer.");
  if (voorstel.staat !== "open") terug("fout", "Over dat voorstel is al beslist.");

  if (!ja) {
    const fout = await probeer(() => bewaarBewijs(antwoord.id, { ...antwoord.bewijs, voorstel: { ...voorstel, staat: "geweigerd" } }), "Bewaren mislukt.");
    if (fout) terug("fout", fout);
    terug("goed", "Goed, de afspraak blijft zoals ze was.");
  }

  let gewijzigd = 0;
  const fout = await probeer(async () => {
    for (const regel of voorstel.regels) {
      const uitkomst = await wijzigDrager(regel.taak_id, regel.fase, regel.naar, voorstel.vanaf, gebruiker.email);
      if (uitkomst !== "ongewijzigd") gewijzigd += 1;
    }
    await bewaarBewijs(antwoord.id, { ...antwoord.bewijs, voorstel: { ...voorstel, staat: "bevestigd" } });
  }, "De afspraak wijzigen mislukt.");
  if (gewijzigd > 0) {
    await meldAfspraak(persoon.id, `${persoon.naam} wijzigde de afspraak langs de chat: ${gewijzigd === 1 ? "1 fase" : `${gewijzigd} fasen`}, vanaf ${dagTekst(voorstel.vanaf)}. Kijk het na op de pagina Afspraak.`);
  }
  if (fout) terug("fout", gewijzigd > 0 ? `${fout} Een deel is wel al gewijzigd: kijk het na op de pagina Afspraak.` : fout);
  terug("goed", gewijzigd === 0 ? "Er was niets meer te wijzigen." : "De afspraak is gewijzigd. De vorige verdeling blijft bewaard in de geschiedenis.");
}

export async function wisGesprekActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  if (formulier.get("zeker") !== "ja") terug("fout", "Vink aan dat je het zeker weet.");
  const fout = await probeer(() => wisGesprek(persoon.id), "Het gesprek leegmaken mislukt.");
  if (fout) terug("fout", fout);
  terug("goed", "Het gesprek is leeg. Wat de hub onthield, staat nog in Geheugen.");
}
