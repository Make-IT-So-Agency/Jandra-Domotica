import "server-only";

import { lijstHuizen } from "@/lib/bouw/huizen";
import { eindeVan, intervalTekst } from "@/lib/bouw/nazorg";
import { lijstGaranties, lijstOnderhoud } from "@/lib/bouw/nazorg-opslag";
import { plusMaanden } from "@/lib/bouw/kalender";
import { langMoment } from "@/lib/opvang/keuzemenu";
import { kinderen as opvangkinderen, slotsVanaf } from "@/lib/opvang/opslag";
import { db } from "@/lib/supabase";

import { vandaag } from "./afspraak";
import { BRONNAMEN, MEELEESBRONNEN, planMeelezen, uitOpvang, uitWoning, type Gewenst, type Meeleesbron, type Meeleesrij } from "./meelezen";
import { lijstTaken } from "./opslag";
import { plus } from "./signalen";
import { zetSignalenKlaar } from "./signalen-opslag";

const boodschap = (fout: unknown) => (fout instanceof Error ? fout.message : String(fout));

/** Hoe een bron ingesteld is, en hoe haar laatste ronde liep. */
export interface Bronstand {
  bron: Meeleesbron;
  aan: boolean;
  huis_id: number | null;
  gelopen_op: string | null;
  fout: string | null;
  /** Hoeveel kaarten de hub nu uit deze bron bijhoudt. */
  kaarten: number;
}

export async function lijstBronnen(): Promise<Bronstand[]> {
  const [standen, rijen] = await Promise.all([db().from("gezin_meeleesbronnen").select("bron, aan, huis_id, gelopen_op, fout"), db().from("gezin_meelezen").select("sleutel, kaart_id").limit(5000)]);
  if (standen.error) throw new Error(`De bronnen lezen mislukt: ${standen.error.message}`);
  if (rijen.error) throw new Error(`Wat meegelezen is lezen mislukt: ${rijen.error.message}`);
  const perBron = new Map((standen.data ?? []).map((rij) => [rij.bron as Meeleesbron, rij]));
  return MEELEESBRONNEN.map((bron) => {
    const stand = perBron.get(bron);
    return {
      bron,
      aan: stand?.aan === true,
      huis_id: stand?.huis_id === null || stand?.huis_id === undefined ? null : Number(stand.huis_id),
      gelopen_op: (stand?.gelopen_op as string | null) ?? null,
      fout: (stand?.fout as string | null) ?? null,
      kaarten: (rijen.data ?? []).filter((rij) => (rij.sleutel as string).startsWith(`${bron}:`) && rij.kaart_id).length,
    };
  });
}

/** Zet een bron aan of uit. Bij het woningdossier hoort een huis. */
export async function zetBron(bron: Meeleesbron, wat: { aan: boolean; huisId?: number | null; door: string }): Promise<void> {
  if (bron === "woning" && wat.aan) {
    const huizen = await lijstHuizen();
    if (!wat.huisId || !huizen.some((huis) => huis.id === wat.huisId)) throw new Error("Kies het huis waarvan de hub het woningdossier mag meelezen.");
  }
  const { error } = await db()
    .from("gezin_meeleesbronnen")
    .upsert({ bron, aan: wat.aan, huis_id: bron === "woning" ? (wat.huisId ?? null) : null, door_persoon_id: wat.door, fout: null, updated_at: new Date().toISOString() }, { onConflict: "bron" });
  if (error) throw new Error(`De bron instellen mislukt: ${error.message}`);
}

/** Wat een bron nu zegt. Leeg als ze uit staat. */
async function gewenstVan(stand: Bronstand, dag: string): Promise<Gewenst[]> {
  if (!stand.aan) return [];
  if (stand.bron === "opvang") {
    const [kinderen, slots] = await Promise.all([opvangkinderen(), slotsVanaf(dag.slice(0, 7))]);
    const naam = new Map(kinderen.map((kind) => [kind.id, kind.naam]));
    return uitOpvang(
      slots.flatMap((slot) => (naam.has(slot.kind_id) ? [{ kind: naam.get(slot.kind_id)!, datum: slot.datum, moment: langMoment(slot.moment), locatie: slot.locatie ?? "", staat: slot.staat }] : [])),
      dag,
    );
  }
  if (!stand.huis_id) return [];
  const huis = (await lijstHuizen({ ookGearchiveerd: true })).find((kandidaat) => kandidaat.id === stand.huis_id);
  if (!huis) return [];
  const [onderhoud, garanties] = await Promise.all([lijstOnderhoud(huis.id), lijstGaranties(huis.id)]);
  return uitWoning(
    huis.naam,
    onderhoud.map((rij) => ({ id: rij.id, wat: rij.wat, hoeVaak: intervalTekst(rij.interval_maanden), volgende: rij.laatst_gedaan ? plusMaanden(rij.laatst_gedaan, rij.interval_maanden) : null, opmerking: rij.opmerking })),
    garanties.map((rij) => ({ id: rij.id, wat: rij.wat, einde: eindeVan(rij), opmerking: rij.opmerking })),
    dag,
  );
}

/** De nieuwste versie van een kaart, of null als ze gewist is. */
async function nieuwste(kaartId: string): Promise<{ id: string; wanneer: string | null; geldig_tot: string | null } | null> {
  let id = kaartId;
  for (let stap = 0; stap < 50; stap += 1) {
    const { data, error } = await db().from("gezin_kaarten").select("id, wanneer, geldig_tot, opgevolgd_door").eq("id", id).maybeSingle();
    if (error) throw new Error(`De kaart lezen mislukt: ${error.message}`);
    if (!data) return null;
    if (!data.opgevolgd_door) return { id: data.id as string, wanneer: (data.wanneer as string | null) ?? null, geldig_tot: (data.geldig_tot as string | null) ?? null };
    id = data.opgevolgd_door as string;
  }
  return null;
}

async function schrijf(gewenst: Gewenst, taakId: string | null, vervangt: string | null, dag: string): Promise<string> {
  const bron = await db()
    .from("gezin_bronnen")
    .insert({ kanaal: "meelezen", van_persoon_id: null, afzender: BRONNAMEN[gewenst.bron].afzender, tekst: gewenst.zin.slice(0, 20000), vertrouwen: "van_buiten", zichtbaar: "gezin", soort: vervangt ? "verbetering" : "invoer" })
    .select("id")
    .single();
  if (bron.error) throw new Error(`Bewaren mislukt: ${bron.error.message}`);
  const { data, error } = await db().rpc("gezin_schrijf_kaart", {
    p_bron: bron.data.id,
    p_kaart: { soort: gewenst.soort, titel: gewenst.titel, tekst: gewenst.tekst, taak_id: taakId, draagt_soort: null, draagt_persoon_id: null, wanneer: gewenst.wanneer, tijdstip: null, herhaling: null, vervalt_op: gewenst.vervalt_op, zekerheid: "gezegd", staat: "actief", citaat: gewenst.zin.slice(0, 1000) },
    p_dingen: gewenst.dingen,
    p_vervangt: vervangt,
    p_vandaag: dag,
  });
  if (error) {
    await db().from("gezin_bronnen").delete().eq("id", bron.data.id);
    throw new Error(`Bewaren mislukt: ${error.message}`);
  }
  return data as string;
}

export interface Meeleesverslag {
  bron: Meeleesbron;
  nieuw: number;
  gewijzigd: number;
  weg: number;
  rest: number;
  fout: string | null;
}

/**
 * Leest mee uit één bron en zet het geheugen gelijk: een nieuwe kaart voor wat
 * erbij kwam, een nieuwe versie voor wat wijzigde (de oude blijft bewaard),
 * en een einde voor wat de bron niet meer zegt en nog niet voorbij is. Wie
 * een meegelezen kaart wiste, krijgt ze niet terug tot de bron wijzigt.
 * Gooit nooit: wat misgaat, staat daarna bij de bron.
 */
async function leesBron(stand: Bronstand): Promise<Meeleesverslag> {
  const verslag: Meeleesverslag = { bron: stand.bron, nieuw: 0, gewijzigd: 0, weg: 0, rest: 0, fout: null };
  try {
    const dag = vandaag();
    const [gewenst, bestaand, taken] = await Promise.all([gewenstVan(stand, dag), db().from("gezin_meelezen").select("sleutel, kaart_id, afdruk").like("sleutel", `${stand.bron}:%`).limit(5000), lijstTaken()]);
    if (bestaand.error) throw new Error(`Wat meegelezen is lezen mislukt: ${bestaand.error.message}`);
    const plan = planMeelezen(stand.bron, gewenst, (bestaand.data ?? []) as Meeleesrij[]);
    verslag.rest = plan.rest;
    const taakVoor = (stuk: string) => taken.find((taak) => taak.actief && taak.naam.toLowerCase().includes(stuk))?.id ?? null;
    const noteer = async (sleutel: string, kaartId: string | null, afdruk: string) => {
      const { error } = await db().from("gezin_meelezen").upsert({ sleutel, kaart_id: kaartId, afdruk, updated_at: new Date().toISOString() }, { onConflict: "sleutel" });
      if (error) throw new Error(`Noteren wat meegelezen is mislukt: ${error.message}`);
    };

    for (const { gewenst: nu, rij } of plan.gewijzigd) {
      const kaart = rij.kaart_id ? await nieuwste(rij.kaart_id) : null;
      // Gewist of door iemand afgesloten: de bron wijzigde, dus het is opnieuw iets om te weten.
      const vervangt = kaart && (!kaart.geldig_tot || kaart.geldig_tot >= dag) ? kaart.id : null;
      await noteer(nu.sleutel, await schrijf(nu, taakVoor(nu.taak), vervangt, dag), nu.afdruk);
      verslag.gewijzigd += 1;
    }
    for (const nu of plan.nieuw) {
      await noteer(nu.sleutel, await schrijf(nu, taakVoor(nu.taak), null, dag), nu.afdruk);
      verslag.nieuw += 1;
    }
    for (const rij of plan.weg) {
      const kaart = rij.kaart_id ? await nieuwste(rij.kaart_id) : null;
      // Wat al voorbij is, blijft zoals het was; wat nog moest komen, krijgt een einde.
      if (kaart && (!kaart.geldig_tot || kaart.geldig_tot >= dag) && (!kaart.wanneer || kaart.wanneer >= dag)) {
        const { error } = await db().from("gezin_kaarten").update({ geldig_tot: plus(dag, -1) }).eq("id", kaart.id).is("opgevolgd_door", null);
        if (error) throw new Error(`Een kaart afsluiten mislukt: ${error.message}`);
        verslag.weg += 1;
      }
      const { error } = await db().from("gezin_meelezen").delete().eq("sleutel", rij.sleutel);
      if (error) throw new Error(`Vergeten wat meegelezen was mislukt: ${error.message}`);
    }
  } catch (fout) {
    verslag.fout = boodschap(fout).slice(0, 300);
    console.error(`Gezin: meelezen uit ${stand.bron} mislukt:`, verslag.fout);
  }
  const { error } = await db().from("gezin_meeleesbronnen").update({ gelopen_op: new Date().toISOString(), fout: verslag.fout }).eq("bron", stand.bron);
  if (error) console.error("Gezin: het verslag van het meelezen bewaren mislukt:", error.message);
  return verslag;
}

/**
 * De ronde van het meelezen: elke bron, de ene na de andere. Een bron die uit
 * staat, wordt ook gelezen: dan zegt ze niets meer, en wat nog moest komen
 * krijgt een einde. Loopt elke nacht en na het aan- of uitzetten.
 */
export async function leesMee(enkel?: Meeleesbron): Promise<Meeleesverslag[]> {
  const bronnen = (await lijstBronnen()).filter((stand) => !enkel || stand.bron === enkel);
  const verslagen: Meeleesverslag[] = [];
  for (const stand of bronnen) {
    // Een bron die nooit aan stond en niets bijhoudt, hoeft niet gelezen te worden.
    if (!stand.aan && stand.kaarten === 0 && !stand.gelopen_op) continue;
    verslagen.push(await leesBron(stand));
  }
  if (verslagen.some((verslag) => verslag.nieuw + verslag.gewijzigd > 0)) {
    await zetSignalenKlaar().catch((fout) => console.error("Gezin: signalen klaarzetten na het meelezen mislukt:", boodschap(fout)));
  }
  return verslagen;
}
