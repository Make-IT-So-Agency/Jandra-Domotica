import "server-only";

import { db } from "@/lib/supabase";

import { vandaag } from "./afspraak";
import { heeftSleutel, vraagAi } from "./ai/dienst";
import { lijstInstellingen } from "./ai/opslag";
import { AiFout, type Berichtdeel } from "./ai/soorten";
import {
  CHAT_SYSTEEM,
  KIES_SYSTEEM,
  KIESVORM,
  KLEIN_GEHEUGEN,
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
import { leesFotosVanBron } from "./bijlagen-opslag";
import type { Ding, Kaart } from "./geheugen";
import { lijstDingen, lijstKaarten, priveKaarten } from "./geheugen-opslag";
import { bewaarAntwoord, lijstGesprek, lijstTeVerwerken } from "./gesprek-opslag";
import { zetSignalenKlaar } from "./signalen-opslag";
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

function bericht(tekst: string, fotos: string[]): Berichtdeel[] {
  return [...fotos.map((base64) => ({ soort: "beeld" as const, mediatype: "image/jpeg" as const, base64 })), { soort: "tekst" as const, tekst }];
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
    systeem: CHAT_SYSTEEM,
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
export async function verwerkBron(bronId: string): Promise<Verwerkuitkomst> {
  let bron: Bronrij | null = null;
  try {
    const { data, error } = await db().from("gezin_bronnen").select("id, kanaal, van_persoon_id, tekst, zichtbaar, staat, pogingen").eq("id", bronId).maybeSingle();
    if (error) throw new Error(error.message);
    bron = data as Bronrij | null;
    if (!bron || bron.kanaal !== "chat" || bron.staat !== "te_verwerken" || !bron.van_persoon_id) return "niets";

    // Zonder sleutel wacht het bericht gewoon: er gaat geen poging verloren.
    const lezen = (await lijstInstellingen()).find((instelling) => instelling.werk === "lezen")!;
    if (!heeftSleutel(lezen.dienst)) return "geen_sleutel";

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
    };

    const gelezen = await vraagAi("lezen", {
      systeem: LEES_SYSTEEM,
      berichten: [{ rol: "gebruiker", delen: bericht(`${geheugenblok(context)}\n\nHet bericht van ${persoon.naam}:\n${bron.tekst || "(enkel foto's)"}`, fotos) }],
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
      kaart: { ...item.gegevens, zekerheid: item.zekerheid, staat: item.staat, citaat: item.citaat },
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
