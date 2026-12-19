import "server-only";

import { db } from "@/lib/supabase";

import { vandaag } from "./afspraak";
import { koppelBijlagen, ruimLosseBijlagenOp } from "./bijlagen-opslag";
import { isNummer, metVooraf, type Bron, type Ding, type Kaart, type Kaartgegevens, type Kaartsoort, type Verband } from "./geheugen";

/**
 * Lezen en schrijven van het geheugen. Elke functie krijgt de kijker mee: het
 * nummer van de persoon die kijkt. Lezen loopt langs de databankfuncties
 * gezin_kaarten_voor en gezin_dingen_voor, die niets teruggeven wat van de
 * ander "enkel voor mij" is. Schrijven op een kaart of ding begint met ze op
 * die manier op te halen: wat je niet mag zien, kan je ook niet wijzigen.
 */

const BRONVELDEN = "id, kanaal, van_persoon_id, afzender, tekst, vertrouwen, zichtbaar, soort, staat, created_at";

/** Een fout van de databank in een gewone zin; onze eigen weigeringen (P0001) komen letterlijk door. */
function zin(fout: { code?: string; message: string }, anders: string): Error {
  return new Error(fout.code === "P0001" ? fout.message : `${anders}: ${fout.message}`);
}

export interface Kaartfilter {
  zoek?: string;
  soort?: Kaartsoort;
  ding?: string;
  ookVoorbij?: boolean;
}

export async function lijstKaarten(kijker: string, filter: Kaartfilter = {}): Promise<Kaart[]> {
  const { data, error } = await db().rpc("gezin_kaarten_voor", {
    p_kijker: kijker,
    p_vandaag: vandaag(),
    p_zoek: filter.zoek?.trim() || null,
    p_soort: filter.soort ?? null,
    p_ding: filter.ding ?? null,
    p_kaart: null,
    p_ook_voorbij: filter.ookVoorbij ?? false,
    p_max: 200,
  });
  if (error) throw zin(error, "Het geheugen lezen mislukt");
  return (data ?? []) as Kaart[];
}

/** Welke van deze kaarten "enkel voor mij" zijn: de nummers van de kaarten met een privé-bron. */
export async function priveKaarten(kaarten: Kaart[]): Promise<Set<string>> {
  const bronnen = [...new Set(kaarten.map((kaart) => kaart.bron_id))];
  if (bronnen.length === 0) return new Set();
  const { data, error } = await db().from("gezin_bronnen").select("id").in("id", bronnen).eq("zichtbaar", "eigenaar");
  if (error) throw zin(error, "Het geheugen lezen mislukt");
  const prive = new Set((data ?? []).map((rij) => rij.id as string));
  return new Set(kaarten.filter((kaart) => prive.has(kaart.bron_id)).map((kaart) => kaart.id));
}

/** Eén kaart, of null als ze niet bestaat of niet voor deze kijker is. */
export async function zoekKaart(kijker: string, id: string): Promise<Kaart | null> {
  if (!isNummer(id)) return null;
  const { data, error } = await db().rpc("gezin_kaarten_voor", {
    p_kijker: kijker,
    p_vandaag: vandaag(),
    p_zoek: null,
    p_soort: null,
    p_ding: null,
    p_kaart: id,
    p_ook_voorbij: true,
    p_max: 1,
  });
  if (error) throw zin(error, "De kaart lezen mislukt");
  return ((data ?? []) as Kaart[])[0] ?? null;
}

/** De versie van een kaart die nu geldt: volgt wie haar opvolgde. Null als de kaart niet (meer) te zien is. */
export async function zoekNieuwsteKaart(kijker: string, id: string): Promise<Kaart | null> {
  let kaart = await zoekKaart(kijker, id);
  for (let stap = 0; kaart?.opgevolgd_door && stap < 50; stap += 1) {
    const volgende = await zoekKaart(kijker, kaart.opgevolgd_door);
    if (!volgende) break;
    kaart = volgende;
  }
  return kaart;
}

/** De vorige versies van een kaart, de recentste eerst. Ze delen de zichtbaarheid van de kaart zelf. */
export async function vorigeVersies(kijker: string, kaart: Kaart): Promise<Kaart[]> {
  const versies: Kaart[] = [];
  let huidige = kaart.id;
  for (let stap = 0; stap < 50; stap += 1) {
    const { data, error } = await db().from("gezin_kaarten").select("id").eq("opgevolgd_door", huidige).limit(1);
    if (error) throw zin(error, "De vorige versies lezen mislukt");
    const vorige = data?.[0]?.id as string | undefined;
    if (!vorige) break;
    const versie = await zoekKaart(kijker, vorige);
    if (!versie) break;
    versies.push(versie);
    huidige = vorige;
  }
  return versies;
}

/**
 * De versie net vóór elk van deze kaarten, voor wie ze mag zien: om te tonen
 * wat er bij een verbetering veranderde. Geeft per kaart haar voorganger; een
 * kaart zonder voorganger staat er niet in.
 */
export async function voorgangers(kijker: string, ids: string[]): Promise<Map<string, Kaart>> {
  const geldig = [...new Set(ids.filter(isNummer))];
  const uit = new Map<string, Kaart>();
  if (geldig.length === 0) return uit;
  const { data, error } = await db().from("gezin_kaarten").select("id, opgevolgd_door").in("opgevolgd_door", geldig);
  if (error) throw zin(error, "De vorige versies lezen mislukt");
  for (const rij of (data ?? []) as { id: string; opgevolgd_door: string }[]) {
    const oud = await zoekKaart(kijker, rij.id);
    if (oud) uit.set(rij.opgevolgd_door, oud);
  }
  return uit;
}

/** De bron van een kaart die de kijker mag zien. */
export async function bronVan(kijker: string, kaart: Kaart): Promise<Bron | null> {
  const { data, error } = await db().from("gezin_bronnen").select(BRONVELDEN).eq("id", kaart.bron_id).maybeSingle();
  if (error) throw zin(error, "De bron lezen mislukt");
  const bron = data as Bron | null;
  if (!bron || (bron.zichtbaar === "eigenaar" && bron.van_persoon_id !== kijker)) return null;
  return bron;
}

export async function lijstDingen(kijker: string, zoek?: string): Promise<Ding[]> {
  const { data, error } = await db().rpc("gezin_dingen_voor", {
    p_kijker: kijker,
    p_vandaag: vandaag(),
    p_zoek: zoek?.trim() || null,
    p_ding: null,
  });
  if (error) throw zin(error, "De dingen lezen mislukt");
  return (data ?? []) as Ding[];
}

/** Eén ding, ook als het in een ander opging; null als het niet bestaat of niet voor deze kijker is. */
export async function zoekDing(kijker: string, id: string): Promise<Ding | null> {
  if (!isNummer(id)) return null;
  const { data, error } = await db().rpc("gezin_dingen_voor", { p_kijker: kijker, p_vandaag: vandaag(), p_zoek: null, p_ding: id });
  if (error) throw zin(error, "Het ding lezen mislukt");
  return ((data ?? []) as Ding[])[0] ?? null;
}

/** De dingen die in dit ding opgingen, om ze weer los te kunnen maken. */
export async function opgeganeDingen(kijker: string, dingId: string): Promise<Ding[]> {
  const { data, error } = await db().from("gezin_dingen").select("id").eq("samengevoegd_met", dingId);
  if (error) throw zin(error, "De samengevoegde dingen lezen mislukt");
  const dingen = await Promise.all((data ?? []).map((rij) => zoekDing(kijker, rij.id as string)));
  return dingen.filter((ding): ding is Ding => ding !== null).sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
}

/** De dingen waar een kaart over gaat, voor zover de kijker ze mag zien. */
export async function dingenVanKaart(kijker: string, kaartId: string): Promise<Ding[]> {
  const { data, error } = await db().from("gezin_verbanden").select("naar_ding_id").eq("kaart_id", kaartId);
  if (error) throw zin(error, "De dingen van de kaart lezen mislukt");
  const dingen = await Promise.all((data ?? []).map((rij) => zoekDing(kijker, rij.naar_ding_id as string)));
  return dingen.filter((ding): ding is Ding => ding !== null).sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
}

async function maakBron(kijker: string, tekst: string, prive: boolean, soort: Bron["soort"], kanaal: "geheugen" | "agenda" = "geheugen"): Promise<string> {
  const { data, error } = await db()
    .from("gezin_bronnen")
    .insert({ kanaal, van_persoon_id: kijker, tekst, vertrouwen: "zelf_gezegd", zichtbaar: prive ? "eigenaar" : "gezin", soort })
    .select("id")
    .single();
  if (error) throw zin(error, "Bewaren mislukt");
  return data.id as string;
}

async function schrijfKaart(bronId: string, gegevens: Kaartgegevens, citaat: string, dingen: string[], vervangt: string | null): Promise<string> {
  const { data, error } = await db().rpc("gezin_schrijf_kaart", {
    p_bron: bronId,
    p_kaart: { ...gegevens, zekerheid: "gezegd", staat: "actief", citaat: citaat.slice(0, 1000) },
    p_dingen: dingen,
    p_vervangt: vervangt,
    p_vandaag: vandaag(),
  });
  if (error) {
    // Zonder kaart heeft de bron geen zin: ze gaat weer weg.
    await db().from("gezin_bronnen").delete().eq("id", bronId);
    throw zin(error, "Bewaren mislukt");
  }
  return data as string;
}

/**
 * Wat je zelf ingeeft op de pagina Geheugen: één bron met één kaart, en de
 * foto's die je erbij oplaadde. Geeft het nummer van de kaart en hoeveel
 * foto's eraan hangen.
 */
export async function voegKaartToe(
  kijker: string,
  wat: { zin: string; prive: boolean; gegevens: Kaartgegevens; dingen: string[]; bijlagen?: string[]; kanaal?: "geheugen" | "agenda" },
): Promise<{ id: string; fotos: number }> {
  const bron = await maakBron(kijker, wat.zin, wat.prive, "invoer", wat.kanaal);
  const id = await schrijfKaart(bron, wat.gegevens, wat.zin, wat.dingen, null);
  // De kaart staat er al: een foto die niet wil, mag het bewaren niet ongedaan maken.
  const fotos = await koppelBijlagen(kijker, bron, wat.bijlagen ?? []).catch((fout) => {
    console.error("Gezin: foto's aan een bron hangen mislukt", fout instanceof Error ? fout.message : fout);
    return 0;
  });
  return { id, fotos };
}

/**
 * Verbetert een kaart: de oude blijft bestaan en wordt afgesloten, de nieuwe
 * neemt het over. De verbetering is zelf een bron, zichtbaar voor wie de
 * kaart zag.
 */
export async function verbeterKaart(kijker: string, kaartId: string, wat: { zin: string; gegevens: Kaartgegevens; dingen: string[]; kanaal?: "geheugen" | "agenda" }): Promise<string> {
  const kaart = await zoekKaart(kijker, kaartId);
  if (!kaart) throw new Error("Die kaart bestaat niet meer.");
  const bron = await maakBron(kijker, wat.zin, false, "verbetering", wat.kanaal);
  // Wie rijdt en wat mee moet, blijft staan als de verbetering er niets over zegt.
  const gegevens = wat.gegevens.kenmerken === undefined ? { ...wat.gegevens, kenmerken: kaart.kenmerken ?? {} } : { ...wat.gegevens, kenmerken: metVooraf(wat.gegevens.kenmerken, kaart.kenmerken) };
  // Draagt de assistent de kaart niet (meer), dan hoort er ook niet bij wat hij ermee deed.
  const { hub: hubwerk, ...zonderHub } = (gegevens.kenmerken ?? {}) as Record<string, unknown>;
  const schoon = gegevens.draagt_soort === "hub" && hubwerk ? gegevens : gegevens.draagt_soort === "hub" ? { ...gegevens, draagt_soort: null } : { ...gegevens, kenmerken: zonderHub };
  return schrijfKaart(bron, schoon, wat.zin, wat.dingen, kaartId);
}

/** Wist een kaart echt, met haar vorige versies en de bronnen waar niets meer aan hangt. */
export async function wisKaart(kijker: string, kaartId: string): Promise<void> {
  let kaart = await zoekKaart(kijker, kaartId);
  if (!kaart) throw new Error("Die kaart bestaat niet meer.");
  // Wissen begint bij de nieuwste versie, zodat er geen losse eindjes blijven.
  for (let stap = 0; kaart.opgevolgd_door && stap < 50; stap += 1) {
    const volgende = await zoekKaart(kijker, kaart.opgevolgd_door);
    if (!volgende) break;
    kaart = volgende;
  }
  const { error } = await db().rpc("gezin_wis_kaart", { p_kaart: kaart.id });
  if (error) throw zin(error, "Wissen mislukt");
  // De foto's van een gewiste bron hangen nu los: hun bestanden gaan meteen mee weg.
  await ruimLosseBijlagenOp().catch((fout) => {
    console.error("Gezin: de foto's van een gewiste kaart opruimen mislukt", fout instanceof Error ? fout.message : fout);
  });
}

export async function zetKaartZichtbaar(kijker: string, kaartId: string, prive: boolean): Promise<void> {
  const kaart = await zoekKaart(kijker, kaartId);
  if (!kaart) throw new Error("Die kaart bestaat niet meer.");
  const { error } = await db().rpc("gezin_zet_kaart_zichtbaar", { p_kaart: kaartId, p_zichtbaar: prive ? "eigenaar" : "gezin", p_door: kijker });
  if (error) throw zin(error, "Wijzigen mislukt");
}

/** Koppelt een kaart aan een ding op naam; bestaat het ding nog niet, dan wordt het gemaakt. */
export async function koppelDing(kijker: string, kaartId: string, naam: string): Promise<void> {
  const kaart = await zoekKaart(kijker, kaartId);
  if (!kaart) throw new Error("Die kaart bestaat niet meer.");
  const bron = await bronVan(kijker, kaart);
  if (!bron) throw new Error("Die kaart bestaat niet meer.");
  const prive = bron.zichtbaar === "eigenaar";

  const gevonden = await db().rpc("gezin_zoek_ding", { p_naam: naam, p_eigenaar: prive ? bron.van_persoon_id : kijker });
  if (gevonden.error) throw zin(gevonden.error, "Koppelen mislukt");
  let dingId = gevonden.data as string | null;
  if (!dingId) {
    const nieuw = await db().from("gezin_dingen").insert({ naam, eigenaar_id: prive ? bron.van_persoon_id : null }).select("id").single();
    if (nieuw.error) throw zin(nieuw.error, "Het ding maken mislukt");
    dingId = nieuw.data.id as string;
  } else if (!prive) {
    // Een ding dat privé was en nu bij iets van het gezin hoort, is niet langer privé.
    const deel = await db().from("gezin_dingen").update({ eigenaar_id: null }).eq("id", dingId).not("eigenaar_id", "is", null);
    if (deel.error) throw zin(deel.error, "Koppelen mislukt");
  }
  const { error } = await db().from("gezin_verbanden").insert({ kaart_id: kaartId, naar_ding_id: dingId });
  // 23505: het verband bestond al, en dat is goed.
  if (error && error.code !== "23505") throw zin(error, "Koppelen mislukt");
}

export async function ontkoppelDing(kijker: string, kaartId: string, dingId: string): Promise<void> {
  const kaart = await zoekKaart(kijker, kaartId);
  if (!kaart || !isNummer(dingId)) throw new Error("Die kaart bestaat niet meer.");
  const { error } = await db().from("gezin_verbanden").delete().eq("kaart_id", kaartId).eq("naar_ding_id", dingId);
  if (error) throw zin(error, "Loskoppelen mislukt");
}

async function vereistDing(kijker: string, id: string): Promise<Ding> {
  const ding = await zoekDing(kijker, id);
  if (!ding) throw new Error("Dat ding bestaat niet meer.");
  return ding;
}

export async function wijzigDing(kijker: string, id: string, gegevens: { naam: string; soort: string | null }): Promise<void> {
  await vereistDing(kijker, id);
  const { error } = await db().from("gezin_dingen").update(gegevens).eq("id", id);
  if (error?.code === "23505") throw new Error(`Er bestaat al een ding met de naam ${gegevens.naam}. Voeg ze samen als het hetzelfde is.`);
  if (error) throw zin(error, "Bewaren mislukt");
}

export async function voegBijnaamToe(kijker: string, dingId: string, naam: string): Promise<void> {
  await vereistDing(kijker, dingId);
  const { error } = await db().from("gezin_bijnamen").insert({ ding_id: dingId, naam });
  if (error && error.code !== "23505") throw zin(error, "De bijnaam bewaren mislukt");
}

export async function wisBijnaam(kijker: string, dingId: string, naam: string): Promise<void> {
  await vereistDing(kijker, dingId);
  const { error } = await db().from("gezin_bijnamen").delete().eq("ding_id", dingId).ilike("naam", naam.replace(/[\\%_]/g, "\\$&"));
  if (error) throw zin(error, "De bijnaam wissen mislukt");
}

/** Laat een ding opgaan in een ander (doel), of maakt dat los met null. De regels staan in magSamenvoegen. */
export async function zetSamengevoegd(kijker: string, dingId: string, doelId: string | null): Promise<void> {
  await vereistDing(kijker, dingId);
  if (doelId) await vereistDing(kijker, doelId);
  const { error } = await db().from("gezin_dingen").update({ samengevoegd_met: doelId }).eq("id", dingId);
  if (error) throw zin(error, "Samenvoegen mislukt");
}

/** Een ding wissen kan enkel als er niets meer aan hangt dat de kijker niet ziet; de databank ruimt de verbanden op. */
export async function wisDing(kijker: string, dingId: string): Promise<void> {
  const ding = await vereistDing(kijker, dingId);
  const { count, error: telfout } = await db().from("gezin_verbanden").select("id", { count: "exact", head: true }).eq("naar_ding_id", dingId).not("kaart_id", "is", null);
  if (telfout) throw zin(telfout, "Wissen mislukt");
  if ((count ?? 0) > 0) throw new Error(`Er gaan nog kaarten over ${ding.naam}. Koppel ze eerst los, of voeg het ding samen met een ander.`);
  const { error } = await db().from("gezin_dingen").delete().eq("id", dingId);
  if (error) throw zin(error, "Wissen mislukt");
}

/** De verbanden van een ding met andere dingen, in beide richtingen, enkel met dingen die de kijker mag zien. */
export async function verbandenVan(kijker: string, dingId: string): Promise<{ verband: Verband; ander: Ding; richting: "naar" | "van" }[]> {
  const { data, error } = await db()
    .from("gezin_verbanden")
    .select("id, van_ding_id, naar_ding_id, soort, geldig_van, geldig_tot")
    .not("van_ding_id", "is", null)
    .or(`van_ding_id.eq.${dingId},naar_ding_id.eq.${dingId}`)
    .order("created_at");
  if (error) throw zin(error, "De verbanden lezen mislukt");
  const regels = await Promise.all(
    ((data ?? []) as Verband[]).map(async (verband) => {
      const richting = verband.van_ding_id === dingId ? ("naar" as const) : ("van" as const);
      const ander = await zoekDing(kijker, richting === "naar" ? verband.naar_ding_id : verband.van_ding_id);
      return ander ? { verband, ander, richting } : null;
    }),
  );
  return regels.filter((regel): regel is NonNullable<typeof regel> => regel !== null);
}

export async function voegVerbandToe(
  kijker: string,
  wat: { vanDingId: string; naarDingId: string; soort: string; geldigVan: string | null; geldigTot: string | null },
): Promise<void> {
  await vereistDing(kijker, wat.vanDingId);
  await vereistDing(kijker, wat.naarDingId);
  const { error } = await db()
    .from("gezin_verbanden")
    .insert({ van_ding_id: wat.vanDingId, naar_ding_id: wat.naarDingId, soort: wat.soort, geldig_van: wat.geldigVan, geldig_tot: wat.geldigTot });
  if (error) throw zin(error, "Het verband bewaren mislukt");
}

export async function wisVerband(kijker: string, dingId: string, verbandId: string): Promise<void> {
  await vereistDing(kijker, dingId);
  if (!isNummer(verbandId)) return;
  const { error } = await db().from("gezin_verbanden").delete().eq("id", verbandId).or(`van_ding_id.eq.${dingId},naar_ding_id.eq.${dingId}`);
  if (error) throw zin(error, "Het verband wissen mislukt");
}

/** Deze kaarten, voor zover de kijker ze mag zien; ook wat voorbij of verbeterd is. Wat gewist is, ontbreekt. */
export async function kaartenMetNummers(kijker: string, ids: string[]): Promise<Kaart[]> {
  const geldig = [...new Set(ids.filter(isNummer))];
  if (geldig.length === 0) return [];
  const { data, error } = await db()
    .rpc("gezin_kaarten_voor", { p_kijker: kijker, p_vandaag: vandaag(), p_zoek: null, p_soort: null, p_ding: null, p_kaart: null, p_ook_voorbij: true, p_max: 1000 })
    .in("id", geldig);
  if (error) throw zin(error, "Het geheugen lezen mislukt");
  return (data ?? []) as Kaart[];
}
