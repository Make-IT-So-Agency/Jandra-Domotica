import "server-only";

import { db } from "@/lib/supabase";

import { vandaag, type Persoon } from "./afspraak";
import { isNummer, type Kaart } from "./geheugen";
import { kaartenMetNummers } from "./geheugen-opslag";
import { lijstDragers, lijstPersonen } from "./opslag";
import { afvinksoort, isDagVanKaart, isVerlopen, naReactie, opPauze, pasPlafondToe, planSignalen, plus, staatOpVandaag, vinksleutel, voorWie, type Pauze, type Reactie, type Ronde, type Signaal, type Signaalkaart } from "./signalen";

/**
 * Lezen en schrijven van de signalen. Klaarzetten gebeurt als de hub zelf en
 * ziet dus alles; lezen gebeurt altijd voor één persoon, en de kaart bij een
 * signaal wordt opgehaald zoals die persoon ze mag zien.
 */

const VELDEN = "id, kaart_id, voor_persoon_id, soort, dag, tonen_vanaf, tekst, reactie, later_tot, created_at";

const sleutel = (rij: { kaart_id: string | null; voor_persoon_id: string; soort: string; dag: string }) => `${rij.kaart_id}|${rij.voor_persoon_id}|${rij.soort}|${rij.dag}`;

function stukken<T>(lijst: T[], grootte: number): T[][] {
  const uit: T[][] = [];
  for (let i = 0; i < lijst.length; i += grootte) uit.push(lijst.slice(i, i + grootte));
  return uit;
}

export async function lijstPauzes(): Promise<Pauze[]> {
  const { data, error } = await db().from("gezin_pauzes").select("id, taak_id, van, tot").or(`tot.is.null,tot.gte.${vandaag()}`).order("van");
  if (error) throw new Error(`De pauzes lezen mislukt: ${error.message}`);
  return (data ?? []) as Pauze[];
}

async function schrijfRonde(ronde: Omit<Ronde, "gelopen_op">): Promise<void> {
  const { error } = await db().from("gezin_signalen_ronde").upsert({ id: true, gelopen_op: new Date().toISOString(), ...ronde }, { onConflict: "id" });
  if (error) console.error("Gezin: het resultaat van de signalenronde bewaren mislukt:", error.message);
}

export async function alleKaarten(): Promise<Signaalkaart[]> {
  const { data, error } = await db()
    .from("gezin_kaarten")
    .select("*, bron:gezin_bronnen!inner(van_persoon_id, zichtbaar)")
    .is("opgevolgd_door", null)
    .in("staat", ["actief", "te_bekijken"])
    .limit(5000);
  if (error) throw new Error(`De kaarten lezen mislukt: ${error.message}`);
  type Bron = { van_persoon_id: string | null; zichtbaar: string };
  return ((data ?? []) as unknown as (Kaart & { bron: Bron | Bron[] })[]).map(({ bron, ...kaart }) => {
    const van = Array.isArray(bron) ? bron[0] : bron;
    return { kaart, eigenaar: van.van_persoon_id, prive: van.zichtbaar === "eigenaar" };
  });
}

/**
 * Zet klaar wat vandaag op Vandaag moet komen. Loopt elke nacht, en meteen
 * nadat er iets bijkwam. Twee keer lopen geeft geen dubbels. Gooit nooit: wat
 * misloopt, staat in het resultaat en onderaan de pagina Vandaag.
 */
export async function zetSignalenKlaar(): Promise<Omit<Ronde, "gelopen_op">> {
  try {
    const dag = vandaag();
    const [kaarten, dragers, personen, pauzes] = await Promise.all([alleKaarten(), lijstDragers(), lijstPersonen(), lijstPauzes()]);
    const plan = planSignalen(kaarten, dragers, personen, pauzes, dag);

    const bestaand = new Set<string>();
    for (const deel of stukken([...new Set(plan.map((signaal) => signaal.kaart_id))], 150)) {
      const { data, error } = await db().from("gezin_signalen").select("kaart_id, voor_persoon_id, soort, dag").in("kaart_id", deel);
      if (error) throw new Error(`De signalen lezen mislukt: ${error.message}`);
      for (const rij of data ?? []) bestaand.add(sleutel(rij as Parameters<typeof sleutel>[0]));
    }
    const nieuw = plan.filter((signaal) => !bestaand.has(sleutel(signaal)));

    const vandaagAl = await db().from("gezin_signalen").select("voor_persoon_id").eq("klaargezet_op", dag).not("kaart_id", "is", null);
    if (vandaagAl.error) throw new Error(`De signalen lezen mislukt: ${vandaagAl.error.message}`);
    const geteld = new Map<string, number>();
    for (const rij of vandaagAl.data ?? []) geteld.set(rij.voor_persoon_id as string, (geteld.get(rij.voor_persoon_id as string) ?? 0) + 1);

    const { door, uitgesteld } = pasPlafondToe(nieuw, geteld);
    for (const deel of stukken(door, 200)) {
      const { error } = await db()
        .from("gezin_signalen")
        .upsert(deel.map((signaal) => ({ ...signaal, klaargezet_op: dag })), { onConflict: "kaart_id,voor_persoon_id,soort,dag", ignoreDuplicates: true });
      if (error) throw new Error(`De signalen bewaren mislukt: ${error.message}`);
    }
    const uitkomst = { nieuw: door.length, uitgesteld, fout: null };
    await schrijfRonde(uitkomst);
    return uitkomst;
  } catch (fout) {
    const uitkomst = { nieuw: 0, uitgesteld: 0, fout: (fout instanceof Error ? fout.message : "onbekende fout").slice(0, 500) };
    console.error("Gezin: signalen klaarzetten mislukt:", uitkomst.fout);
    await schrijfRonde(uitkomst);
    return uitkomst;
  }
}

export async function laatsteRonde(): Promise<Ronde | null> {
  const { data, error } = await db().from("gezin_signalen_ronde").select("gelopen_op, nieuw, uitgesteld, fout").maybeSingle();
  if (error) throw new Error(`De signalen lezen mislukt: ${error.message}`);
  return (data as Ronde | null) ?? null;
}

export interface Vandaagregel {
  signaal: Signaal;
  /** Null bij een bericht over de afspraak. */
  kaart: Kaart | null;
}

export interface Vandaagbeeld {
  /** Wat nu op Vandaag staat. */
  nu: Vandaagregel[];
  /** Wat uitgesteld is en later terugkomt. */
  later: Vandaagregel[];
  /** Hoeveel er zwijgt omdat de taak of het gezin op pauze staat. */
  opPauze: number;
}

/** Vandaag van één persoon. Een signaal waarvan die persoon de kaart niet (meer) mag zien, valt weg. */
export async function lijstVandaag(persoon: Persoon, pauzes: Pauze[]): Promise<Vandaagbeeld> {
  const dag = vandaag();
  const { data, error } = await db()
    .from("gezin_signalen")
    .select(VELDEN)
    .eq("voor_persoon_id", persoon.id)
    .lte("tonen_vanaf", dag)
    .or("reactie.is.null,reactie.in.(later,kan_niet)")
    .order("dag")
    .order("created_at")
    .limit(300);
  if (error) throw new Error(`Vandaag lezen mislukt: ${error.message}`);
  const signalen = ((data ?? []) as Signaal[]).filter((signaal) => !isVerlopen(signaal, dag));

  const kaarten = new Map((await kaartenMetNummers(persoon.id, signalen.flatMap((signaal) => (signaal.kaart_id ? [signaal.kaart_id] : [])))).map((kaart) => [kaart.id, kaart]));
  const beeld: Vandaagbeeld = { nu: [], later: [], opPauze: 0 };
  for (const signaal of signalen) {
    const kaart = signaal.kaart_id ? (kaarten.get(signaal.kaart_id) ?? null) : null;
    if (signaal.kaart_id && (!kaart || kaart.opgevolgd_door || (kaart.geldig_tot && kaart.geldig_tot < dag))) continue;
    if (opPauze(pauzes, kaart?.taak_id ?? null, dag)) beeld.opPauze += 1;
    else if (staatOpVandaag(signaal, dag)) beeld.nu.push({ signaal, kaart });
    else beeld.later.push({ signaal, kaart });
  }
  return beeld;
}

/**
 * Een reactie op een signaal van deze persoon. Elke reactie wordt bijgehouden.
 * Gedaan of niet nodig sluit het ook af bij de ander, als het bij allebei stond.
 */
export async function reageer(persoonId: string, signaalId: string, reactie: Reactie): Promise<void> {
  if (!isNummer(signaalId)) throw new Error("Dat signaal bestaat niet meer.");
  const gevonden = await db().from("gezin_signalen").select(VELDEN).eq("id", signaalId).eq("voor_persoon_id", persoonId).maybeSingle();
  if (gevonden.error) throw new Error(`Reageren mislukt: ${gevonden.error.message}`);
  const signaal = gevonden.data as Signaal | null;
  if (!signaal) throw new Error("Dat signaal bestaat niet meer.");

  const dag = vandaag();
  const gevolg = naReactie(reactie, dag);
  const velden = { reactie, later_tot: gevolg.later_tot, gereageerd_op: new Date().toISOString() };
  const bewaard =
    gevolg.klaar && signaal.kaart_id
      ? await db().from("gezin_signalen").update(velden).eq("kaart_id", signaal.kaart_id).eq("soort", signaal.soort).eq("dag", signaal.dag)
      : await db().from("gezin_signalen").update(velden).eq("id", signaal.id);
  if (bewaard.error) throw new Error(`Reageren mislukt: ${bewaard.error.message}`);

  const spoor = await db().from("gezin_reacties").insert({ signaal_id: signaal.id, persoon_id: persoonId, reactie });
  if (spoor.error) console.error("Gezin: een reactie bijhouden mislukt:", spoor.error.message);
}

/** Haalt iets dat uitgesteld is meteen terug naar Vandaag. */
export async function haalTerug(persoonId: string, signaalId: string): Promise<void> {
  if (!isNummer(signaalId)) throw new Error("Dat signaal bestaat niet meer.");
  const { error } = await db().from("gezin_signalen").update({ later_tot: null }).eq("id", signaalId).eq("voor_persoon_id", persoonId).in("reactie", ["later", "kan_niet"]);
  if (error) throw new Error(`Terughalen mislukt: ${error.message}`);
}

/**
 * Laat de andere volwassenen weten dat de afspraak wijzigde. Gooit nooit: de
 * wijziging zelf is al bewaard.
 */
export async function meldAfspraak(doorPersoonId: string, tekst: string): Promise<void> {
  try {
    const dag = vandaag();
    const anderen = (await lijstPersonen()).filter((persoon) => persoon.soort === "volwassene" && persoon.id !== doorPersoonId);
    if (anderen.length === 0) return;
    const { error } = await db()
      .from("gezin_signalen")
      .insert(anderen.map((persoon) => ({ voor_persoon_id: persoon.id, soort: "afspraak", dag, tonen_vanaf: dag, tekst: tekst.slice(0, 1000), klaargezet_op: dag })));
    if (error) throw new Error(error.message);
  } catch (fout) {
    console.error("Gezin: melden dat de afspraak wijzigde mislukt:", fout instanceof Error ? fout.message : fout);
  }
}

export async function zetPauze(wat: { taakId: string | null; van: string; tot: string | null; door: string }): Promise<void> {
  const { error } = await db().from("gezin_pauzes").insert({ taak_id: wat.taakId, van: wat.van, tot: wat.tot, door: wat.door });
  if (error) throw new Error(`De pauze bewaren mislukt: ${error.message}`);
}

/** Heft een pauze op: ze eindigt gisteren, of verdwijnt als ze nog niet begonnen was. */
export async function hefPauzeOp(id: string): Promise<void> {
  if (!isNummer(id)) throw new Error("Die pauze bestaat niet meer.");
  const dag = vandaag();
  const gevonden = await db().from("gezin_pauzes").select("id, van").eq("id", id).maybeSingle();
  if (gevonden.error) throw new Error(`De pauze opheffen mislukt: ${gevonden.error.message}`);
  if (!gevonden.data) return;
  const { error } =
    (gevonden.data.van as string) >= dag
      ? await db().from("gezin_pauzes").delete().eq("id", id)
      : await db().from("gezin_pauzes").update({ tot: plus(dag, -1) }).eq("id", id);
  if (error) throw new Error(`De pauze opheffen mislukt: ${error.message}`);
}

export interface Overlegpunt {
  signaal: Signaal;
  kaart: Kaart;
  /** Bij wie het stond. */
  voor: string;
}

/**
 * Wat op het weekoverleg hoort: signalen van eender wie die een week bleven
 * liggen zonder reactie, en wat iemand "kan deze week niet" noemde. Enkel met
 * kaarten die de kijker mag zien: wat van de ander "enkel voor mij" is, komt
 * hier niet.
 */
export async function lijstVoorOverleg(kijker: string): Promise<{ bleefLiggen: Overlegpunt[]; kanNiet: Overlegpunt[] }> {
  const dag = vandaag();
  const { data, error } = await db()
    .from("gezin_signalen")
    .select(VELDEN)
    .not("kaart_id", "is", null)
    .or(`and(reactie.is.null,tonen_vanaf.lte.${plus(dag, -7)}),reactie.eq.kan_niet`)
    .order("tonen_vanaf")
    .limit(200);
  if (error) throw new Error(`Het weekoverleg lezen mislukt: ${error.message}`);
  const signalen = ((data ?? []) as Signaal[]).filter((signaal) => !isVerlopen(signaal, dag));
  const kaarten = new Map((await kaartenMetNummers(kijker, signalen.map((signaal) => signaal.kaart_id!))).map((kaart) => [kaart.id, kaart]));
  const uit = { bleefLiggen: [] as Overlegpunt[], kanNiet: [] as Overlegpunt[] };
  const gezien = new Set<string>();
  for (const signaal of signalen) {
    const kaart = kaarten.get(signaal.kaart_id!);
    if (!kaart || kaart.opgevolgd_door || (kaart.geldig_tot && kaart.geldig_tot < dag)) continue;
    // Wat bij allebei staat, komt één keer op de lijst.
    const eens = `${signaal.kaart_id}|${signaal.soort}|${signaal.dag}|${signaal.reactie ?? ""}`;
    if (gezien.has(eens)) continue;
    gezien.add(eens);
    (signaal.reactie === "kan_niet" ? uit.kanNiet : uit.bleefLiggen).push({ signaal, kaart, voor: signaal.voor_persoon_id });
  }
  return uit;
}

/** Wat elk afvinkte sinds een dag: per persoon de titels. Enkel kaarten die de kijker mag zien. */
export async function gedragenSinds(kijker: string, sinds: string): Promise<Map<string, string[]>> {
  const { data, error } = await db()
    .from("gezin_reacties")
    .select("persoon_id, created_at, signaal:gezin_signalen!inner(kaart_id)")
    .eq("reactie", "gedaan")
    .gte("created_at", `${sinds}T00:00:00Z`)
    .order("created_at")
    .limit(500);
  if (error) throw new Error(`Lezen wat gedragen werd mislukt: ${error.message}`);
  const rijen = ((data ?? []) as unknown as { persoon_id: string; signaal: { kaart_id: string | null } | { kaart_id: string | null }[] }[]).map((rij) => ({
    persoon: rij.persoon_id,
    kaart: (Array.isArray(rij.signaal) ? rij.signaal[0] : rij.signaal)?.kaart_id ?? null,
  }));
  const kaarten = new Map((await kaartenMetNummers(kijker, rijen.flatMap((rij) => (rij.kaart ? [rij.kaart] : [])))).map((kaart) => [kaart.id, kaart.titel]));
  const uit = new Map<string, string[]>();
  for (const rij of rijen) {
    const titel = rij.kaart ? kaarten.get(rij.kaart) : undefined;
    if (!titel) continue;
    const lijst = uit.get(rij.persoon) ?? [];
    if (!lijst.includes(titel)) lijst.push(titel);
    uit.set(rij.persoon, lijst);
  }
  return uit;
}

/** De kaarten die sinds deze dag afgevinkt zijn, door wie ook: zo blijft wat vandaag klaar is zichtbaar voor de ander. */
export async function gedaanSinds(dag: string): Promise<Set<string>> {
  const { data, error } = await db()
    .from("gezin_reacties")
    .select("signaal:gezin_signalen!inner(kaart_id)")
    .eq("reactie", "gedaan")
    // Middernacht in België is 22 of 23 uur de dag ervoor in UTC: een uur te ruim is hier onschuldig.
    .gte("created_at", `${plus(dag, -1)}T22:00:00Z`)
    .limit(200);
  if (error) throw new Error(`Lezen wat al gedaan is mislukt: ${error.message}`);
  const uit = new Set<string>();
  for (const rij of (data ?? []) as unknown as { signaal: { kaart_id: string | null } | { kaart_id: string | null }[] }[]) {
    const kaart = (Array.isArray(rij.signaal) ? rij.signaal[0] : rij.signaal)?.kaart_id;
    if (kaart) uit.add(kaart);
  }
  return uit;
}

/* ------------------------------------------------------------------ */
/* Afvinken voor de ander, en terug openzetten                         */
/* ------------------------------------------------------------------ */

export interface Afgevinkt {
  /** Wie het afvinkte; leeg als dat niet meer te achterhalen is. */
  door: string | null;
  /** Op wiens lijst het stond. */
  voor: string[];
}

/**
 * Wat afgevinkt is voor een dag vanaf deze dag, per kaart en dag (als
 * `vinksleutel`): zo blijft doorstreept wat al gedaan is, ook als iemand
 * anders het afvinkte of als het pas later op de lijst zou komen.
 */
export async function afgevinkt(vanaf: string): Promise<Map<string, Afgevinkt>> {
  const { data, error } = await db()
    .from("gezin_signalen")
    .select("kaart_id, dag, voor_persoon_id, reacties:gezin_reacties(persoon_id, reactie, created_at)")
    .eq("reactie", "gedaan")
    .gte("dag", vanaf)
    .not("kaart_id", "is", null)
    .limit(500);
  if (error) throw new Error(`Lezen wat al gedaan is mislukt: ${error.message}`);
  const uit = new Map<string, Afgevinkt & { op: string }>();
  type Rij = { kaart_id: string; dag: string; voor_persoon_id: string; reacties: { persoon_id: string; reactie: string; created_at: string }[] | null };
  for (const rij of (data ?? []) as unknown as Rij[]) {
    const sleutel = vinksleutel(rij.kaart_id, rij.dag);
    const stand = uit.get(sleutel) ?? { door: null, voor: [], op: "" };
    stand.voor.push(rij.voor_persoon_id);
    for (const spoor of rij.reacties ?? []) {
      if (spoor.reactie === "gedaan" && spoor.created_at > stand.op) {
        stand.door = spoor.persoon_id;
        stand.op = spoor.created_at;
      }
    }
    uit.set(sleutel, stand);
  }
  return uit;
}

/**
 * Vinkt een kaart af voor een dag, ook als ze op de lijst van de ander staat
 * of nog op niemands lijst: Sandra deed het en vraagt Jan het af te vinken.
 * Enkel "gedaan": uitstellen of schrappen beslist wie het draagt zelf.
 *
 * Geeft terug wie het aanging buiten wie afvinkte, zodat die een seintje kan
 * krijgen. Het spoor zegt wie het afvinkte.
 */
export async function vinkAfVoor(persoon: Persoon, kaartId: string, dag: string): Promise<{ titel: string; anderen: string[] }> {
  if (!isNummer(kaartId) || !/^\d{4}-\d{2}-\d{2}$/.test(dag)) throw new Error("Die kaart bestaat niet meer.");
  // Enkel wat wie afvinkt zelf mag zien: wat van de ander "enkel voor mij" is, bestaat hier niet.
  const [kaart] = await kaartenMetNummers(persoon.id, [kaartId]);
  if (!kaart || kaart.opgevolgd_door) throw new Error("Die kaart bestaat niet meer, of ze is intussen aangepast.");
  const soort = afvinksoort(kaart);
  if (!soort || !isDagVanKaart(kaart, dag)) throw new Error("Dit kan je niet afvinken voor die dag.");

  const bestaand = await db().from("gezin_signalen").select("id, voor_persoon_id").eq("kaart_id", kaart.id).eq("soort", soort).eq("dag", dag);
  if (bestaand.error) throw new Error(`Afvinken mislukt: ${bestaand.error.message}`);
  let rijen = (bestaand.data ?? []) as { id: string; voor_persoon_id: string }[];
  const nu = new Date().toISOString();

  if (rijen.length === 0) {
    // Het staat nog op niemands lijst: zet het klaar bij wie het draagt, meteen afgevinkt.
    const [personen, dragers] = await Promise.all([lijstPersonen(), lijstDragers()]);
    const wie = voorWie({ kaart, eigenaar: null, prive: false }, dag, dragers, personen);
    const voor = wie.length > 0 ? wie : [persoon.id];
    const gemaakt = await db()
      .from("gezin_signalen")
      .upsert(
        voor.map((id) => ({ kaart_id: kaart.id, voor_persoon_id: id, soort, dag, tonen_vanaf: plus(dag, -1), reactie: "gedaan", gereageerd_op: nu })),
        { onConflict: "kaart_id,voor_persoon_id,soort,dag" },
      )
      .select("id, voor_persoon_id");
    if (gemaakt.error) throw new Error(`Afvinken mislukt: ${gemaakt.error.message}`);
    rijen = (gemaakt.data ?? []) as { id: string; voor_persoon_id: string }[];
  } else {
    const bewaard = await db().from("gezin_signalen").update({ reactie: "gedaan", later_tot: null, gereageerd_op: nu }).eq("kaart_id", kaart.id).eq("soort", soort).eq("dag", dag);
    if (bewaard.error) throw new Error(`Afvinken mislukt: ${bewaard.error.message}`);
  }

  if (rijen.length > 0) {
    const spoor = await db().from("gezin_reacties").insert({ signaal_id: rijen[0].id, persoon_id: persoon.id, reactie: "gedaan" });
    if (spoor.error) console.error("Gezin: een reactie bijhouden mislukt:", spoor.error.message);
  }
  return { titel: kaart.titel, anderen: [...new Set(rijen.map((rij) => rij.voor_persoon_id))].filter((id) => id !== persoon.id) };
}

/**
 * Zet iets dat afgevinkt was weer open: het was toch niet gedaan, of iemand
 * vinkte per vergissing af. Kan elk van de twee, voor wat hij mag zien.
 */
export async function zetWeerOpen(persoon: Persoon, kaartId: string, dag: string): Promise<void> {
  if (!isNummer(kaartId) || !/^\d{4}-\d{2}-\d{2}$/.test(dag)) throw new Error("Die kaart bestaat niet meer.");
  const [kaart] = await kaartenMetNummers(persoon.id, [kaartId]);
  if (!kaart) throw new Error("Die kaart bestaat niet meer.");
  const gevonden = await db().from("gezin_signalen").select("id").eq("kaart_id", kaart.id).eq("dag", dag).eq("reactie", "gedaan");
  if (gevonden.error) throw new Error(`Terug openzetten mislukt: ${gevonden.error.message}`);
  const ids = ((gevonden.data ?? []) as { id: string }[]).map((rij) => rij.id);
  if (ids.length === 0) return;
  const bewaard = await db().from("gezin_signalen").update({ reactie: null, later_tot: null, gereageerd_op: null }).in("id", ids);
  if (bewaard.error) throw new Error(`Terug openzetten mislukt: ${bewaard.error.message}`);
  // Het was niet gedaan: het spoor van "gedaan" gaat mee weg, zodat de hub er niets verkeerds uit leert.
  const gewist = await db().from("gezin_reacties").delete().in("signaal_id", ids).eq("reactie", "gedaan");
  if (gewist.error) console.error("Gezin: het spoor van een reactie wissen mislukt:", gewist.error.message);
}
