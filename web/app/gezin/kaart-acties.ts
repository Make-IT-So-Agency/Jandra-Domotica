"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { isAanpasveld, redenVoor, treftAnder, veldenVan, verschil, type Aanpasveld } from "@/lib/gezin/aanpassen";
import { dagTekst, type Persoon } from "@/lib/gezin/afspraak";
import { noem } from "@/lib/gezin/assistent";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { HERINNER_UUR, hubwaarde, hubwaardeVan, hubwerkTekst, kanHubDragen, leesHubwaarde, type Hubwerk, type Hubwerksoort } from "@/lib/gezin/hubwerk";
import { leesBewijs } from "@/lib/gezin/begrijpen";
import { GEHEUGEN, isNummer, type Kaart } from "@/lib/gezin/geheugen";
import { bronVan, dingenVanKaart, vorigeVersies, zoekKaart, zoekNieuwsteKaart } from "@/lib/gezin/geheugen-opslag";
import { bewaarBericht } from "@/lib/gezin/gesprek-opslag";
import { bewaarHubregel } from "@/lib/gezin/gezinschat-opslag";
import { TOEWIJSKNOPPEN, meldtekst } from "@/lib/gezin/meteen";
import { anderen, meldMeteen } from "@/lib/gezin/meteen-opslag";
import { lijstPersonen } from "@/lib/gezin/opslag";
import { beantwoordToewijzing, pasKaartAan } from "@/lib/gezin/toewijzing-opslag";
import { VANDAAG } from "@/lib/gezin/signalen";
import { STROOM } from "@/lib/gezin/stroom";
import { laatHubOpzoeken, verwerkBron } from "@/lib/gezin/verwerken";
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
 * Iemand aanduiden die een kaart draagt, met één tik. Treft het iemand
 * anders, dan komt er een regel in het gezinsgesprek, waar die persoon kan
 * zeggen dat het niet gaat.
 */
async function zetDrager(persoon: Persoon, kaart: Kaart, draagt: string): Promise<{ id: string; melding: string }> {
  const personen = await lijstPersonen();
  const aanHub = leesHubwaarde(draagt);
  if (aanHub) return zetOpHub(persoon, kaart, aanHub, personen);
  const naam = draagt === "samen" ? "jullie samen" : (personen.find((kandidaat) => kandidaat.id === draagt)?.naam ?? "");
  if (draagt && !naam) throw new Error("Kies wie het draagt uit de lijst.");
  const huidig = kaart.draagt_soort === "samen" ? "samen" : kaart.draagt_soort === "hub" ? "hub" : kaart.draagt_soort === "persoon" ? (kaart.draagt_persoon_id ?? "") : "";
  if (huidig === draagt) return { id: kaart.id, melding: "Dat stond al zo." };
  if (draagt && draagt !== persoon.id) {
    // Wat enkel voor jou is, kan niemand anders dragen: die zou het niet eens zien.
    const bron = await bronVan(persoon.id, kaart);
    if (bron?.zichtbaar === "eigenaar") throw new Error("Dit is enkel voor jou. Deel het eerst met het gezin voor je iemand anders aanduidt.");
  }

  const id = await pasKaartAan(persoon, kaart, { draagt }, redenVoor("draagt", persoon.naam, { draagt }, personen));
  if (treftAnder(draagt, persoon.id)) {
    const regel = await bewaarHubregel({
      soort: "antwoord",
      tekst: `${persoon.naam} zette “${kaart.titel}” op ${naam}.`,
      gegevens: { toewijzing: { kaart_id: id, titel: kaart.titel, door: persoon.id, aan: draagt, staat: "open" } },
      bronId: null,
    }).catch((fout) => {
      console.error("Gezin: de toewijzing in het gesprek zetten mislukt:", zin(fout, "onbekende fout"));
      return null;
    });
    // Wie het krijgt, hoort het meteen, en kan op de melding zelf antwoorden.
    if (regel) {
      const samen = draagt === "samen";
      const knoppen = samen ? [{ actie: "aanvaard", titel: "Ok" }, TOEWIJSKNOPPEN[1]] : TOEWIJSKNOPPEN;
      after(async () => {
        for (const ander of anderen(personen, [persoon.id]).filter((kandidaat) => samen || kandidaat.id === draagt)) {
          await meldMeteen(ander.id, "toewijzing", meldtekst.toewijzing(persoon.naam, kaart.titel, samen), { id: regel, knoppen, antwoord: { soort: "toewijzing", id: regel } });
        }
      });
    }
  }
  return { id, melding: draagt ? `Dit staat nu op ${naam}.` : "Niemand draagt dit nog." };
}

/**
 * Een kaart aan de assistent geven, met wat hij ermee moet doen: iemand
 * herinneren, het opvolgen of het uitzoeken. Hij neemt enkel aan wat hij
 * zelf kan afwerken; opzoeken begint meteen.
 */
async function zetOpHub(persoon: Persoon, kaart: Kaart, keuze: { werk: Hubwerksoort; voor: string }, personen: Persoon[]): Promise<{ id: string; melding: string }> {
  if (hubwaardeVan(kaart) === hubwaarde(keuze.werk, keuze.voor)) return { id: kaart.id, melding: "Dat stond al zo." };
  if (!personen.some((kandidaat) => kandidaat.id === keuze.voor && kandidaat.soort === "volwassene")) throw new Error("Kies voor wie het is uit de lijst.");
  const bron = await bronVan(persoon.id, kaart);
  const prive = bron?.zichtbaar === "eigenaar" ? { eigenaar: bron.van_persoon_id } : null;
  const hub = await leesHub();
  const reden = kanHubDragen(kaart, keuze.werk, keuze.werk === "herinneren" ? keuze.voor : persoon.id, prive);
  if (reden) throw new Error(noem(reden, hub));

  // Opvolgen en uitzoeken zijn voor wie het vraagt; enkel bij herinneren kies je iemand anders.
  const voor = keuze.werk === "herinneren" ? keuze.voor : persoon.id;
  const hubwerk: Hubwerk = { werk: keuze.werk, voor, door: persoon.id, staat: "open" };
  const wat = hubwerkTekst(hubwerk, personen);
  const id = await pasKaartAan(persoon, kaart, { draagt: "hub" }, `${persoon.naam} gaf dit aan ${hub.de}: die ${wat}.`, hubwerk);
  if (!prive) {
    await bewaarHubregel({ soort: "antwoord", tekst: `${persoon.naam} gaf “${kaart.titel}” aan ${hub.de}: die ${wat}.`, gegevens: {}, bronId: null }).catch((fout) =>
      console.error("Gezin: in het gesprek zetten wat de assistent draagt mislukt:", zin(fout, "onbekende fout")),
    );
  }
  if (keuze.werk === "opzoeken") after(() => laatHubOpzoeken(id));
  const wanneer = keuze.werk === "herinneren" && kaart.wanneer ? `, op ${dagTekst(kaart.wanneer)}${kaart.tijdstip ? ` om ${kaart.tijdstip.slice(0, 5)}` : ` om ${HERINNER_UUR.replace(":00", "")} uur`}` : "";
  return { id, melding: `${hub.De} ${wat}${wanneer}.` };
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
 * Antwoorden op iets dat op jou gezet is: "Ok, ik neem het" of "Dat gaat
 * niet voor mij". Dezelfde keuzes staan op de melding zelf.
 */
export async function beantwoordToewijzingActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const id = String(formulier.get("id") ?? "");
  const keuze = formulier.get("keuze") === "aanvaard" ? "aanvaard" : "weiger";
  let fout: string | null = null;
  let melding = "";
  try {
    melding = await beantwoordToewijzing(persoon, id, keuze);
  } catch (gevangen) {
    fout = zin(gevangen, "Dat lukte niet.");
  }
  if (fout) terug(STROOM, "fout", fout);
  terug(STROOM, "goed", melding);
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
    links: () => ({ links: waarde("links") }),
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
      nieuw = await pasKaartAan(persoon, kaart, anders, redenVoor(veld, persoon.naam, anders, await lijstPersonen()));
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
    nieuw = await pasKaartAan(persoon, kaart, velden, `${persoon.naam} zette dit terug zoals het was.`);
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
      const anders = verschil(kaart, (await zoekKaart(persoon.id, opvolger.id)) ?? opvolger, personen, (await leesHub()).De);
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
