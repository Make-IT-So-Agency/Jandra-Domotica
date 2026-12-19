import { hernoem, noem, type Hub } from "./assistent";
import { leesHub } from "./assistent-opslag";
import "server-only";

import { db } from "@/lib/supabase";

import { vandaag, type Drager, type Persoon } from "./afspraak";
import { heeftSleutel, vraagAi } from "./ai/dienst";
import { lijstInstellingen } from "./ai/opslag";
import { AiFout, type Berichtdeel } from "./ai/soorten";
import {
  CHAT_SYSTEEM,
  KIES_SYSTEEM,
  KIESVORM,
  KLEIN_GEHEUGEN,
  LEEG_BEWIJS,
  LEES_SYSTEEM,
  LEESVORM,
  MAX_POGINGEN,
  geheugenblok,
  haalJson,
  leesKeuze,
  leesUitkomst,
  type Bewijs,
  type Context,
  type Geheugenkaart,
  type Inhoudsding,
  type Uitkomst,
} from "./begrijpen";
import { bezetVan } from "./agenda-opslag";
import { leesFotosVanBron } from "./bijlagen-opslag";
import { vindBotsingen } from "./botsing";
import { MAX_LINKS, leesLinks, type Ding, type Kaart, type Kaartlink } from "./geheugen";
import { lijstDingen, lijstKaarten, priveKaarten } from "./geheugen-opslag";
import { bewaarAntwoord, lijstGesprek, lijstTeVerwerken } from "./gesprek-opslag";
import { leesHubwerk, metHubwerk } from "./hubwerk";
import { meldOpgevolgd, neemHubwerk, zoekHubkaart } from "./hubwerk-opslag";
import { meldHubAanSchrijver, meldHubInGesprek, meldMeteen } from "./meteen-opslag";
import { meldtekst } from "./meteen";
import { pasKaartAan } from "./toewijzing-opslag";
import { citaatregel, spreektAanMetAntwoord, type Doel } from "./citaat";
import { antwoordOpVanBron, zoekDoelen } from "./citaat-opslag";
import { MAX_LEESPOGINGEN, STIL_SECONDEN, aangesproken, begintekst, beginpunten, gesprekstekst } from "./gezinschat";
import { alsRegel, bewaarHubregel, eerderBegonnen, geefTerug, lijstGezinschat, sluitAf, type Chatregel } from "./gezinschat-opslag";
import {
  MAX_BEELD_BYTES,
  MAX_MAILPOGINGEN,
  MAX_MAILS_PER_DAG,
  MAX_PDF_BYTES,
  afzenderVoor,
  brontekst,
  domeinVan,
  keurMail,
  kiesBijlagen,
  linksNaar,
  mailtekst,
  regelVoor,
  type Afzender,
} from "./mail-in";
import { gelezenVandaag, gezinsadressen, haalBijlage, haalBijlagen, haalMail, lijstAfzenders, lijstTeLezen, werkMailBij, zoekMail, type Mail } from "./mail-opslag";
import { rondeOp, uurInBelgie } from "./meldingen";
import { opPauze } from "./signalen";
import { dragerVan, weekbeeld } from "./week";
import { lijstPauzes, zetSignalenKlaar } from "./signalen-opslag";
import { lijstDragers, lijstPersonen, lijstTaken } from "./opslag";

/**
 * Van een bewaard bericht naar kaarten en een antwoord. Dit loopt na het
 * antwoord aan de browser, en opnieuw in de nachtelijke ronde voor wat toen
 * niet lukte.
 *
 * Alles wat de AI-dienst te zien krijgt, is opgehaald als de schrijver van
 * het bericht: wat van de ander "enkel voor mij" is, zit er nooit bij.
 */

export type Verwerkuitkomst = "verwerkt" | "geen_sleutel" | "bezet" | "niets" | "mislukt";

interface Bronrij {
  id: string;
  kanaal: string;
  van_persoon_id: string | null;
  tekst: string;
  zichtbaar: "gezin" | "eigenaar";
  staat: string;
  pogingen: number;
}

/** Bij elke kaart de namen van de dingen waar ze over gaat, voor zover de kijker die mag zien. */
async function metDingen(kaarten: Kaart[], dingen: Ding[]): Promise<Geheugenkaart[]> {
  if (kaarten.length === 0) return [];
  const { data, error } = await db()
    .from("gezin_verbanden")
    .select("kaart_id, naar_ding_id")
    .in(
      "kaart_id",
      kaarten.map((kaart) => kaart.id),
    );
  if (error) throw new Error(`De dingen van de kaarten lezen mislukt: ${error.message}`);
  const naam = new Map(dingen.map((ding) => [ding.id, ding.naam]));
  const perKaart = new Map<string, string[]>();
  for (const rij of data ?? []) {
    const gevonden = naam.get(rij.naar_ding_id as string);
    if (gevonden) perKaart.set(rij.kaart_id as string, [...(perKaart.get(rij.kaart_id as string) ?? []), gevonden]);
  }
  return kaarten.map((kaart) => ({ kaart, dingen: perKaart.get(kaart.id) ?? [] }));
}

function bericht(tekst: string, fotos: string[], pdfs: string[] = []): Berichtdeel[] {
  return [...pdfs.map((base64) => ({ soort: "document" as const, mediatype: "application/pdf" as const, base64 })), ...fotos.map((base64) => ({ soort: "beeld" as const, mediatype: "image/jpeg" as const, base64 })), { soort: "tekst" as const, tekst }];
}

/**
 * Welke kaarten meegaan met de vraag. Een klein geheugen gaat helemaal mee.
 * Bij een groot geheugen kiest de AI eerst uit de lijst van dingen waar het
 * bericht over gaat; de hub laadt dan die dingen met hun kaarten.
 */
async function kiesKaarten(kijker: string, alle: Kaart[], dingen: Ding[], inhoud: Inhoudsding[], tekst: string, fotos: string[]): Promise<Kaart[]> {
  if (alle.length <= KLEIN_GEHEUGEN) return alle;
  const antwoord = await vraagAi("lezen", {
    systeem: KIES_SYSTEEM,
    berichten: [{ rol: "gebruiker", delen: bericht(`De dingen die de hub kent:\n${inhoud.map((ding) => `- ${ding.naam}${ding.bijnamen.length > 0 ? ` (ook: ${ding.bijnamen.join(", ")})` : ""}`).join("\n")}\n\nHet bericht:\n${tekst || "(enkel foto's)"}`, fotos) }],
    vorm: KIESVORM,
    maxTokens: 2000,
  });
  const keuze = leesKeuze(haalJson(antwoord.tekst), inhoud);
  const gevonden = new Map<string, Kaart>();
  for (const naam of keuze.dingen) {
    const ding = dingen.find((kandidaat) => kandidaat.naam === naam);
    if (ding) for (const kaart of await lijstKaarten(kijker, { ding: ding.id })) gevonden.set(kaart.id, kaart);
  }
  for (const zoek of keuze.zoekwoorden) {
    for (const kaart of await lijstKaarten(kijker, { zoek })) gevonden.set(kaart.id, kaart);
  }
  return [...gevonden.values()].slice(0, 150);
}

/** De laatste beurten van het gesprek, voor een antwoord dat aansluit. Zonder het bericht dat nu verwerkt wordt. */
async function vorigeBeurten(persoonId: string, bronId: string): Promise<{ rol: "gebruiker" | "hub"; tekst: string }[]> {
  const regels = await lijstGesprek(persoonId, 12);
  return regels
    .filter((regel) => regel.bron.id !== bronId)
    .map((regel) => ({ rol: regel.rol, tekst: (regel.rol === "gebruiker" ? regel.bron.tekst : regel.tekst).trim().slice(0, 1500) }))
    .filter((beurt) => beurt.tekst)
    .slice(-6);
}

async function antwoordOp(context: Context, persoonId: string, bron: Bronrij, fotos: string[], uitkomst: Uitkomst): Promise<string> {
  const beurten = await vorigeBeurten(persoonId, bron.id);
  // Een gesprek begint bij de dienst altijd met een beurt van de gebruiker.
  while (beurten.length > 0 && beurten[0].rol === "hub") beurten.shift();
  const net = uitkomst.items.map((item) => item.gegevens.titel);
  const vraag = [
    geheugenblok(context),
    net.length > 0 ? `\nUit dit bericht net onthouden: ${net.join("; ")}. Herhaal dat niet: de hub toont het zelf.` : "",
    uitkomst.voorstel ? "\nDe hub toont zelf een voorstel om de afspraak te wijzigen, met een knop om te bevestigen. Zeg niet dat het al gewijzigd is." : "",
    `\nHet bericht van ${context.kijker.naam}:\n${bron.tekst || "(enkel foto's)"}`,
  ].join("");
  const antwoord = await vraagAi("chatten", {
    systeem: metNaam(CHAT_SYSTEEM, await leesHub()),
    berichten: [
      ...beurten.map((beurt) => ({ rol: beurt.rol, delen: [{ soort: "tekst" as const, tekst: beurt.tekst }] })),
      { rol: "gebruiker" as const, delen: bericht(vraag, fotos) },
    ],
    maxTokens: 4000,
  });
  return antwoord.tekst;
}

async function meldMislukt(bron: Bronrij, fout: unknown): Promise<void> {
  const zin = fout instanceof AiFout ? fout.message : fout instanceof Error && /afgesproken vorm|AI-dienst/.test(fout.message) ? fout.message : "Het verwerken liep mis.";
  if (!(fout instanceof AiFout)) console.error("Gezin: een bericht verwerken mislukt:", fout instanceof Error ? fout.message : fout);
  // De poging is al geteld toen ze begon.
  const op = bron.pogingen + 1 >= MAX_POGINGEN;
  const { error } = await db()
    .from("gezin_bronnen")
    .update({ gestart_op: null, laatste_fout: zin.slice(0, 300), ...(op ? { staat: "mislukt" } : {}) })
    .eq("id", bron.id)
    .eq("staat", "te_verwerken");
  if (error) console.error("Gezin: de mislukte verwerking noteren mislukt:", error.message);
}

/** Verwerkt één bericht uit de chat. Gooit nooit: wat misgaat, staat daarna bij het bericht. */
/**
 * Een botsing meteen horen: botst een afspraak die net bijkwam met een andere
 * van dezelfde persoon, of met een blok waarin die persoon bezet is? Vaste
 * code, geen AI. `spreker` is wie het zei (leeg in de gezinschat); met
 * `enkelGedeeld` tellen enkel kaarten mee die het hele gezin ziet. Gaat er
 * iets mis, dan is er gewoon geen melding.
 */
async function zoekBotsingen(kijker: string, nummers: string[], spreker: string, personen: Persoon[], dragers: Drager[], dag: string, enkelGedeeld: boolean): Promise<string[]> {
  if (nummers.length === 0) return [];
  try {
    let alle = await lijstKaarten(kijker);
    if (enkelGedeeld) {
      const prive = await priveKaarten(alle);
      alle = alle.filter((kaart) => !prive.has(kaart.id));
    }
    const nieuw = alle.filter((kaart) => nummers.includes(kaart.id) && kaart.soort === "gebeurtenis" && kaart.wanneer && kaart.wanneer >= dag && kaart.tijdstip);
    if (nieuw.length === 0) return [];
    const voorWie = (kaart: Kaart, op: string) => {
      const drager = dragerVan(kaart, op, dragers, personen);
      // Wat de assistent draagt, kan met niemands agenda botsen.
      return drager.samen || kaart.draagt_soort === "hub" ? "" : drager.naam;
    };
    const bezet = new Map<string, Awaited<ReturnType<typeof bezetVan>>>();
    for (const kaart of nieuw) {
      const wie = voorWie(kaart, kaart.wanneer!) || spreker;
      const persoon = personen.find((kandidaat) => kandidaat.naam === wie);
      if (!persoon) continue;
      const blokken = await bezetVan(persoon.id, kaart.wanneer!, kaart.wanneer!);
      bezet.set(wie, [...(bezet.get(wie) ?? []), ...blokken]);
    }
    return vindBotsingen(nieuw, alle, voorWie, spreker, bezet, dag);
  } catch (fout) {
    console.error("Gezin: botsingen zoeken mislukt:", fout instanceof Error ? fout.message : fout);
    return [];
  }
}

export async function verwerkBron(bronId: string, opties: { metKaarten?: string[] } = {}): Promise<Verwerkuitkomst> {
  let bron: Bronrij | null = null;
  try {
    const { data, error } = await db().from("gezin_bronnen").select("id, kanaal, van_persoon_id, tekst, zichtbaar, staat, pogingen").eq("id", bronId).maybeSingle();
    if (error) throw new Error(error.message);
    bron = data as Bronrij | null;
    if (!bron || bron.kanaal !== "chat" || bron.staat !== "te_verwerken" || !bron.van_persoon_id) return "niets";

    // Zonder sleutel wacht het bericht gewoon: er gaat geen poging verloren.
    const lezen = (await lijstInstellingen()).find((instelling) => instelling.werk === "lezen")!;
    if (!(await heeftSleutel(lezen.dienst))) return "geen_sleutel";

    const genomen = await db().rpc("gezin_neem_bron", { p_bron: bronId });
    if (genomen.error) throw new Error(genomen.error.message);
    if (genomen.data !== true) return "bezet";
  } catch (fout) {
    console.error("Gezin: een bericht nemen om te verwerken mislukt:", fout instanceof Error ? fout.message : fout);
    return "mislukt";
  }

  try {
    const kijker = bron.van_persoon_id!;
    const dag = vandaag();
    const [personen, taken, dragers, dingen, alle, fotos] = await Promise.all([
      lijstPersonen(),
      lijstTaken(),
      lijstDragers(),
      lijstDingen(kijker),
      lijstKaarten(kijker),
      leesFotosVanBron(bron.id),
    ]);
    const persoon = personen.find((kandidaat) => kandidaat.id === kijker);
    if (!persoon) throw new Error("De schrijver van het bericht is geen gezinslid meer.");
    if (!bron.tekst.trim() && fotos.length === 0) throw new Error("Het bericht is leeg.");

    const inhoud: Inhoudsding[] = dingen.map((ding) => ({ naam: ding.naam, soort: ding.soort, bijnamen: [...ding.bijnamen, ...ding.opgegaan] }));
    const gekozen = await kiesKaarten(kijker, alle, dingen, inhoud, bron.tekst, fotos);
    // Is dit een antwoord op een ander bericht, dan leest de assistent dat bericht kort mee, met de kaarten die er stonden.
    const doelId = await antwoordOpVanBron(kijker, bron.id).catch(() => null);
    const doel = doelId ? ((await zoekDoelen(kijker, [doelId]).catch(() => new Map<string, Doel>())).get(doelId) ?? null) : null;
    let citaat = "";
    if (doel) {
      const geciteerd = doel.kaarten.flatMap((id) => nieuwsteVan(alle, id) ?? []);
      // Een bericht dat het gezin ziet, sleept nooit een kaart mee die enkel van de schrijver is; de eigen privé-berichten mogen dat wel.
      const priveGeciteerd = await priveKaarten(geciteerd);
      for (const erbij of geciteerd) if ((bron.zichtbaar === "eigenaar" || !priveGeciteerd.has(erbij.id)) && !gekozen.some((kaart) => kaart.id === erbij.id)) gekozen.push(erbij);
      const wie = doel.rol === "hub" ? (await leesHub()).De : (personen.find((kandidaat) => kandidaat.id === doel.persoon_id)?.naam ?? "iemand");
      citaat = `\n\nDit bericht ${citaatregel(wie, doel.tekst || geciteerd.map((kaart) => kaart.titel).join("; ") || "een bericht")}. Dat stuk is enkel achtergrond: onthoud er niets uit.`;
    }
    // Gaat het bericht over een bepaalde kaart (een verbetering vanop haar pagina), dan gaat die zeker mee.
    for (const id of opties.metKaarten ?? []) {
      const erbij = alle.find((kaart) => kaart.id === id);
      if (erbij && !gekozen.some((kaart) => kaart.id === id)) gekozen.push(erbij);
    }
    for (const erbij of opvolgkaarten(alle)) if (!gekozen.some((kaart) => kaart.id === erbij.id)) gekozen.push(erbij);
    const context: Context = {
      vandaag: dag,
      kijker: persoon,
      personen,
      taken,
      dragers,
      dingen: inhoud,
      kaarten: await metDingen(gekozen, dingen),
      heeftTekst: bron.tekst.trim() !== "",
      fotos: fotos.length,
      brontekst: bron.tekst,
    };

    const gelezen = await vraagAi("lezen", {
      systeem: LEES_SYSTEEM,
      berichten: [{ rol: "gebruiker", delen: bericht(`${geheugenblok(context)}${citaat}\n\nHet bericht van ${persoon.naam}:\n${bron.tekst || "(enkel foto's)"}`, fotos) }],
      vorm: LEESVORM,
    });
    const uitkomst = leesUitkomst(haalJson(gelezen.tekst), context);
    if (typeof uitkomst === "string") throw new Error(uitkomst);

    // "Enkel voor mij" hangt aan het hele bericht. Een verbetering erft wat de oude kaart was:
    // - is het bericht privé, dan vervangt het geen gedeelde kaart (het wordt een eigen, privé kaart);
    // - vervangt het iets dat privé was, dan wordt het hele bericht privé. Nooit omgekeerd.
    const doelen = gekozen.filter((kaart) => uitkomst.items.some((item) => item.vervangt === kaart.id));
    const priveDoelen = await priveKaarten(doelen);
    let prive = bron.zichtbaar === "eigenaar" || uitkomst.enkelVoorMij;
    if (!prive && priveDoelen.size > 0) prive = true;
    const kaarten = uitkomst.items.map((item) => ({
      kaart: { ...(prive ? zonderHubAlsPrive(item.gegevens, kijker) : item.gegevens), zekerheid: item.zekerheid, staat: item.staat, citaat: item.citaat },
      dingen: item.dingen,
      vervangt: item.vervangt && (!prive || priveDoelen.has(item.vervangt)) ? item.vervangt : null,
    }));

    const bewaard = await db().rpc("gezin_verwerk_bron", { p_bron: bron.id, p_prive: prive, p_kaarten: kaarten, p_vandaag: dag });
    if (bewaard.error) throw new Error(bewaard.error.code === "P0001" ? bewaard.error.message : `Bewaren mislukt: ${bewaard.error.message}`);
    const nummers = (bewaard.data ?? []) as string[];
    // Wat morgen al te doen is, moet niet op de nachtelijke ronde wachten.
    if (nummers.length > 0) await zetSignalenKlaar();

    const bewijs: Bewijs = {
      kaarten: nummers.map((id, index) => ({ id, wat: kaarten[index]?.vervangt ? "bijgewerkt" : "nieuw" })),
      dubbels: uitkomst.dubbels,
      vergeten: uitkomst.vergeten,
      voorstel: uitkomst.voorstel ? { ...uitkomst.voorstel, staat: "open" } : null,
      botsingen: await zoekBotsingen(kijker, nummers, persoon.naam, personen, dragers, dag, false),
    };

    // Vanaf hier is alles bewaard: een antwoord dat niet lukt, maakt dat niet ongedaan.
    let tekst = "";
    if (uitkomst.vraag) {
      tekst = await antwoordOp(context, kijker, bron, fotos, uitkomst).catch((fout) => {
        if (!(fout instanceof AiFout)) console.error("Gezin: antwoorden in de chat mislukt:", fout instanceof Error ? fout.message : fout);
        return nummers.length > 0 || bewijs.voorstel ? "" : "Ik heb je bericht bewaard, maar kon er nu niet op antwoorden. Probeer het straks nog eens.";
      });
    }
    await bewaarAntwoord(kijker, bron.id, tekst, bewijs);
    await meldOpgevolgd(uitkomst.opgevolgd, { gedeeld: !prive, eigenaar: kijker, soort: "bericht" });
    await zoekNieuweVragenUit(nummers);
    // Enkel de schrijver hoort hiervan, en enkel als het gesprek intussen dicht is.
    await meldHubAanSchrijver((await leesHub()).De, kijker, { antwoord: tekst, botsingen: bewijs.botsingen, voorstel: Boolean(bewijs.voorstel) });
    return "verwerkt";
  } catch (fout) {
    await meldMislukt(bron, fout);
    return "mislukt";
  }
}

export interface Hernomen {
  wachtend: number;
  verwerkt: number;
  mislukt: number;
}

/** De nachtelijke ronde: probeert opnieuw wat nog niet verwerkt is. Stopt meteen als de sleutel ontbreekt. */
export async function herneemBerichten(): Promise<Hernomen> {
  const wachtend = await lijstTeVerwerken(MAX_POGINGEN);
  const verslag: Hernomen = { wachtend: wachtend.length, verwerkt: 0, mislukt: 0 };
  for (const id of wachtend) {
    const uitkomst = await verwerkBron(id);
    if (uitkomst === "geen_sleutel") break;
    if (uitkomst === "verwerkt") verslag.verwerkt += 1;
    if (uitkomst === "mislukt") verslag.mislukt += 1;
  }
  return verslag;
}

/* ------------------------------------------------------------------ */
/* Wat de assistent zelf draagt                                        */
/* ------------------------------------------------------------------ */

/** De kaart met dit nummer zoals ze nu is: wie intussen verbeterd is, wordt haar opvolger. */
function nieuwsteVan(kaarten: Kaart[], id: string): Kaart | null {
  let nu = kaarten.find((kaart) => kaart.id === id) ?? null;
  for (let stap = 0; nu?.opgevolgd_door && stap < 50; stap += 1) {
    const volgende = kaarten.find((kaart) => kaart.id === nu!.opgevolgd_door);
    if (!volgende) break;
    nu = volgende;
  }
  return nu;
}

/** De kaarten die de assistent opvolgt: die gaan altijd mee naar de AI, zodat ze kan zeggen of er nieuws over is. */
function opvolgkaarten(kaarten: Kaart[]): Kaart[] {
  return kaarten.filter((kaart) => {
    const hubwerk = kaart.draagt_soort === "hub" && kaart.staat === "actief" && !kaart.opgevolgd_door ? leesHubwerk(kaart.kenmerken) : null;
    return hubwerk?.werk === "opvolgen" && hubwerk.staat === "open";
  });
}

/**
 * In een bericht dat enkel voor de schrijver is, draagt de assistent enkel
 * een herinnering aan die schrijver zelf. Al de rest zou in het gezinsgesprek
 * komen, en daar hoort het niet: dan draagt niemand de kaart.
 */
function zonderHubAlsPrive<T extends { draagt_soort: Kaart["draagt_soort"]; draagt_persoon_id: string | null; kenmerken?: Record<string, unknown> }>(gegevens: T, schrijver: string): T {
  if (gegevens.draagt_soort !== "hub") return gegevens;
  const hubwerk = leesHubwerk(gegevens.kenmerken);
  if (hubwerk?.werk === "herinneren" && hubwerk.voor === schrijver) return gegevens;
  return { ...gegevens, draagt_soort: null, draagt_persoon_id: null, kenmerken: metHubwerk(gegevens.kenmerken, null) };
}

/** Wat er net bijkwam en wat de assistent moet uitzoeken, zoekt hij meteen uit. */
async function zoekNieuweVragenUit(nummers: string[]): Promise<void> {
  for (const id of nummers) {
    const rij = await zoekHubkaart(id).catch(() => null);
    if (rij?.hubwerk.werk === "opzoeken") await laatHubOpzoeken(id);
  }
}

const OPZOEK_SYSTEEM = `${CHAT_SYSTEEM}
- Iemand uit het gezin gaf je iets om uit te zoeken. Antwoord in een paar zinnen met wat je weet uit het geheugen van het gezin. Weet je het niet, zeg dat dan gewoon: verzin niets.`;

/**
 * De assistent zoekt uit wat op een kaart staat die hij kreeg, in wat het
 * gezin hem vertelde, en zet het antwoord in het gesprek. Lukt het niet (geen
 * AI-dienst, een fout), dan zegt hij dat en draagt niemand de kaart nog: zo
 * blijft ze niet ongemerkt bij hem liggen.
 */
export async function laatHubOpzoeken(kaartId: string): Promise<void> {
  const rij = await zoekHubkaart(kaartId).catch(() => null);
  if (!rij || rij.hubwerk.werk !== "opzoeken" || rij.prive) return;
  const { kaart, hubwerk } = rij;
  const personen = await lijstPersonen();
  const hub = await leesHub();
  const vrager = personen.find((persoon) => persoon.id === hubwerk.voor) ?? personen.find((persoon) => persoon.id === hubwerk.door);
  if (!vrager) return;
  try {
    const [taken, dragers, alleDingen, alleKaarten] = await Promise.all([lijstTaken(), lijstDragers(), lijstDingen(vrager.id), lijstKaarten(vrager.id)]);
    const prive = await priveKaarten(alleKaarten);
    const dingen = alleDingen.filter((ding) => !ding.prive);
    const inhoud: Inhoudsding[] = dingen.map((ding) => ({ naam: ding.naam, soort: ding.soort, bijnamen: [...ding.bijnamen, ...ding.opgegaan] }));
    const vraag = [kaart.titel, kaart.tekst].filter(Boolean).join(". ");
    const gekozen = (await kiesKaarten(vrager.id, alleKaarten.filter((ander) => !prive.has(ander.id) && ander.id !== kaart.id), dingen, inhoud, vraag, [])).filter((ander) => !prive.has(ander.id));
    const context: Context = { vandaag: vandaag(), kijker: vrager, personen, taken, dragers, dingen: inhoud, kaarten: await metDingen(gekozen, dingen), heeftTekst: true, fotos: 0 };
    const antwoord = (
      await vraagAi("chatten", {
        systeem: metNaam(OPZOEK_SYSTEEM, hub),
        berichten: [{ rol: "gebruiker", delen: bericht(`${geheugenblok(context)}\n\n${vrager.naam} vraagt je dit uit te zoeken:\n${vraag}`, []) }],
        maxTokens: 1500,
      })
    ).tekst.trim();
    if (!antwoord) throw new Error("De AI-dienst gaf een leeg antwoord.");
    if (!(await neemHubwerk(kaart, hubwerk, { ...hubwerk, staat: "klaar" }))) return;
    const regel = await bewaarHubregel({ soort: "antwoord", tekst: `Uitgezocht voor ${vrager.naam}, “${kaart.titel}”:\n${antwoord}`, gegevens: {}, bronId: null });
    await meldMeteen(vrager.id, "eigen", meldtekst.eigen(hub.De, antwoord), { id: regel });
  } catch (fout) {
    if (!(fout instanceof AiFout)) console.error("Gezin: iets uitzoeken mislukt:", fout instanceof Error ? fout.message : fout);
    // Eerlijk zijn over wat niet lukt: de kaart gaat terug, met de vraag wie ze neemt.
    try {
      const door = personen.find((persoon) => persoon.id === hubwerk.door) ?? vrager;
      const nieuw = await pasKaartAan(door, kaart, { draagt: "" }, `${hub.De} kon dit niet uitzoeken.`);
      await bewaarHubregel({
        soort: "antwoord",
        tekst: `${hub.De} kon “${kaart.titel}” nu niet uitzoeken. Wie neemt het?`,
        gegevens: { punten: [{ kaart_id: nieuw, dag: kaart.wanneer ?? vandaag(), soort: "niemand", titel: kaart.titel }] },
        bronId: null,
      });
    } catch (tweede) {
      console.error("Gezin: een kaart teruggeven die de assistent niet kon afwerken mislukt:", tweede instanceof Error ? tweede.message : tweede);
    }
  }
}

/* ------------------------------------------------------------------ */
/* De gezinschat                                                       */
/* ------------------------------------------------------------------ */

const GEZINSCHAT_SYSTEEM = `${CHAT_SYSTEEM}
- Je zit in de gezinschat, waar de volwassenen van het gezin met elkaar praten. Je antwoordt enkel op wat aan jou gevraagd is ("hub, …"), in een paar zinnen, en je mengt je niet in de rest.`;

/**
 * Heeft de assistent een eigen naam, dan weet hij dat: hij noemt zichzelf zo,
 * en "hub, …" in zijn opdracht wordt de naam waarmee het gezin hem aanspreekt.
 */
function metNaam(systeem: string, hub: Hub): string {
  if (!hub.naam) return systeem;
  return `${noem(systeem, hub)}\n- Het gezin noemt je ${hub.naam}. Noem jezelf zo, en zeg nooit "de hub".`;
}

export type Gezinschatuitkomst = "verwerkt" | "geen_sleutel" | "niets" | "mislukt";

/**
 * Leest wat nieuw is in de gezinschat, in één keer. Loopt om de paar minuten
 * en doet niets zolang het gesprek nog bezig is; met `meteen` leest de hub
 * direct, omdat iemand haar aansprak.
 *
 * De hub krijgt enkel mee wat het hele gezin ziet: kaarten en dingen "enkel
 * voor mij" zitten er nooit bij, van niemand. Ze zegt enkel iets terug als ze
 * iets onthield, of als ze aangesproken werd.
 */
export async function verwerkGezinschat(meteen = false, stilSeconden: number = STIL_SECONDEN): Promise<Gezinschatuitkomst> {
  let regels: Chatregel[] = [];
  try {
    const lezen = (await lijstInstellingen()).find((instelling) => instelling.werk === "lezen")!;
    if (!(await heeftSleutel(lezen.dienst))) return "geen_sleutel";
    const genomen = await db().rpc("gezin_neem_gezinschat", { p_stil_seconden: meteen ? 0 : stilSeconden });
    if (genomen.error) throw new Error(genomen.error.message);
    regels = ((genomen.data ?? []) as Parameters<typeof alsRegel>[0][]).map(alsRegel).sort((a, b) => a.created_at.localeCompare(b.created_at));
    if (regels.length === 0) return "niets";
  } catch (fout) {
    console.error("Gezin: de gezinschat nemen om te lezen mislukt:", fout instanceof Error ? fout.message : fout);
    return "mislukt";
  }

  const ids = regels.map((regel) => regel.id);
  let bronId: string | null = null;
  try {
    const dag = vandaag();
    const personen = await lijstPersonen();
    const kijker = personen.find((persoon) => persoon.id === regels[regels.length - 1].persoon_id);
    if (!kijker) throw new Error("De schrijver van het bericht is geen gezinslid meer.");
    // Waarop geantwoord is: enkel uit het gezinsgesprek zelf, dus nooit iets dat van één iemand is.
    const doelen = await zoekDoelen(null, regels.map((regel) => regel.antwoord_op)).catch(() => new Map<string, Doel>());
    const [taken, dragers, alleDingen, alleKaarten] = await Promise.all([lijstTaken(), lijstDragers(), lijstDingen(kijker.id), lijstKaarten(kijker.id)]);
    const hubnaam = (await leesHub()).De;
    // De kaarten uit een ballon waarop geantwoord is, zoals ze nu zijn en enkel als het gezin ze ziet.
    const geciteerd = new Map<string, Kaart[]>();
    for (const doel of doelen.values()) {
      const kaarten = doel.kaarten.flatMap((id) => nieuwsteVan(alleKaarten, id) ?? []);
      const prive = await priveKaarten(kaarten);
      geciteerd.set(doel.id, kaarten.filter((kaart) => !prive.has(kaart.id)));
    }
    const citaten = new Map(
      [...doelen.values()].map((doel) => {
        const wie = doel.rol === "hub" ? hubnaam : (personen.find((persoon) => persoon.id === doel.persoon_id)?.naam ?? "iemand");
        return [doel.id, citaatregel(wie, doel.tekst || (geciteerd.get(doel.id) ?? []).map((kaart) => kaart.titel).join("; ") || "een bericht")] as const;
      }),
    );
    const tekst = gesprekstekst(regels, personen, citaten).slice(0, 20000);
    if (!tekst) {
      await sluitAf(ids, null);
      return "niets";
    }

    // Enkel wat het hele gezin ziet.
    const dingen = alleDingen.filter((ding) => !ding.prive);
    const zonderPrive = async (kaarten: Kaart[]) => {
      const prive = await priveKaarten(kaarten);
      return kaarten.filter((kaart) => !prive.has(kaart.id));
    };
    const inhoud: Inhoudsding[] = dingen.map((ding) => ({ naam: ding.naam, soort: ding.soort, bijnamen: [...ding.bijnamen, ...ding.opgegaan] }));
    const gekozen = await zonderPrive(await kiesKaarten(kijker.id, await zonderPrive(alleKaarten), dingen, inhoud, tekst, []));
    // De kaarten uit een ballon waarop geantwoord is, gaan zeker mee: "zet mij erop" gaat over die kaart.
    for (const erbij of await zonderPrive([...opvolgkaarten(alleKaarten), ...[...geciteerd.values()].flat()])) if (!gekozen.some((kaart) => kaart.id === erbij.id)) gekozen.push(erbij);
    const context: Context = { vandaag: dag, kijker, personen, taken, dragers, dingen: inhoud, kaarten: await metDingen(gekozen, dingen), heeftTekst: true, fotos: 0, gesprek: true, brontekst: tekst };

    const gelezen = await vraagAi("lezen", {
      systeem: LEES_SYSTEEM,
      berichten: [{ rol: "gebruiker", delen: bericht(`${geheugenblok(context)}\n\nHet stuk uit de gezinschat:\n${tekst}`, []) }],
      vorm: LEESVORM,
    });
    const uitkomst = leesUitkomst(haalJson(gelezen.tekst), context);
    if (typeof uitkomst === "string") throw new Error(uitkomst);

    let nummers: string[] = [];
    const kaarten = uitkomst.items.map((item) => ({
      kaart: { ...item.gegevens, zekerheid: item.zekerheid, staat: item.staat, citaat: item.citaat },
      dingen: item.dingen,
      vervangt: item.vervangt,
    }));
    if (kaarten.length > 0) {
      const bron = await db()
        .from("gezin_bronnen")
        .insert({ kanaal: "gezinschat", van_persoon_id: kijker.id, tekst, vertrouwen: "zelf_gezegd", zichtbaar: "gezin", soort: "invoer" })
        .select("id")
        .single();
      if (bron.error) throw new Error(`Bewaren mislukt: ${bron.error.message}`);
      bronId = bron.data.id as string;
      const bewaard = await db().rpc("gezin_verwerk_bron", { p_bron: bronId, p_prive: false, p_kaarten: kaarten, p_vandaag: dag });
      if (bewaard.error) {
        await db().from("gezin_bronnen").delete().eq("id", bronId);
        bronId = null;
        throw new Error(`Bewaren mislukt: ${bewaard.error.message}`);
      }
      nummers = (bewaard.data ?? []) as string[];
      if (nummers.length > 0) await zetSignalenKlaar();
    }

    const bewijs: Bewijs = {
      kaarten: nummers.map((id, index) => ({ id, wat: kaarten[index]?.vervangt ? "bijgewerkt" : "nieuw" })),
      dubbels: [],
      vergeten: uitkomst.vergeten,
      voorstel: uitkomst.voorstel ? { ...uitkomst.voorstel, staat: "open" } : null,
      botsingen: await zoekBotsingen(kijker.id, nummers, "", personen, dragers, dag, true),
    };

    await meldOpgevolgd(uitkomst.opgevolgd, { gedeeld: true, eigenaar: null, soort: "bericht" });
    await zoekNieuweVragenUit(nummers);

    // Vanaf hier is alles bewaard: een antwoord dat niet lukt, maakt dat niet ongedaan.
    let antwoord = "";
    const hub = await leesHub();
    if (regels.some((regel) => aangesproken(regel.tekst, hub.roep) || spreektAanMetAntwoord(regel.antwoord_op ? (doelen.get(regel.antwoord_op) ?? null) : null))) {
      const eerder = (await lijstGezinschat(30)).filter((regel) => !ids.includes(regel.id) && regel.tekst.trim()).slice(-10);
      const naam = (id: string | null) => personen.find((persoon) => persoon.id === id)?.naam ?? hub.De;
      antwoord = await vraagAi("chatten", {
        systeem: metNaam(GEZINSCHAT_SYSTEEM, hub),
        berichten: [
          {
            rol: "gebruiker",
            delen: bericht(
              [
                geheugenblok(context),
                nummers.length > 0 ? `\nUit dit stuk net onthouden: ${kaarten.map((kaart) => kaart.kaart.titel).join("; ")}. Herhaal dat niet: de hub toont het zelf.` : "",
                bewijs.voorstel ? "\nDe hub toont zelf een voorstel om de afspraak te wijzigen, met een knop om te bevestigen. Zeg niet dat het al gewijzigd is." : "",
                eerder.length > 0 ? `\nWat eerder gezegd is:\n${eerder.map((regel) => `${naam(regel.persoon_id)}: ${hernoem(regel.tekst.trim().slice(0, 600), hub)}`).join("\n")}` : "",
                `\nHet stuk waar je nu op antwoordt:\n${tekst}`,
              ].join(""),
              [],
            ),
          },
        ],
        maxTokens: 2000,
      })
        .then((gekregen) => gekregen.tekst)
        .catch((fout) => {
          if (!(fout instanceof AiFout)) console.error("Gezin: antwoorden in de gezinschat mislukt:", fout instanceof Error ? fout.message : fout);
          return "Ik kon daar nu niet op antwoorden. Vraag het straks nog eens.";
        });
    }

    if (antwoord || bewijs.kaarten.length > 0 || bewijs.vergeten.length > 0 || bewijs.voorstel) {
      const regelId = await bewaarHubregel({ soort: "antwoord", tekst: antwoord, gegevens: bewijs, bronId });
      await sluitAf(ids, bronId);
      const schrijvers = regels.map((regel) => regel.persoon_id).filter((id): id is string => Boolean(id));
      await meldHubInGesprek(hub.De, schrijvers, { antwoord, botsingen: bewijs.botsingen, voorstel: Boolean(bewijs.voorstel), id: regelId });
      return "verwerkt";
    }
    await sluitAf(ids, bronId);
    return "verwerkt";
  } catch (fout) {
    if (!(fout instanceof AiFout)) console.error("Gezin: de gezinschat lezen mislukt:", fout instanceof Error ? fout.message : fout);
    // Staan de kaarten er al, dan is het gelezen: niet opnieuw, anders komen ze dubbel.
    if (bronId) await sluitAf(ids, bronId).catch(() => geefTerug(ids, true));
    else await geefTerug(ids, Math.max(...regels.map((regel) => regel.pogingen)) >= MAX_LEESPOGINGEN);
    return "mislukt";
  }
}

/**
 * De hub begint zelf in de gezinschat: hoogstens één keer per dag, 's
 * ochtends, en enkel over iets dat de komende week niemand draagt of dat
 * botst. Vaste regels en vaste zinnen, zonder AI. Tijdens een pauze voor het
 * hele gezin zwijgt ze.
 */
export async function laatHubBeginnen(nu: Date = new Date()): Promise<number> {
  if (rondeOp(uurInBelgie(nu)) !== "ochtend") return 0;
  const dag = vandaag(nu);
  const [personen, pauzes, eerder] = await Promise.all([lijstPersonen(), lijstPauzes(), eerderBegonnen(nu)]);
  if (eerder.vandaag || opPauze(pauzes, null, dag)) return 0;
  const volwassene = personen.find((persoon) => persoon.soort === "volwassene");
  if (!volwassene) return 0;
  const alle = await lijstKaarten(volwassene.id);
  const prive = await priveKaarten(alle);
  const dragers = await lijstDragers();
  const dagen = weekbeeld(
    alle.filter((kaart) => !prive.has(kaart.id) && !(kaart.taak_id && opPauze(pauzes, kaart.taak_id, dag))),
    dag,
    dragers,
    personen,
    (await leesHub()).De,
  );
  const punten = beginpunten(dagen, eerder.gevraagd);
  if (punten.length === 0) return 0;
  await bewaarHubregel({ soort: "begin", tekst: begintekst(punten, dag), gegevens: { punten }, bronId: null });
  return punten.length;
}

/* ------------------------------------------------------------------ */
/* Mail                                                                */
/* ------------------------------------------------------------------ */

export type Mailuitkomst = "verwerkt" | "wacht" | "geen_sleutel" | "vol" | "bezet" | "niets" | "mislukt";

async function meldMailMislukt(mail: Mail, fout: unknown): Promise<void> {
  const zin = fout instanceof AiFout || fout instanceof Error ? fout.message : "Het lezen liep mis.";
  if (!(fout instanceof AiFout)) console.error("Gezin: een mail lezen mislukt:", fout instanceof Error ? fout.message : fout);
  // De poging is al geteld toen ze begon.
  const op = mail.pogingen + 1 >= MAX_MAILPOGINGEN;
  await werkMailBij(mail.id, { gestart_op: null, laatste_fout: zin.slice(0, 300), ...(op ? { staat: "mislukt" } : {}) }, ["te_lezen"]).catch((gevangen) =>
    console.error("Gezin: de mislukte mail noteren mislukt:", gevangen instanceof Error ? gevangen.message : gevangen),
  );
}

/** Een foto uit een mail, verkleind en rechtgezet zoals elke foto die de hub leest. Wordt niet bewaard. */
async function alsFoto(bytes: Uint8Array): Promise<string | null> {
  try {
    const { default: sharp } = await import("sharp");
    return (await sharp(bytes, { limitInputPixels: 60_000_000 }).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer()).toString("base64");
  } catch {
    return null;
  }
}

/**
 * Maakt van een meldingsmail een kaart "te doen" met een knop naar het bericht
 * op de site van de afzender. De tekst van de mail wordt niet bewaard en gaat
 * niet naar de AI-dienst: de hub neemt enkel het onderwerp en de link. Komt er
 * dezelfde dag nog een melding van dezelfde afzender en is de vorige nog niet
 * afgevinkt, dan komt ze op dezelfde kaart.
 */
async function maakMelding(mail: Mail, inhoud: { tekst: string | null; html: string | null }, regel: Afzender | null): Promise<string> {
  const dag = vandaag();
  const domein = domeinVan(mail.van).slice(1);
  const afzender = (mail.van_naam || domein).replace(/\s+/g, " ").trim().slice(0, 60);
  const onderwerp = (mail.onderwerp || "Nieuw bericht").replace(/\s+/g, " ").trim().slice(0, 200);
  const [link] = linksNaar(inhoud, [regel?.site ?? "", domein].filter(Boolean));
  const nieuw: Kaartlink[] = link ? [{ tekst: onderwerp, url: link }] : [];

  // De kaart van vandaag van dezelfde afzender, als die nog open staat.
  const { data: bestaand, error } = await db().from("gezin_kaarten").select("id, tekst, kenmerken").eq("wanneer", dag).eq("soort", "te_doen").is("opgevolgd_door", null).is("geldig_tot", null).eq("kenmerken->>melding", domein).limit(1).maybeSingle();
  if (error) throw new Error(`De meldingen van vandaag lezen mislukt: ${error.message}`);
  let vervangt: string | null = null;
  let onderwerpen = [onderwerp];
  let links = nieuw;
  if (bestaand) {
    const gedaan = await db().from("gezin_signalen").select("id", { count: "exact", head: true }).eq("kaart_id", bestaand.id).eq("reactie", "gedaan");
    if (!gedaan.error && (gedaan.count ?? 0) === 0) {
      vervangt = bestaand.id as string;
      const eerder = (bestaand.kenmerken as { onderwerpen?: unknown } | null)?.onderwerpen;
      onderwerpen = [...(Array.isArray(eerder) ? eerder.filter((deel): deel is string => typeof deel === "string") : []), onderwerp].slice(-MAX_LINKS);
      links = [...leesLinks(bestaand.kenmerken), ...nieuw].slice(-MAX_LINKS);
    }
  }

  const bron = await db()
    .from("gezin_bronnen")
    .insert({ kanaal: "mail", van_persoon_id: null, afzender: mail.van.slice(0, 200), tekst: `Melding van ${afzender}: ${onderwerp}${link ? `\n${link}` : ""}`.slice(0, 2000), vertrouwen: "van_buiten", zichtbaar: "gezin", soort: vervangt ? "verbetering" : "invoer" })
    .select("id")
    .single();
  if (bron.error) throw new Error(`Bewaren mislukt: ${bron.error.message}`);
  const titel = onderwerpen.length === 1 ? `${afzender}: ${onderwerp}` : `${afzender}: ${onderwerpen.length} nieuwe berichten`;
  const { data, error: fout } = await db().rpc("gezin_schrijf_kaart", {
    p_bron: bron.data.id,
    p_kaart: { soort: "te_doen", titel: titel.slice(0, 200), tekst: onderwerpen.length === 1 ? "" : onderwerpen.join("\n"), kenmerken: { melding: domein, links, onderwerpen }, taak_id: regel?.taak_id ?? null, draagt_soort: null, draagt_persoon_id: null, wanneer: dag, tijdstip: null, herhaling: null, vervalt_op: null, zekerheid: "gezegd", staat: "actief", citaat: onderwerp },
    p_dingen: [],
    p_vervangt: vervangt,
    p_vandaag: dag,
  });
  if (fout) {
    await db().from("gezin_bronnen").delete().eq("id", bron.data.id);
    throw new Error(`Bewaren mislukt: ${fout.message}`);
  }
  await zetSignalenKlaar();
  return data as string;
}

/**
 * Leest één mail die binnenkwam. De tekst en de bijlagen worden bij Resend
 * opgehaald en gaan naar de AI-dienst; bewaard wordt enkel wat de hub eruit
 * onthoudt, met de tekst van de mail als bron. Een mail is van het hele
 * gezin: de AI krijgt enkel mee wat het hele gezin ziet, en een mail levert
 * nooit een voorkeur, een wijziging van de afspraak of iets om te vergeten op.
 * Gooit nooit.
 */
export async function verwerkMail(mailId: string): Promise<Mailuitkomst> {
  let mail: Mail | null = null;
  try {
    mail = await zoekMail(mailId);
    if (!mail || mail.staat !== "te_lezen") return "niets";
    // Een melding gaat niet naar de AI-dienst: daar is geen sleutel en geen dagplafond voor nodig.
    const enkelMelding = !mail.reden && regelVoor(mail.van, await lijstAfzenders()) === "melding" && !(await gezinsadressen()).some((persoon) => persoon.adres === mail!.van);
    if (!enkelMelding) {
      const lezen = (await lijstInstellingen()).find((instelling) => instelling.werk === "lezen")!;
      if (!(await heeftSleutel(lezen.dienst))) return "geen_sleutel";
      // Een stortvloed aan mail mag de rekening van de AI-dienst niet doen oplopen: de rest wacht tot morgen.
      if ((await gelezenVandaag()) >= MAX_MAILS_PER_DAG) return "vol";
    }
    const genomen = await db().rpc("gezin_neem_mail", { p_mail: mailId });
    if (genomen.error) throw new Error(genomen.error.message);
    if (genomen.data !== true) return "bezet";
  } catch (fout) {
    console.error("Gezin: een mail nemen om te lezen mislukt:", fout instanceof Error ? fout.message : fout);
    return "mislukt";
  }

  let bronId: string | null = null;
  try {
    const inhoud = await haalMail(mail.resend_id);
    let doorgestuurdDoor = mail.van_persoon_id;
    // Koos een gezinslid zelf om deze mail te lezen, dan is de keuring voorbij.
    if (!mail.reden) {
      const keuring = keurMail(mail.van, inhoud.echtheid, await gezinsadressen(), await lijstAfzenders());
      if (keuring.wat === "weg") {
        await werkMailBij(mail.id, { staat: "weg", gestart_op: null });
        return "niets";
      }
      if (keuring.wat === "wacht") {
        await werkMailBij(mail.id, { staat: "wacht", reden: keuring.reden, van_persoon_id: null, gestart_op: null, pogingen: 0 });
        return "wacht";
      }
      if (keuring.wat === "melding") {
        const kaartId = await maakMelding(mail, inhoud, afzenderVoor(mail.van, await lijstAfzenders()));
        await werkMailBij(mail.id, { staat: "verwerkt", bron_id: null, van_persoon_id: null, gegevens: { ...LEEG_BEWIJS, kaarten: [{ id: kaartId, wat: "nieuw" }], overgeslagen: 0, melding: true }, gestart_op: null, laatste_fout: null });
        return "verwerkt";
      }
      doorgestuurdDoor = keuring.persoonId;
    }

    const tekst = mailtekst(inhoud);
    const gekozenBijlagen = mail.bijlagen > 0 ? kiesBijlagen(await haalBijlagen(mail.resend_id)) : { pdfs: [], beelden: [], overgeslagen: 0 };
    let overgeslagen = gekozenBijlagen.overgeslagen;
    const pdfs: string[] = [];
    for (const pdf of gekozenBijlagen.pdfs) {
      const bytes = await haalBijlage(pdf, MAX_PDF_BYTES).catch(() => null);
      // Een pdf begint met "%PDF"; al de rest is iets anders met die naam.
      if (bytes && Buffer.from(bytes.subarray(0, 4)).toString("latin1") === "%PDF") pdfs.push(Buffer.from(bytes).toString("base64"));
      else overgeslagen += 1;
    }
    const fotos: string[] = [];
    for (const beeld of gekozenBijlagen.beelden) {
      const bytes = await haalBijlage(beeld, MAX_BEELD_BYTES).catch(() => null);
      const foto = bytes ? await alsFoto(bytes) : null;
      if (foto) fotos.push(foto);
      else overgeslagen += 1;
    }
    if (!tekst && pdfs.length === 0 && fotos.length === 0) throw new Error("In de mail stond niets dat de hub kan lezen.");

    const dag = vandaag();
    const personen = await lijstPersonen();
    const kijker = personen.find((persoon) => persoon.id === doorgestuurdDoor) ?? personen.find((persoon) => persoon.soort === "volwassene");
    if (!kijker) throw new Error("Er is geen gezinslid om de mail voor te lezen.");
    const door = doorgestuurdDoor ? (personen.find((persoon) => persoon.id === doorgestuurdDoor)?.naam ?? null) : null;

    const [taken, dragers, alleDingen, alleKaarten] = await Promise.all([lijstTaken(), lijstDragers(), lijstDingen(kijker.id), lijstKaarten(kijker.id)]);
    // Enkel wat het hele gezin ziet.
    const dingen = alleDingen.filter((ding) => !ding.prive);
    const zonderPrive = async (kaarten: Kaart[]) => {
      const prive = await priveKaarten(kaarten);
      return kaarten.filter((kaart) => !prive.has(kaart.id));
    };
    const heleTekst = brontekst({ onderwerp: mail.onderwerp, van: mail.van, vanNaam: mail.van_naam }, tekst);
    const inhoudsdingen: Inhoudsding[] = dingen.map((ding) => ({ naam: ding.naam, soort: ding.soort, bijnamen: [...ding.bijnamen, ...ding.opgegaan] }));
    const gekozen = await zonderPrive(await kiesKaarten(kijker.id, await zonderPrive(alleKaarten), dingen, inhoudsdingen, heleTekst, []));
    const context: Context = {
      vandaag: dag,
      kijker,
      personen,
      taken,
      dragers,
      dingen: inhoudsdingen,
      kaarten: await metDingen(gekozen, dingen),
      heeftTekst: true,
      fotos: fotos.length + pdfs.length,
      mail: { van: mail.van_naam ? `${mail.van_naam} (${mail.van})` : mail.van, door },
    };

    const gelezen = await vraagAi("lezen", {
      systeem: LEES_SYSTEEM,
      berichten: [{ rol: "gebruiker", delen: bericht(`${geheugenblok(context)}\n\nDe mail:\n${heleTekst}`, fotos, pdfs) }],
      vorm: LEESVORM,
    });
    const uitkomst = leesUitkomst(haalJson(gelezen.tekst), context);
    // Een nieuwsbrief waar niets in staat, is geen fout.
    const items = typeof uitkomst === "string" ? null : uitkomst.items.filter((item) => item.gegevens.soort !== "voorkeur");
    if (items === null && !/niets bruikbaars/.test(uitkomst as string)) throw new Error(uitkomst as string);

    if (typeof uitkomst !== "string") await meldOpgevolgd(uitkomst.opgevolgd, { gedeeld: true, eigenaar: null, soort: "mail" });

    const kaarten = (items ?? []).map((item) => ({
      kaart: { ...item.gegevens, zekerheid: item.zekerheid, staat: item.staat, citaat: item.citaat },
      dingen: item.dingen,
      vervangt: item.vervangt,
    }));
    let nummers: string[] = [];
    if (kaarten.length > 0) {
      const bron = await db()
        .from("gezin_bronnen")
        .insert({ kanaal: "mail", van_persoon_id: doorgestuurdDoor, afzender: mail.van.slice(0, 200), tekst: heleTekst.slice(0, 20000), vertrouwen: doorgestuurdDoor ? "doorgestuurd" : "van_buiten", zichtbaar: "gezin", soort: "invoer" })
        .select("id")
        .single();
      if (bron.error) throw new Error(`Bewaren mislukt: ${bron.error.message}`);
      bronId = bron.data.id as string;
      const bewaard = await db().rpc("gezin_verwerk_bron", { p_bron: bronId, p_prive: false, p_kaarten: kaarten, p_vandaag: dag });
      if (bewaard.error) {
        await db().from("gezin_bronnen").delete().eq("id", bronId);
        bronId = null;
        throw new Error(bewaard.error.code === "P0001" ? bewaard.error.message : `Bewaren mislukt: ${bewaard.error.message}`);
      }
      nummers = (bewaard.data ?? []) as string[];
      if (nummers.length > 0) await zetSignalenKlaar();
    }

    const bewijs: Bewijs = {
      kaarten: nummers.map((id, index) => ({ id, wat: kaarten[index]?.vervangt ? "bijgewerkt" : "nieuw" })),
      dubbels: typeof uitkomst === "string" ? [] : uitkomst.dubbels,
      vergeten: [],
      voorstel: null,
      botsingen: [],
    };
    await werkMailBij(mail.id, { staat: "verwerkt", bron_id: bronId, van_persoon_id: doorgestuurdDoor, gegevens: { ...bewijs, overgeslagen }, gestart_op: null, laatste_fout: null });
    return "verwerkt";
  } catch (fout) {
    // Staan de kaarten er al, dan is de mail gelezen: niet opnieuw, anders komen ze dubbel.
    if (bronId) {
      await werkMailBij(mail.id, { staat: "verwerkt", bron_id: bronId, gestart_op: null }).catch(() => undefined);
      return "verwerkt";
    }
    await meldMailMislukt(mail, fout);
    return "mislukt";
  }
}

/** De nachtelijke ronde: leest de mails die nog wachten op de hub. Stopt als de sleutel ontbreekt of de dag vol is. */
export async function herneemMail(): Promise<Hernomen> {
  const wachtend = await lijstTeLezen();
  const verslag: Hernomen = { wachtend: wachtend.length, verwerkt: 0, mislukt: 0 };
  for (const id of wachtend) {
    const uitkomst = await verwerkMail(id);
    if (uitkomst === "geen_sleutel" || uitkomst === "vol") break;
    if (uitkomst === "verwerkt") verslag.verwerkt += 1;
    if (uitkomst === "mislukt") verslag.mislukt += 1;
  }
  return verslag;
}
