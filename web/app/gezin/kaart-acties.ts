"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { isAanpasveld, magWeigeren, redenVoor, treftAnder, veldenVan, verschil, type Aanpasveld } from "@/lib/gezin/aanpassen";
import type { Persoon } from "@/lib/gezin/afspraak";
import { vandaag } from "@/lib/gezin/afspraak";
import { leesBewijs } from "@/lib/gezin/begrijpen";
import { GEHEUGEN, isNummer, leesKaartformulier, type Kaart } from "@/lib/gezin/geheugen";
import { bronVan, dingenVanKaart, verbeterKaart, vorigeVersies, zoekKaart, zoekNieuwsteKaart } from "@/lib/gezin/geheugen-opslag";
import { bewaarBericht } from "@/lib/gezin/gesprek-opslag";
import { bewaarGegevens, bewaarHubregel, zoekHubregel } from "@/lib/gezin/gezinschat-opslag";
import { lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { VANDAAG } from "@/lib/gezin/signalen";
import { zetSignalenKlaar } from "@/lib/gezin/signalen-opslag";
import { STROOM } from "@/lib/gezin/stroom";
import { verwerkBron } from "@/lib/gezin/verwerken";
import { db } from "@/lib/supabase";
import { vereistGezinslid } from "@/lib/toegang";

const kaartpad = (id: string) => `${GEHEUGEN}/kaart/${id}`;

/** Waar iemand vandaan kwam, en dus weer uitkomt: het gesprek, Vandaag, of de kaart zelf. */
function doel(formulier: FormData, kaartId: string): string {
  const naar = formulier.get("naar");
  return naar === "stroom" ? STROOM : naar === "vandaag" ? VANDAAG : kaartpad(kaartId);
}

function terug(pad: string, soort: "goed" | "fout", melding: string): never {
  revalidatePath("/gezin", "layout");
  redirect(`${pad}${pad.includes("?") ? "&" : "?"}soort=${soort}&melding=${encodeURIComponent(melding)}`);
}

const zin = (fout: unknown, anders: string) => (fout instanceof Error ? fout.message : anders);

/**
 * Schrijft een nieuwe versie van een kaart waarin enkel deze velden anders
 * zijn. Al de rest blijft zoals het was. Geeft de nieuwe kaart terug.
 */
async function pasAan(persoon: Persoon, kaart: Kaart, wijziging: Record<string, string>, reden: string): Promise<string> {
  const [personen, taken, dingen] = await Promise.all([lijstPersonen(), lijstTaken(), dingenVanKaart(persoon.id, kaart.id)]);
  const velden = { ...veldenVan(kaart, dingen.map((ding) => ding.naam), personen), ...wijziging };
  const gelezen = leesKaartformulier((naam) => velden[naam] ?? "", personen, taken);
  if (typeof gelezen === "string") throw new Error(gelezen);
  const id = await verbeterKaart(persoon.id, kaart.id, { zin: reden, gegevens: gelezen.gegevens, dingen: gelezen.dingen });
  await zetSignalenKlaar();
  return id;
}

/**
 * Iemand aanduiden die een kaart draagt, met één tik. Treft het iemand
 * anders, dan komt er een regel in het gezinsgesprek, waar die persoon kan
 * zeggen dat het niet gaat.
 */
async function zetDrager(persoon: Persoon, kaart: Kaart, draagt: string): Promise<{ id: string; melding: string }> {
  const personen = await lijstPersonen();
  const naam = draagt === "samen" ? "jullie samen" : (personen.find((kandidaat) => kandidaat.id === draagt)?.naam ?? "");
  if (draagt && !naam) throw new Error("Kies wie het draagt uit de lijst.");
  const huidig = kaart.draagt_soort === "samen" ? "samen" : kaart.draagt_soort === "persoon" ? (kaart.draagt_persoon_id ?? "") : "";
  if (huidig === draagt) return { id: kaart.id, melding: "Dat stond al zo." };
  if (draagt && draagt !== persoon.id) {
    // Wat enkel voor jou is, kan niemand anders dragen: die zou het niet eens zien.
    const bron = await bronVan(persoon.id, kaart);
    if (bron?.zichtbaar === "eigenaar") throw new Error("Dit is enkel voor jou. Deel het eerst met het gezin voor je iemand anders aanduidt.");
  }

  const id = await pasAan(persoon, kaart, { draagt }, redenVoor("draagt", persoon.naam, { draagt }, personen));
  if (treftAnder(draagt, persoon.id)) {
    await bewaarHubregel({
      soort: "antwoord",
      tekst: `${persoon.naam} zette “${kaart.titel}” op ${naam}.`,
      gegevens: { toewijzing: { kaart_id: id, titel: kaart.titel, door: persoon.id, aan: draagt, staat: "open" } },
      bronId: null,
    }).catch((fout) => console.error("Gezin: de toewijzing in het gesprek zetten mislukt:", zin(fout, "onbekende fout")));
  }
  return { id, melding: draagt ? `Dit staat nu op ${naam}.` : "Niemand draagt dit nog." };
}

export async function zetDragerActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const kaartId = String(formulier.get("kaart") ?? "");
  const draagt = String(formulier.get("draagt") ?? "");
  if (!isNummer(kaartId)) terug(STROOM, "fout", "Die kaart bestaat niet meer.");
  let uit: { id: string; melding: string } | null = null;
  let fout: string | null = null;
  try {
    const kaart = await zoekNieuwsteKaart(persoon.id, kaartId);
    if (!kaart) throw new Error("Die kaart bestaat niet meer.");
    uit = await zetDrager(persoon, kaart, draagt);
  } catch (gevangen) {
    fout = zin(gevangen, "Aanduiden mislukt.");
  }
  if (fout || !uit) terug(doel(formulier, kaartId), "fout", fout ?? "Aanduiden mislukt.");
  terug(doel(formulier, uit.id), "goed", uit.melding);
}

/**
 * "Dat gaat niet voor mij": wie iets toegewezen kreeg, geeft het terug.
 * Niemand draagt het dan nog, en in het gesprek staat de vraag wie het neemt.
 */
export async function weigerToewijzingActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const id = String(formulier.get("id") ?? "");
  let fout: string | null = null;
  try {
    const regel = await zoekHubregel(id);
    const toewijzing = regel?.toewijzing;
    if (!regel || !toewijzing) throw new Error("Dat bericht bestaat niet meer.");
    if (!magWeigeren(toewijzing, persoon.id)) throw new Error("Dit is al beantwoord, of het was niet aan jou.");
    const kaart = await zoekNieuwsteKaart(persoon.id, toewijzing.kaart_id);
    if (!kaart) throw new Error("Die kaart bestaat niet meer.");
    // Staat het intussen al op iemand anders, dan valt er niets meer terug te geven.
    const nogVanMij = kaart.draagt_soort === "samen" || (kaart.draagt_soort === "persoon" && kaart.draagt_persoon_id === persoon.id);
    let nieuw = kaart.id;
    if (nogVanMij) nieuw = await pasAan(persoon, kaart, { draagt: "" }, `${persoon.naam} kan dit niet nemen.`);
    await bewaarGegevens(regel.id, { toewijzing: { ...toewijzing, staat: "geweigerd", geweigerd_door: persoon.id } });
    if (nogVanMij) {
      await bewaarHubregel({
        soort: "antwoord",
        tekst: `${persoon.naam} kan “${kaart.titel}” niet nemen. Wie neemt het, of verzetten jullie het?`,
        gegevens: { punten: [{ kaart_id: nieuw, dag: kaart.wanneer ?? vandaag(), soort: "niemand", titel: kaart.titel }] },
        bronId: null,
      });
    }
  } catch (gevangen) {
    fout = zin(gevangen, "Dat lukte niet.");
  }
  if (fout) terug(STROOM, "fout", fout);
  terug(STROOM, "goed", "Genoteerd. Niemand draagt dit nu; in het gesprek staat de vraag wie het neemt.");
}

/** Eén veld van een kaart aanpassen. De reden schrijft de app zelf. */
export async function pasVeldAanActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const kaartId = String(formulier.get("kaart") ?? "");
  const veld = String(formulier.get("veld") ?? "");
  if (!isNummer(kaartId)) terug(GEHEUGEN, "fout", "Die kaart bestaat niet meer.");
  if (!isAanpasveld(veld)) terug(kaartpad(kaartId), "fout", "Dat veld bestaat niet.");

  const waarde = (naam: string) => String(formulier.get(naam) ?? "").trim();
  const wijziging: Record<Aanpasveld, () => Record<string, string>> = {
    titel: () => ({ titel: waarde("titel") }),
    tekst: () => ({ tekst: waarde("tekst") }),
    wanneer: () => ({ wanneer: waarde("wanneer"), tijdstip: waarde("tijdstip") }),
    herhaling: () => ({ herhaling: waarde("herhaling") }),
    draagt: () => ({ draagt: waarde("draagt") }),
    rijdt: () => ({ rijdt: waarde("rijdt") }),
    mee: () => ({ mee: waarde("mee") }),
  };

  let nieuw = kaartId;
  let melding = "Aangepast.";
  let fout: string | null = null;
  try {
    const kaart = await zoekNieuwsteKaart(persoon.id, kaartId);
    if (!kaart) throw new Error("Die kaart bestaat niet meer.");
    nieuw = kaart.id;
    const anders = wijziging[veld]();
    if (veld === "draagt") {
      ({ id: nieuw, melding } = await zetDrager(persoon, kaart, anders.draagt));
    } else {
      // Een ritme zonder herhaling of een gebeurtenis zonder dag wordt iets anders: dat zegt het formulier zelf.
      nieuw = await pasAan(persoon, kaart, anders, redenVoor(veld, persoon.naam, anders, await lijstPersonen()));
    }
  } catch (gevangen) {
    fout = zin(gevangen, "Aanpassen mislukt.");
  }
  if (fout) terug(kaartpad(nieuw), "fout", fout);
  terug(kaartpad(nieuw), "goed", `${melding} Hoe het vroeger was, blijft bewaard.`);
}

/** Zet een kaart terug zoals ze voor de laatste aanpassing was. Ook dat is een nieuwe versie: er gaat niets verloren. */
export async function zetTerugActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const kaartId = String(formulier.get("kaart") ?? "");
  if (!isNummer(kaartId)) terug(GEHEUGEN, "fout", "Die kaart bestaat niet meer.");
  let nieuw = kaartId;
  let fout: string | null = null;
  try {
    const kaart = await zoekNieuwsteKaart(persoon.id, kaartId);
    if (!kaart) throw new Error("Die kaart bestaat niet meer.");
    nieuw = kaart.id;
    const vorige = (await vorigeVersies(persoon.id, kaart))[0];
    if (!vorige) throw new Error("Er is geen vroegere versie om naar terug te gaan.");
    const [personen, dingen] = await Promise.all([lijstPersonen(), dingenVanKaart(persoon.id, vorige.id)]);
    const velden = veldenVan(vorige, dingen.map((ding) => ding.naam), personen);
    nieuw = await pasAan(persoon, kaart, velden, `${persoon.naam} zette dit terug zoals het was.`);
  } catch (gevangen) {
    fout = zin(gevangen, "Terugzetten mislukt.");
  }
  if (fout) terug(kaartpad(nieuw), "fout", fout);
  terug(kaartpad(nieuw), "goed", "Teruggezet zoals het was.");
}

/**
 * "Klopt niet", in gewone taal: de assistent leest de zin en past de kaart
 * aan. De pagina toont daarna wat er wijzigde, met een knop om het terug te
 * zetten. Er gaat niets verloren: de kaart van voordien blijft bewaard.
 */
export async function verbeterInTaalActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const kaartId = String(formulier.get("kaart") ?? "");
  const wat = String(formulier.get("zin") ?? "").trim();
  if (!isNummer(kaartId)) terug(GEHEUGEN, "fout", "Die kaart bestaat niet meer.");
  if (wat.length < 3) terug(kaartpad(kaartId), "fout", "Zeg in een zin wat er niet klopt.");
  if (wat.length > 1000) terug(kaartpad(kaartId), "fout", "Dat is te lang: hoogstens 1000 tekens.");

  let nieuw: string | null = null;
  let melding = "";
  let fout: string | null = null;
  try {
    const kaart = await zoekNieuwsteKaart(persoon.id, kaartId);
    if (!kaart) throw new Error("Die kaart bestaat niet meer.");
    const [bron, dingen, personen] = await Promise.all([bronVan(persoon.id, kaart), dingenVanKaart(persoon.id, kaart.id), lijstPersonen()]);
    const over = dingen.length > 0 ? ` (over ${dingen.map((ding) => ding.naam).join(", ")})` : "";
    const { bronId } = await bewaarBericht(persoon.id, { tekst: `Verbetering van wat je onthield als “${kaart.titel}”${over}: ${wat}`, prive: bron?.zichtbaar === "eigenaar", bijlagen: [] });
    await verwerkBron(bronId, { metKaarten: [kaart.id] });

    // Wat de assistent ermee deed, staat bij zijn antwoord.
    const antwoord = await db().from("gezin_gesprek").select("gegevens").eq("bron_id", bronId).eq("rol", "hub").order("created_at", { ascending: false }).limit(1).maybeSingle();
    const gemaakt = antwoord.data ? leesBewijs(antwoord.data.gegevens).kaarten : [];
    const opvolger = await zoekNieuwsteKaart(persoon.id, kaart.id);
    if (opvolger && opvolger.id !== kaart.id) {
      nieuw = opvolger.id;
      const anders = verschil(kaart, (await zoekKaart(persoon.id, opvolger.id)) ?? opvolger, personen);
      melding = anders.length > 0 ? `Aangepast: ${anders.join(", ")}. Klopt dat niet, zet het dan terug.` : "Aangepast. Klopt dat niet, zet het dan terug.";
    } else if (gemaakt.length > 0) {
      throw new Error("De assistent maakte er een nieuwe kaart van in plaats van deze aan te passen. Kijk in het gesprek, of pas het veld hierboven zelf aan.");
    } else {
      throw new Error("De assistent paste niets aan. Kijk in het gesprek wat hij antwoordde, of pas het veld hierboven zelf aan.");
    }
  } catch (gevangen) {
    fout = zin(gevangen, "Verbeteren mislukt.");
  }
  if (fout || !nieuw) terug(kaartpad(kaartId), "fout", fout ?? "Verbeteren mislukt.");
  terug(kaartpad(nieuw), "goed", melding);
}
