"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { bewaarGeheim, wisGeheim } from "@/lib/gezin/kluis";
import { leesSleutelinvoer, staart } from "@/lib/gezin/kluisregels";
import { KLUIS_MAILGEHEIM, KLUIS_MAILSLEUTEL, MAIL, domeinVan, isMailgeheim, leesAfzender, leesSite } from "@/lib/gezin/mail-in";
import { lijstTaken } from "@/lib/gezin/opslag";
import { werkMailBij, wisAfzender, zetAfzender, zetWachtendeVan, zoekMail } from "@/lib/gezin/mail-opslag";
import { verwerkMail } from "@/lib/gezin/verwerken";
import { isHoofdbeheerder } from "@/lib/rollen";
import { vereistGezinslid } from "@/lib/toegang";

function terug(soort: "goed" | "fout", melding: string): never {
  revalidatePath(MAIL);
  redirect(`${MAIL}?soort=${soort}&melding=${encodeURIComponent(melding)}`);
}

/** Voert uit en geeft de fout terug als zin; `terug` staat nooit in een try. */
async function probeer<T>(werk: () => Promise<T>, anders: string): Promise<{ waarde: T } | { fout: string }> {
  try {
    return { waarde: await werk() };
  } catch (fout) {
    return { fout: fout instanceof Error ? fout.message : anders };
  }
}

/** Leest de mails na het antwoord aan de browser, één na één. */
function leesStraks(ids: string[]): void {
  if (ids.length === 0) return;
  after(async () => {
    for (const id of ids) await verwerkMail(id);
  });
}

/**
 * De keuze van een gezinslid voor een mail die wacht:
 * altijd (dit adres toelaten), domein (iedereen van dat domein toelaten),
 * eens (enkel deze mail lezen), nooit (dit adres blokkeren) of weg (enkel
 * deze mail weghalen). Wie een afzender toelaat of blokkeert, beslist meteen
 * over al zijn wachtende mails.
 */
export async function beslisMailActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const keuze = String(formulier.get("keuze") ?? "");
  const uitkomst = await probeer(async () => {
    const mail = await zoekMail(String(formulier.get("id") ?? ""));
    if (!mail || mail.staat !== "wacht") return "Die mail wacht niet meer op een keuze.";
    if (keuze === "altijd" || keuze === "domein") {
      const adres = keuze === "domein" ? domeinVan(mail.van) : mail.van;
      await zetAfzender(adres, "toegelaten", persoon.id);
      // Deze mail koos het gezinslid zelf; de andere van die afzender worden bij het lezen nog gekeurd.
      await werkMailBij(mail.id, { staat: "te_lezen", van_persoon_id: null, pogingen: 0, gestart_op: null, laatste_fout: null }, ["wacht"]);
      const andere = await zetWachtendeVan(adres, "te_lezen");
      leesStraks([mail.id, ...andere]);
      return null;
    }
    if (keuze === "melding") {
      // Deze afzender stuurt enkel verwittigingen: geen lezen, wel een kaart met een knop naar zijn site.
      const adres = domeinVan(mail.van);
      await zetAfzender(adres, "melding", persoon.id);
      await werkMailBij(mail.id, { staat: "te_lezen", reden: null, van_persoon_id: null, pogingen: 0, gestart_op: null, laatste_fout: null }, ["wacht"]);
      const andere = await zetWachtendeVan(adres, "te_lezen");
      leesStraks([mail.id, ...andere]);
      return null;
    }
    if (keuze === "eens") {
      await werkMailBij(mail.id, { staat: "te_lezen", van_persoon_id: null, pogingen: 0, gestart_op: null, laatste_fout: null }, ["wacht"]);
      leesStraks([mail.id]);
      return null;
    }
    if (keuze === "nooit") {
      await zetAfzender(mail.van, "geblokkeerd", persoon.id);
      await zetWachtendeVan(mail.van, "weg");
      return null;
    }
    if (keuze === "weg") {
      await werkMailBij(mail.id, { staat: "weg" }, ["wacht"]);
      return null;
    }
    return "Die keuze bestaat niet.";
  }, "De keuze bewaren mislukt.");
  if ("fout" in uitkomst) terug("fout", uitkomst.fout);
  if (uitkomst.waarde) terug("fout", uitkomst.waarde);
  terug("goed", keuze === "nooit" ? "Van dat adres komt niets meer binnen." : keuze === "weg" ? "Weggehaald, ongelezen." : keuze === "melding" ? "Van die afzender maakt de hub voortaan een kaart met een knop naar zijn site, zonder de mail te lezen. Kies hieronder bij welke taak dat hoort." : "De hub leest de mail nu. Wat ze onthoudt, staat hier zo meteen.");
}

/** Een mislukte mail opnieuw laten lezen, of ze weghalen. */
export async function herneemMailActie(formulier: FormData): Promise<void> {
  await vereistGezinslid();
  const weg = formulier.get("keuze") === "weg";
  const id = String(formulier.get("id") ?? "");
  const uitkomst = await probeer(() => werkMailBij(id, weg ? { staat: "weg" } : { staat: "te_lezen", pogingen: 0, gestart_op: null, laatste_fout: null }, ["mislukt", "te_lezen"]), "Dat lukte niet.");
  if ("fout" in uitkomst) terug("fout", uitkomst.fout);
  if (!uitkomst.waarde) terug("fout", "Die mail is al gelezen of weggehaald.");
  if (!weg) leesStraks([id]);
  terug("goed", weg ? "Weggehaald." : "De hub probeert het opnieuw.");
}

export async function voegAfzenderToeActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const adres = leesAfzender(String(formulier.get("adres") ?? ""));
  if (!adres) terug("fout", "Geef een adres (juf@school.be) of een domein (@school.be).");
  const gekozen = String(formulier.get("staat") ?? "");
  const staat = gekozen === "geblokkeerd" || gekozen === "melding" ? gekozen : "toegelaten";
  const siteInvoer = String(formulier.get("site") ?? "").trim();
  const site = siteInvoer ? leesSite(siteInvoer) : null;
  if (staat === "melding" && siteInvoer && !site) terug("fout", "Dat is geen site: geef enkel de naam, zoals gimme.eu.");
  const taak = String(formulier.get("taak") ?? "");
  const uitkomst = await probeer(async () => {
    const taakId = staat === "melding" && taak ? ((await lijstTaken()).find((kandidaat) => kandidaat.id === taak)?.id ?? null) : null;
    await zetAfzender(adres, staat, persoon.id, { site, taakId });
    leesStraks(await zetWachtendeVan(adres, staat === "geblokkeerd" ? "weg" : "te_lezen"));
  }, "De afzender bewaren mislukt.");
  if ("fout" in uitkomst) terug("fout", uitkomst.fout);
  terug("goed", staat === "toegelaten" ? `Mail van ${adres} wordt voortaan gelezen.` : staat === "melding" ? `Van ${adres} maakt de hub voortaan een kaart met een knop, zonder de mail te lezen.` : `Mail van ${adres} komt niet meer binnen.`);
}

export async function wisAfzenderActie(formulier: FormData): Promise<void> {
  await vereistGezinslid();
  const adres = leesAfzender(String(formulier.get("adres") ?? ""));
  if (!adres) terug("fout", "Die afzender bestaat niet.");
  const uitkomst = await probeer(() => wisAfzender(adres), "De afzender wissen mislukt.");
  if ("fout" in uitkomst) terug("fout", uitkomst.fout);
  terug("goed", `Mail van ${adres} wacht voortaan weer op een keuze.`);
}

/**
 * De twee geheimen van Resend, in de kluis: het geheim waarmee Resend zijn
 * verwittigingen tekent, en (enkel als het nodig is) een sleutel die ontvangen
 * mail mag lezen. Door de hoofdbeheerder; daarna zie je enkel de laatste vier tekens.
 */
export async function bewaarMailgeheimActie(formulier: FormData): Promise<void> {
  const { gebruiker } = await vereistGezinslid();
  if (!isHoofdbeheerder(gebruiker)) terug("fout", "Dat doet de hoofdbeheerder.");
  const welk = formulier.get("welk") === "sleutel" ? "sleutel" : "geheim";
  const gelezen = leesSleutelinvoer(String(formulier.get("waarde") ?? ""));
  if ("fout" in gelezen) terug("fout", gelezen.fout);
  if (welk === "geheim" && !isMailgeheim(gelezen.sleutel)) terug("fout", "Dit is niet het geheim van een webhook: dat begint met whsec_.");
  if (welk === "sleutel" && !gelezen.sleutel.startsWith("re_")) terug("fout", "Dit is geen sleutel van Resend: die begint met re_.");
  const uitkomst = await probeer(() => bewaarGeheim(welk === "geheim" ? KLUIS_MAILGEHEIM : KLUIS_MAILSLEUTEL, gelezen.sleutel, { zichtbaar: staart(gelezen.sleutel), door: gebruiker.email }), "Bewaren mislukt.");
  if ("fout" in uitkomst) terug("fout", uitkomst.fout);
  terug("goed", welk === "geheim" ? "Het geheim is bewaard. Stuur nu een mail naar het ontvangstadres om te zien of ze aankomt." : "De sleutel is bewaard.");
}

export async function wisMailgeheimActie(formulier: FormData): Promise<void> {
  const { gebruiker } = await vereistGezinslid();
  if (!isHoofdbeheerder(gebruiker)) terug("fout", "Dat doet de hoofdbeheerder.");
  const welk = formulier.get("welk") === "sleutel" ? "sleutel" : "geheim";
  const uitkomst = await probeer(() => wisGeheim(welk === "geheim" ? KLUIS_MAILGEHEIM : KLUIS_MAILSLEUTEL), "Wissen mislukt.");
  if ("fout" in uitkomst) terug("fout", uitkomst.fout);
  terug("goed", welk === "geheim" ? "Gewist. Er komt geen mail meer binnen tot er een nieuw geheim is." : "Gewist.");
}
