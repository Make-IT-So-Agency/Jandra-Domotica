"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";

import { MELDINGEN, leesAbonnement, toestelnaam } from "@/lib/gezin/meldingen";
import { bewaarInstellingen, bewaarToestel, maakMeldsleutels, meldingenStaanAan, meldsleutelstand, stuurTest, wisToestel } from "@/lib/gezin/meldingen-opslag";
import { isHoofdbeheerder } from "@/lib/rollen";
import { vereistGezinslid } from "@/lib/toegang";

function terug(soort: "goed" | "fout", melding: string): never {
  revalidatePath(MELDINGEN);
  redirect(`${MELDINGEN}?soort=${soort}&melding=${encodeURIComponent(melding)}`);
}

/**
 * Opgeroepen door de knop in de browser, nadat die toestemming kreeg en zich
 * bij de meldingsdienst inschreef. Geeft de uitkomst terug in plaats van door
 * te sturen: de knop toont ze zelf.
 */
export async function bewaarToestelActie(abonnement: unknown): Promise<{ ok: boolean; melding: string }> {
  const { persoon } = await vereistGezinslid();
  if (!(await meldingenStaanAan())) return { ok: false, melding: "Meldingen staan nog niet aan op de server." };
  const gelezen = leesAbonnement(abonnement);
  if (!gelezen) return { ok: false, melding: "Dit toestel gaf geen bruikbaar adres voor meldingen." };
  try {
    await bewaarToestel(persoon.id, { ...gelezen, naam: toestelnaam((await headers()).get("user-agent") ?? "") });
  } catch (fout) {
    return { ok: false, melding: fout instanceof Error ? fout.message : "Het toestel bewaren mislukt." };
  }
  revalidatePath(MELDINGEN);
  return { ok: true, melding: "Meldingen staan aan op dit toestel." };
}

export async function wisToestelActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  let fout: string | null = null;
  try {
    await wisToestel(persoon.id, String(formulier.get("id") ?? ""));
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Het toestel wissen mislukt.";
  }
  if (fout) terug("fout", fout);
  terug("goed", "Dat toestel krijgt geen meldingen meer.");
}

export async function stuurTestActie(): Promise<void> {
  const { persoon } = await vereistGezinslid();
  if (!(await meldingenStaanAan())) terug("fout", "Meldingen staan nog niet aan op de server.");
  let gelukt = 0;
  let fout: string | null = null;
  try {
    gelukt = await stuurTest(persoon);
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "De testmelding versturen mislukt.";
  }
  if (fout) terug("fout", fout);
  if (gelukt === 0) terug("fout", "De testmelding kwam op geen enkel toestel aan. Zet meldingen opnieuw aan op je toestel.");
  terug("goed", gelukt === 1 ? "Verstuurd naar 1 toestel. Ze zou er nu moeten zijn." : `Verstuurd naar ${gelukt} toestellen.`);
}

export async function bewaarInstellingenActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  let fout: string | null = null;
  try {
    const aan = (naam: string) => formulier.get(naam) === "ja";
    await bewaarInstellingen(persoon.id, {
      ochtend: aan("ochtend"),
      avond: aan("avond"),
      week: aan("week"),
      mail: aan("mail"),
      vraag: aan("vraag"),
      toewijzing: aan("toewijzing"),
      antwoord: aan("antwoord"),
      assistent: aan("assistent"),
      reactie: aan("reactie"),
      bericht: aan("bericht"),
    });
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Bewaren mislukt.";
  }
  if (fout) terug("fout", fout);
  terug("goed", "Bewaard.");
}

/**
 * Zet meldingen aan voor het hele gezin: de app maakt zelf het sleutelpaar
 * waarmee ze zich bij de meldingsdiensten bekendmaakt, en bewaart het
 * versleuteld. Eén keer, door de hoofdbeheerder. Een paar dat werkt, wordt
 * nooit vervangen: dan zou elk toestel opnieuw moeten aanmelden.
 */
export async function zetMeldingenAanActie(): Promise<void> {
  const { gebruiker } = await vereistGezinslid();
  if (!isHoofdbeheerder(gebruiker)) terug("fout", "Dat doet de hoofdbeheerder, één keer voor het hele gezin.");
  const stand = await meldsleutelstand();
  if (stand.bron === "app" || stand.bron === "omgeving") terug("fout", "Meldingen staan al aan op de server.");
  let gemaakt = false;
  let fout: string | null = null;
  try {
    gemaakt = await maakMeldsleutels(gebruiker.email, stand.bron === "onleesbaar");
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "De sleutels maken mislukt.";
  }
  if (fout) terug("fout", fout);
  if (!gemaakt) terug("fout", "Meldingen staan al aan op de server.");
  terug("goed", "Meldingen staan aan op de server. Zet ze nu aan op elk toestel, hieronder.");
}
