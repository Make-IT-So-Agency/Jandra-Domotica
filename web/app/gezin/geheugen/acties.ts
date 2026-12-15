"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { isDag } from "@/lib/gezin/afspraak";
import { leesBijlageIds } from "@/lib/gezin/bijlagen";
import { rondBijlageAf, startBijlage, wisBijlage, type Gestart } from "@/lib/gezin/bijlagen-opslag";
import { GEHEUGEN, isNummer, leesKaartformulier, magSamenvoegen } from "@/lib/gezin/geheugen";
import {
  koppelDing,
  ontkoppelDing,
  verbeterKaart,
  voegBijnaamToe,
  voegKaartToe,
  voegVerbandToe,
  wijzigDing,
  wisBijnaam,
  wisDing,
  wisKaart,
  wisVerband,
  zetKaartZichtbaar,
  zetSamengevoegd,
  zoekDing,
} from "@/lib/gezin/geheugen-opslag";
import { lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { zetSignalenKlaar } from "@/lib/gezin/signalen-opslag";
import { vereistGezinslid } from "@/lib/toegang";

const kaartpad = (id: string) => `${GEHEUGEN}/kaart/${id}`;
const dingpad = (id: string) => `${GEHEUGEN}/ding/${id}`;

function terug(pad: string, soort: "goed" | "fout", melding: string): never {
  revalidatePath(GEHEUGEN, "layout");
  const teken = pad.includes("?") ? "&" : "?";
  redirect(`${pad}${teken}soort=${soort}&melding=${encodeURIComponent(melding)}`);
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

function tekst(formulier: FormData, naam: string): string {
  return String(formulier.get(naam) ?? "");
}

export async function voegKaartToeActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();

  const zin = tekst(formulier, "zin").trim();
  if (zin.length > 4000) terug(GEHEUGEN, "fout", "Dat is te lang: hoogstens 4000 tekens.");
  const [personen, taken] = await Promise.all([lijstPersonen(), lijstTaken()]);
  // Zonder aparte titel is de eerste regel van wat je zei de titel.
  const eersteRegel = zin.split("\n")[0].slice(0, 200);
  const gelezen = leesKaartformulier((naam) => (naam === "titel" ? tekst(formulier, "titel") || eersteRegel : tekst(formulier, naam)), personen, taken);
  if (typeof gelezen === "string") terug(GEHEUGEN, "fout", gelezen);

  const bijlagen = leesBijlageIds(formulier.getAll("bijlage"));
  let id = "";
  let fotos = 0;
  const fout = await probeer(async () => {
    ({ id, fotos } = await voegKaartToe(persoon.id, {
      zin: zin || gelezen.gegevens.titel,
      prive: formulier.get("prive") === "ja",
      gegevens: gelezen.gegevens,
      dingen: gelezen.dingen,
      bijlagen,
    }));
  }, "Bewaren mislukt.");
  if (fout) terug(GEHEUGEN, "fout", fout);
  // Wat morgen al te doen is, moet niet op de nachtelijke ronde wachten.
  await zetSignalenKlaar();
  if (fotos < bijlagen.length) {
    terug(kaartpad(id), "fout", "Onthouden, maar niet elke foto hangt eraan. Kijk hieronder welke er staan.");
  }
  terug(kaartpad(id), "goed", fotos === 0 ? "Onthouden." : fotos === 1 ? "Onthouden, met de foto." : `Onthouden, met ${fotos} foto's.`);
}

/**
 * Een foto opladen in twee stappen, opgeroepen door het fotoveld in de
 * browser: eerst een toelating vragen, na het opladen laten nakijken. Deze
 * acties geven hun uitkomst terug in plaats van door te sturen.
 */
export type Fotostap<T> = { ok: true; waarde: T } | { ok: false; melding: string };

export async function vraagFotoUploadAan(grootte: number): Promise<Fotostap<Gestart>> {
  const { persoon } = await vereistGezinslid();
  try {
    return { ok: true, waarde: await startBijlage(persoon.id, Number(grootte)) };
  } catch (fout) {
    return { ok: false, melding: boodschap(fout, "Opladen voorbereiden mislukt.") };
  }
}

export async function rondFotoAfActie(id: string): Promise<Fotostap<null>> {
  const { persoon } = await vereistGezinslid();
  try {
    await rondBijlageAf(persoon.id, String(id));
    return { ok: true, waarde: null };
  } catch (fout) {
    return { ok: false, melding: boodschap(fout, "De foto nakijken mislukt.") };
  }
}

/** Een foto die net opgeladen is, toch niet meesturen. */
export async function haalFotoWegActie(id: string): Promise<void> {
  const { persoon } = await vereistGezinslid();
  await wisBijlage(persoon.id, String(id)).catch(() => undefined);
}

export async function wisFotoActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const kaartId = tekst(formulier, "id");
  if (!isNummer(kaartId)) terug(GEHEUGEN, "fout", "Die kaart bestaat niet meer.");
  const fout = await probeer(() => wisBijlage(persoon.id, tekst(formulier, "foto")), "De foto wissen mislukt.");
  if (fout) terug(kaartpad(kaartId), "fout", fout);
  terug(kaartpad(kaartId), "goed", "De foto is weg, ook uit de kopie.");
}

export async function verbeterKaartActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();

  const kaartId = tekst(formulier, "id");
  if (!isNummer(kaartId)) terug(GEHEUGEN, "fout", "Die kaart bestaat niet meer.");
  const zin = tekst(formulier, "zin").trim();
  if (!zin) terug(kaartpad(kaartId), "fout", "Zeg in een paar woorden wat er niet klopte. Dat blijft bewaard als bron van de verbetering.");
  if (zin.length > 4000) terug(kaartpad(kaartId), "fout", "Dat is te lang: hoogstens 4000 tekens.");
  const [personen, taken] = await Promise.all([lijstPersonen(), lijstTaken()]);
  const gelezen = leesKaartformulier((naam) => tekst(formulier, naam), personen, taken);
  if (typeof gelezen === "string") terug(kaartpad(kaartId), "fout", gelezen);

  let id = "";
  const fout = await probeer(async () => {
    id = await verbeterKaart(persoon.id, kaartId, { zin, gegevens: gelezen.gegevens, dingen: gelezen.dingen });
  }, "Verbeteren mislukt.");
  if (fout) terug(kaartpad(kaartId), "fout", fout);
  await zetSignalenKlaar();
  terug(kaartpad(id), "goed", "Verbeterd. De vorige versie blijft bewaard.");
}

export async function wisKaartActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const kaartId = tekst(formulier, "id");
  if (formulier.get("zeker") !== "ja") terug(kaartpad(kaartId), "fout", "Vink aan dat je het zeker weet: wissen kan je niet terugdraaien.");
  const fout = await probeer(() => wisKaart(persoon.id, kaartId), "Wissen mislukt.");
  if (fout) terug(kaartpad(kaartId), "fout", fout);
  terug(GEHEUGEN, "goed", "Gewist, met de vorige versies en hun bron.");
}

export async function zetZichtbaarActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const kaartId = tekst(formulier, "id");
  const prive = formulier.get("prive") === "ja";
  const fout = await probeer(() => zetKaartZichtbaar(persoon.id, kaartId, prive), "Wijzigen mislukt.");
  if (fout) terug(kaartpad(kaartId), "fout", fout);
  terug(kaartpad(kaartId), "goed", prive ? "Dit is nu enkel voor jou." : "Dit is nu voor het gezin.");
}

export async function koppelDingActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const kaartId = tekst(formulier, "id");
  const naam = tekst(formulier, "naam").trim().replace(/\s+/g, " ");
  if (!naam) terug(kaartpad(kaartId), "fout", "Typ de naam van het ding.");
  if (naam.length > 80) terug(kaartpad(kaartId), "fout", "De naam is te lang: hoogstens 80 tekens.");
  const fout = await probeer(() => koppelDing(persoon.id, kaartId, naam), "Koppelen mislukt.");
  if (fout) terug(kaartpad(kaartId), "fout", fout);
  terug(kaartpad(kaartId), "goed", `Deze kaart gaat nu ook over ${naam}.`);
}

export async function ontkoppelDingActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const kaartId = tekst(formulier, "id");
  const fout = await probeer(() => ontkoppelDing(persoon.id, kaartId, tekst(formulier, "ding")), "Loskoppelen mislukt.");
  if (fout) terug(kaartpad(kaartId), "fout", fout);
  terug(kaartpad(kaartId), "goed", "Losgekoppeld.");
}

export async function bewaarDingActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const id = tekst(formulier, "id");
  const naam = tekst(formulier, "naam").trim().replace(/\s+/g, " ");
  const soort = tekst(formulier, "soort").trim().toLowerCase();
  if (!naam) terug(dingpad(id), "fout", "Geef het ding een naam.");
  if (naam.length > 80) terug(dingpad(id), "fout", "De naam is te lang: hoogstens 80 tekens.");
  if (soort.length > 40) terug(dingpad(id), "fout", "De soort is te lang: hoogstens 40 tekens.");
  const fout = await probeer(() => wijzigDing(persoon.id, id, { naam, soort: soort || null }), "Bewaren mislukt.");
  if (fout) terug(dingpad(id), "fout", fout);
  terug(dingpad(id), "goed", "Bewaard.");
}

export async function voegBijnaamToeActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const id = tekst(formulier, "id");
  const naam = tekst(formulier, "naam").trim().replace(/\s+/g, " ");
  if (!naam) terug(dingpad(id), "fout", "Typ de bijnaam.");
  if (naam.length > 80) terug(dingpad(id), "fout", "De bijnaam is te lang: hoogstens 80 tekens.");
  const fout = await probeer(() => voegBijnaamToe(persoon.id, id, naam), "De bijnaam bewaren mislukt.");
  if (fout) terug(dingpad(id), "fout", fout);
  terug(dingpad(id), "goed", `Zoeken op ${naam} vindt dit ding nu ook.`);
}

export async function wisBijnaamActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const id = tekst(formulier, "id");
  const fout = await probeer(() => wisBijnaam(persoon.id, id, tekst(formulier, "naam")), "De bijnaam wissen mislukt.");
  if (fout) terug(dingpad(id), "fout", fout);
  terug(dingpad(id), "goed", "De bijnaam is weg.");
}

export async function voegSamenActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const id = tekst(formulier, "id");
  const doelId = tekst(formulier, "doel");
  const [ding, doel] = await Promise.all([zoekDing(persoon.id, id), zoekDing(persoon.id, doelId)]);
  if (!ding) terug(GEHEUGEN, "fout", "Dat ding bestaat niet meer.");
  if (!doel) terug(dingpad(id), "fout", "Kies het ding waarin dit opgaat.");
  const bezwaar = magSamenvoegen(ding, doel);
  if (bezwaar) terug(dingpad(id), "fout", bezwaar);
  const fout = await probeer(() => zetSamengevoegd(persoon.id, id, doelId), "Samenvoegen mislukt.");
  if (fout) terug(dingpad(id), "fout", fout);
  terug(dingpad(doelId), "goed", `${ding.naam} is opgegaan in ${doel.naam}. Dat kan je hieronder terugdraaien.`);
}

export async function maakLosActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const id = tekst(formulier, "id");
  const fout = await probeer(() => zetSamengevoegd(persoon.id, id, null), "Losmaken mislukt.");
  if (fout) terug(dingpad(id), "fout", fout);
  terug(dingpad(id), "goed", "Dit is weer een ding op zich, met zijn eigen kaarten.");
}

export async function wisDingActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const id = tekst(formulier, "id");
  const fout = await probeer(() => wisDing(persoon.id, id), "Wissen mislukt.");
  if (fout) terug(dingpad(id), "fout", fout);
  terug(`${GEHEUGEN}?toon=dingen`, "goed", "Het ding is weg.");
}

export async function voegVerbandToeActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const id = tekst(formulier, "id");
  const naarId = tekst(formulier, "naar");
  const soort = tekst(formulier, "verband").trim().replace(/\s+/g, " ");
  const van = tekst(formulier, "geldig_van");
  const tot = tekst(formulier, "geldig_tot");
  if (!isNummer(naarId) || naarId === id) terug(dingpad(id), "fout", "Kies het andere ding.");
  if (!soort) terug(dingpad(id), "fout", "Zeg wat het verband is, bijvoorbeeld “juf van”.");
  if (soort.length > 60) terug(dingpad(id), "fout", "Het verband is te lang: hoogstens 60 tekens.");
  if ((van && !isDag(van)) || (tot && !isDag(tot))) terug(dingpad(id), "fout", "Die dag bestaat niet.");
  if (van && tot && tot < van) terug(dingpad(id), "fout", "Het einde ligt voor het begin.");
  const fout = await probeer(
    () => voegVerbandToe(persoon.id, { vanDingId: id, naarDingId: naarId, soort, geldigVan: van || null, geldigTot: tot || null }),
    "Het verband bewaren mislukt.",
  );
  if (fout) terug(dingpad(id), "fout", fout);
  terug(dingpad(id), "goed", "Het verband is bewaard.");
}

export async function wisVerbandActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const id = tekst(formulier, "id");
  const fout = await probeer(() => wisVerband(persoon.id, id, tekst(formulier, "verband")), "Het verband wissen mislukt.");
  if (fout) terug(dingpad(id), "fout", fout);
  terug(dingpad(id), "goed", "Het verband is weg.");
}
