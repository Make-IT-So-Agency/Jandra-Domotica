"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { versleutel } from "@/lib/bouw/geheim";
import { AGENDA, AGENDA_TERUG, KLUIS_GOOGLECLIENT } from "@/lib/gezin/agenda";
import { maakAanvraag, ontkoppel, rondeVoor, zoekKoppeling } from "@/lib/gezin/agenda-opslag";
import { bewaarGeheim, wisGeheim } from "@/lib/gezin/kluis";
import { isHoofdbeheerder } from "@/lib/rollen";
import { vereistGezinslid } from "@/lib/toegang";

const KOEKJE = "jandra-agenda";

function terug(soort: "goed" | "fout", melding: string): never {
  revalidatePath(AGENDA);
  redirect(`${AGENDA}?soort=${soort}&melding=${encodeURIComponent(melding)}`);
}

/**
 * Stuurt het gezinslid naar Google om toestemming te geven. Wat de hub nodig
 * heeft om het antwoord te herkennen, reist versleuteld mee in een koekje dat
 * tien minuten leeft; de koppeling zelf komt er pas bij de terugkeer.
 */
export async function koppelActie(formulier: FormData): Promise<void> {
  const { persoon, gebruiker } = await vereistGezinslid();
  if (formulier.get("akkoord") !== "ja") terug("fout", "Vink eerst aan dat je gelezen hebt wat de hub met je agenda doet.");
  let adres: string | null = null;
  let fout: string | null = null;
  try {
    const aanvraag = await maakAanvraag({ bezet: formulier.get("bezet") === "ja", adres: gebruiker.email });
    (await cookies()).set(KOEKJE, versleutel(JSON.stringify({ staat: aanvraag.staat, controle: aanvraag.controle, persoon: persoon.id, tot: Date.now() + 10 * 60 * 1000 }), "gezin-agenda-koppelen"), {
      httpOnly: true,
      sameSite: "lax",
      secure: (process.env.AUTH_URL ?? "").startsWith("https://"),
      path: AGENDA_TERUG,
      maxAge: 600,
    });
    adres = aanvraag.adres;
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Koppelen lukt nu niet.";
  }
  if (fout || !adres) terug("fout", fout ?? "Koppelen lukt nu niet.");
  redirect(adres);
}

export async function ontkoppelActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const wilWeg = formulier.get("agenda_weg") === "ja";
  let fout: string | null = null;
  let gewist = false;
  try {
    gewist = (await ontkoppel(persoon.id, wilWeg)).agendaGewist;
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Ontkoppelen mislukt.";
  }
  if (fout) terug("fout", fout);
  if (wilWeg && !gewist) terug("goed", "Ontkoppeld en de toestemming is ingetrokken. De agenda Gezin wissen lukte niet: wis ze zelf in Google Agenda.");
  terug("goed", wilWeg ? "Ontkoppeld. De toestemming is ingetrokken en de agenda Gezin is uit je Google-account gehaald." : "Ontkoppeld. De toestemming is ingetrokken; de agenda Gezin blijft in je Google-account staan zoals ze was.");
}

export async function werkBijActie(): Promise<void> {
  const { persoon } = await vereistGezinslid();
  if (!(await zoekKoppeling(persoon.id))) terug("fout", "Je agenda is niet gekoppeld.");
  const verslag = await rondeVoor(persoon.id);
  if (verslag.fout) terug("fout", verslag.fout);
  const delen = [
    verslag.nieuw ? `${verslag.nieuw} nieuw uit Google` : "",
    verslag.overgenomen ? `${verslag.overgenomen} wijziging${verslag.overgenomen === 1 ? "" : "en"} uit Google overgenomen` : "",
    verslag.gemaakt ? `${verslag.gemaakt} gemaakt` : "",
    verslag.gewijzigd ? `${verslag.gewijzigd} gewijzigd` : "",
    verslag.gewist ? `${verslag.gewist} gewist` : "",
  ].filter(Boolean);
  terug("goed", `${delen.length > 0 ? `Bijgewerkt: ${delen.join(", ")}.` : "Alles stond al goed."}${verslag.wacht > 0 ? ` Nog ${verslag.wacht} volgen bij de volgende ronde.` : ""}`);
}

/**
 * Een eigen client van Google, als de hub een andere moet gebruiken dan die
 * van het aanmelden. Door de hoofdbeheerder; het geheim komt daarna nooit
 * meer op een scherm.
 */
export async function bewaarClientActie(formulier: FormData): Promise<void> {
  const { gebruiker } = await vereistGezinslid();
  if (!isHoofdbeheerder(gebruiker)) terug("fout", "Dat doet de hoofdbeheerder.");
  const id = String(formulier.get("client_id") ?? "").trim();
  const geheim = String(formulier.get("client_geheim") ?? "").trim();
  if (!/^[\w.-]{10,200}\.apps\.googleusercontent\.com$/.test(id)) terug("fout", "Dat is geen client-ID van Google: die eindigt op .apps.googleusercontent.com.");
  if (geheim.length < 10 || geheim.length > 200 || /\s/.test(geheim)) terug("fout", "Dat is geen clientgeheim: kopieer het volledig, zonder spaties.");
  let fout: string | null = null;
  try {
    await bewaarGeheim(KLUIS_GOOGLECLIENT, JSON.stringify({ id, geheim }), { zichtbaar: `${id.slice(0, 12)}… · geheim …${geheim.slice(-4)}`, door: gebruiker.email });
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Bewaren mislukt.";
  }
  if (fout) terug("fout", fout);
  terug("goed", "Bewaard. Wie al gekoppeld was, koppelt opnieuw: een toestemming hoort bij de client die ze kreeg.");
}

export async function wisClientActie(): Promise<void> {
  const { gebruiker } = await vereistGezinslid();
  if (!isHoofdbeheerder(gebruiker)) terug("fout", "Dat doet de hoofdbeheerder.");
  let fout: string | null = null;
  try {
    await wisGeheim(KLUIS_GOOGLECLIENT);
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Wissen mislukt.";
  }
  if (fout) terug("fout", fout);
  terug("goed", "Gewist. De hub gebruikt weer de client van het aanmelden.");
}
