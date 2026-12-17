import "server-only";

import { db } from "@/lib/supabase";

import { vandaag } from "./afspraak";
import { kaartenMetNummers, zoekKaart } from "./geheugen-opslag";
import {
  MAX_NIEUW_PER_NACHT,
  REGELS,
  beginstand,
  isRegel,
  metavraag,
  naAntwoord,
  naMetavraag,
  naTerugdraaien,
  zoekVoorstellen,
  type Ingreep,
  type Keer,
  type Regelgeheugen,
  type Regelnaam,
  type Regelstand,
  type Voorstel,
} from "./onderhoud";
import { inBelgischeTijd } from "./agenda";
import { plus } from "./signalen";
import { alleKaarten } from "./signalen-opslag";

/** Een voorstel zoals het in de databank staat. */
export interface Onderhoudsrij {
  id: string;
  sleutel: string;
  regel: Regelnaam;
  kaart_id: string;
  ander_kaart_id: string | null;
  reden: string;
  gegevens: { ingreep?: Ingreep; vorig?: { geldig_tot?: string | null; vooraf?: number | null } };
  staat: "open" | "ja" | "nee" | "vanzelf" | "teruggedraaid";
  door_persoon_id: string | null;
  beslist_op: string | null;
  created_at: string;
}

const VELDEN = "id, sleutel, regel, kaart_id, ander_kaart_id, reden, gegevens, staat, door_persoon_id, beslist_op, created_at";
const boodschap = (fout: unknown) => (fout instanceof Error ? fout.message : String(fout));

/* ------------------------------------------------------------------ */
/* Wat de regels onthouden                                             */
/* ------------------------------------------------------------------ */

export async function lijstRegels(): Promise<Map<Regelnaam, Regelgeheugen>> {
  const { data, error } = await db().from("gezin_onderhoudsregels").select("regel, ja, nee, reeks, stand, meta_na, teruggedraaid");
  if (error) throw new Error(`De regels van het onderhoud lezen mislukt: ${error.message}`);
  const uit = new Map<Regelnaam, Regelgeheugen>((Object.keys(REGELS) as Regelnaam[]).map((regel) => [regel, beginstand(regel)]));
  for (const rij of (data ?? []) as Regelgeheugen[]) if (isRegel(rij.regel)) uit.set(rij.regel, rij);
  return uit;
}

async function bewaarRegel(geheugen: Regelgeheugen): Promise<void> {
  const { error } = await db().from("gezin_onderhoudsregels").upsert({ ...geheugen, updated_at: new Date().toISOString() }, { onConflict: "regel" });
  if (error) throw new Error(`De regel bewaren mislukt: ${error.message}`);
}

/** Zet zelf hoe de hub met een regel omgaat: vragen, zelf doen of zwijgen. */
export async function zetRegel(regel: Regelnaam, stand: Regelstand): Promise<void> {
  const geheugen = (await lijstRegels()).get(regel)!;
  await bewaarRegel(naMetavraag(geheugen, stand));
}

/* ------------------------------------------------------------------ */
/* Uitvoeren en terugdraaien                                           */
/* ------------------------------------------------------------------ */

type Vorig = NonNullable<Onderhoudsrij["gegevens"]["vorig"]>;

/**
 * Doet wat een voorstel vraagt. Niets wordt gewist: een dubbel wordt
 * opgevolgd door de kaart die blijft, wat vervaagt of stopt krijgt een
 * einddag. Geeft terug wat nodig is om het terug te draaien, of null als de
 * kaart intussen weg of gewijzigd is.
 */
async function voerUit(rij: Pick<Onderhoudsrij, "kaart_id">, ingreep: Ingreep): Promise<Vorig | null> {
  const { data: kaart, error } = await db().from("gezin_kaarten").select("id, geldig_tot, kenmerken, opgevolgd_door").eq("id", rij.kaart_id).maybeSingle();
  if (error) throw new Error(`De kaart lezen mislukt: ${error.message}`);
  if (!kaart || kaart.opgevolgd_door) return null;
  const gisteren = plus(vandaag(), -1);
  if (ingreep.wat === "vooraf") {
    const kenmerken = (kaart.kenmerken ?? {}) as Record<string, unknown>;
    const bewaard = await db().from("gezin_kaarten").update({ kenmerken: { ...kenmerken, vooraf: ingreep.dagen } }).eq("id", kaart.id);
    if (bewaard.error) throw new Error(`De kaart wijzigen mislukt: ${bewaard.error.message}`);
    return { vooraf: typeof kenmerken.vooraf === "number" ? kenmerken.vooraf : null };
  }
  if (ingreep.wat === "samenvoegen") {
    const blijft = await db().from("gezin_kaarten").select("id, opgevolgd_door").eq("id", ingreep.houd).maybeSingle();
    if (blijft.error) throw new Error(`De kaart lezen mislukt: ${blijft.error.message}`);
    if (!blijft.data || blijft.data.opgevolgd_door) return null;
  }
  const wijziging = ingreep.wat === "samenvoegen" ? { geldig_tot: gisteren, opgevolgd_door: ingreep.houd } : { geldig_tot: gisteren };
  const bewaard = await db().from("gezin_kaarten").update(wijziging).eq("id", kaart.id).is("opgevolgd_door", null);
  if (bewaard.error) throw new Error(`De kaart wijzigen mislukt: ${bewaard.error.message}`);
  return { geldig_tot: (kaart.geldig_tot as string | null) ?? null };
}

async function maakOngedaan(rij: Onderhoudsrij): Promise<void> {
  const ingreep = rij.gegevens.ingreep;
  const vorig = rij.gegevens.vorig ?? {};
  if (!ingreep) return;
  if (ingreep.wat === "vooraf") {
    const { data: kaart } = await db().from("gezin_kaarten").select("kenmerken").eq("id", rij.kaart_id).maybeSingle();
    if (!kaart) return;
    const { vooraf: _weg, ...rest } = (kaart.kenmerken ?? {}) as Record<string, unknown>;
    void _weg;
    const { error } = await db().from("gezin_kaarten").update({ kenmerken: typeof vorig.vooraf === "number" ? { ...rest, vooraf: vorig.vooraf } : rest }).eq("id", rij.kaart_id);
    if (error) throw new Error(`Terugdraaien mislukt: ${error.message}`);
    return;
  }
  let vraag = db().from("gezin_kaarten").update(ingreep.wat === "samenvoegen" ? { geldig_tot: vorig.geldig_tot ?? null, opgevolgd_door: null } : { geldig_tot: vorig.geldig_tot ?? null }).eq("id", rij.kaart_id);
  // Enkel wat de hub zelf samenvoegde: een kaart die intussen echt verbeterd werd, blijft zo.
  vraag = ingreep.wat === "samenvoegen" ? vraag.eq("opgevolgd_door", ingreep.houd) : vraag.is("opgevolgd_door", null);
  const { error } = await vraag;
  if (error) throw new Error(`Terugdraaien mislukt: ${error.message}`);
}

/* ------------------------------------------------------------------ */
/* De nachtronde                                                       */
/* ------------------------------------------------------------------ */

/** Wat er met de keren van de ritmes gebeurde: voor "te vroeg", "te laat" en "bleef liggen". */
async function historie(kaartIds: string[]): Promise<Keer[]> {
  if (kaartIds.length === 0) return [];
  const sinds = plus(vandaag(), -400);
  const { data, error } = await db().from("gezin_signalen").select("id, kaart_id, dag, reactie, reacties:gezin_reacties(reactie, created_at)").in("kaart_id", kaartIds).eq("soort", "ritme").gte("dag", sinds).order("dag").limit(5000);
  if (error) throw new Error(`De reacties op de ritmes lezen mislukt: ${error.message}`);
  const perKeer = new Map<string, Keer>();
  for (const rij of (data ?? []) as unknown as { kaart_id: string; dag: string; reactie: string | null; reacties: { reactie: string; created_at: string }[] | null }[]) {
    const sleutel = `${rij.kaart_id}|${rij.dag}`;
    const keer = perKeer.get(sleutel) ?? { kaart_id: rij.kaart_id, dag: rij.dag, later: false, gedaan_op: null, gereageerd: false };
    for (const reactie of rij.reacties ?? []) {
      keer.gereageerd = true;
      if (reactie.reactie === "later") keer.later = true;
      if (reactie.reactie === "gedaan") {
        const op = inBelgischeTijd(reactie.created_at).dag;
        if (!keer.gedaan_op || op < keer.gedaan_op) keer.gedaan_op = op;
      }
    }
    if (rij.reactie) keer.gereageerd = true;
    perKeer.set(sleutel, keer);
  }
  return [...perKeer.values()];
}

export interface Onderhoudsronde {
  nieuw: number;
  vanzelf: number;
  vervallen: number;
  fout: string | null;
}

/**
 * De nachtronde van het onderhoud. Zoekt voorstellen en doet ermee wat de
 * regel zegt: vragen (het voorstel staat klaar op de pagina Onderhoud), zelf
 * doen (uitvoeren en noteren, terug te draaien) of zwijgen (niets). Een
 * voorstel dat niet meer klopt omdat de kaart wijzigde, valt weg. Gooit nooit.
 */
export async function doeOnderhoud(): Promise<Onderhoudsronde> {
  const uit: Onderhoudsronde = { nieuw: 0, vanzelf: 0, vervallen: 0, fout: null };
  try {
    const kaarten = await alleKaarten();
    const voorstellen = zoekVoorstellen(kaarten, await historie(kaarten.filter((rij) => rij.kaart.herhaling).map((rij) => rij.kaart.id)), vandaag());
    const [regels, bestaand] = await Promise.all([lijstRegels(), db().from("gezin_onderhoud").select("id, sleutel, staat").limit(10000)]);
    if (bestaand.error) throw new Error(`De voorstellen lezen mislukt: ${bestaand.error.message}`);
    const gekend = new Map(((bestaand.data ?? []) as { id: string; sleutel: string; staat: string }[]).map((rij) => [rij.sleutel, rij]));

    // Wat open stond en niet meer klopt, valt weg.
    const nu = new Set(voorstellen.map((voorstel) => voorstel.sleutel));
    const weg = [...gekend.values()].filter((rij) => rij.staat === "open" && !nu.has(rij.sleutel)).map((rij) => rij.id);
    if (weg.length > 0) {
      const gewist = await db().from("gezin_onderhoud").delete().in("id", weg);
      if (gewist.error) throw new Error(`Vervallen voorstellen wissen mislukt: ${gewist.error.message}`);
      uit.vervallen = weg.length;
    }

    // Wat nog open stond bij een regel die intussen een andere stand kreeg: zelf doen, of weghalen.
    for (const voorstel of voorstellen) {
      const open = gekend.get(voorstel.sleutel);
      const stand = regels.get(voorstel.regel)?.stand ?? "vragen";
      if (!open || open.staat !== "open" || stand === "vragen") continue;
      if (stand === "vanzelf" && REGELS[voorstel.regel].magVanzelf && !voorstel.prive) {
        const vorig = await voerUit(voorstel, voorstel.ingreep);
        if (vorig) {
          const { error } = await db().from("gezin_onderhoud").update({ staat: "vanzelf", beslist_op: new Date().toISOString(), gegevens: { ingreep: voorstel.ingreep, vorig } }).eq("id", open.id).eq("staat", "open");
          if (error) throw new Error(`Noteren wat de hub zelf deed mislukt: ${error.message}`);
          uit.vanzelf += 1;
          continue;
        }
      }
      if (stand === "nooit" || (stand === "vanzelf" && !voorstel.prive)) {
        const { error } = await db().from("gezin_onderhoud").delete().eq("id", open.id).eq("staat", "open");
        if (error) throw new Error(`Een voorstel weghalen mislukt: ${error.message}`);
        gekend.delete(voorstel.sleutel);
        uit.vervallen += 1;
      }
    }

    for (const voorstel of voorstellen.filter((rij) => !gekend.has(rij.sleutel)).slice(0, MAX_NIEUW_PER_NACHT)) {
      const stand = regels.get(voorstel.regel)?.stand ?? "vragen";
      if (stand === "nooit") continue;
      const rij = { sleutel: voorstel.sleutel, regel: voorstel.regel, kaart_id: voorstel.kaart_id, ander_kaart_id: voorstel.ander_kaart_id, reden: voorstel.reden };
      if (stand === "vanzelf" && REGELS[voorstel.regel].magVanzelf && !voorstel.prive) {
        const vorig = await voerUit(voorstel, voorstel.ingreep);
        if (!vorig) continue;
        const { error } = await db().from("gezin_onderhoud").insert({ ...rij, gegevens: { ingreep: voorstel.ingreep, vorig }, staat: "vanzelf", beslist_op: new Date().toISOString() });
        if (error) throw new Error(`Noteren wat de hub zelf deed mislukt: ${error.message}`);
        uit.vanzelf += 1;
      } else {
        const { error } = await db().from("gezin_onderhoud").upsert({ ...rij, gegevens: { ingreep: voorstel.ingreep } }, { onConflict: "sleutel", ignoreDuplicates: true });
        if (error) throw new Error(`Een voorstel bewaren mislukt: ${error.message}`);
        uit.nieuw += 1;
      }
    }
  } catch (fout) {
    uit.fout = boodschap(fout).slice(0, 300);
    console.error("Gezin: het onderhoud mislukt:", uit.fout);
  }
  return uit;
}

/* ------------------------------------------------------------------ */
/* Voor het scherm                                                     */
/* ------------------------------------------------------------------ */

/** Mag deze persoon dit voorstel zien? Enkel als die de kaart (en bij een dubbel ook de andere) mag zien. */
async function zichtbaar(kijker: string, rij: Onderhoudsrij): Promise<{ titel: string; ander: string | null } | null> {
  const kaart = await zoekKaart(kijker, rij.kaart_id);
  if (!kaart) return null;
  if (!rij.ander_kaart_id) return { titel: kaart.titel, ander: null };
  const ander = await zoekKaart(kijker, rij.ander_kaart_id);
  // Bij een dubbel: de titel van de kaart die blijft.
  return ander ? { titel: ander.titel, ander: ander.titel } : null;
}

export interface Zichtbaarvoorstel extends Onderhoudsrij {
  titel: string;
}

async function lijst(kijker: string, staten: Onderhoudsrij["staat"][], max: number, sinds?: string): Promise<Zichtbaarvoorstel[]> {
  let vraag = db().from("gezin_onderhoud").select(VELDEN).in("staat", staten).order("created_at", { ascending: false }).limit(max);
  if (sinds) vraag = vraag.gte("beslist_op", sinds);
  const { data, error } = await vraag;
  if (error) throw new Error(`De voorstellen lezen mislukt: ${error.message}`);
  const rijen = ((data ?? []) as Onderhoudsrij[]).filter((rij) => isRegel(rij.regel));
  // Alle kaarten in één vraag, in plaats van één of twee per voorstel.
  const kaarten = await kaartenMetNummers(kijker, rijen.flatMap((rij) => [rij.kaart_id, rij.ander_kaart_id].filter((id): id is string => !!id)));
  const titels = new Map(kaarten.map((kaart) => [kaart.id, kaart.titel]));
  const uit: Zichtbaarvoorstel[] = [];
  for (const rij of rijen) {
    // Enkel wie de kaart (en bij een dubbel ook de andere) mag zien; bij een dubbel de titel van de kaart die blijft.
    const titel = rij.ander_kaart_id ? (titels.has(rij.kaart_id) ? titels.get(rij.ander_kaart_id) : undefined) : titels.get(rij.kaart_id);
    if (titel !== undefined) uit.push({ ...rij, titel });
  }
  return uit;
}

/** De vragen die open staan, voor wie kijkt. */
export const lijstOpen = (kijker: string) => lijst(kijker, ["open"], 100);
/** Wat de laatste twee weken gebeurde: wat de hub zelf deed en waar iemand ja op zei. Terug te draaien. */
export const lijstGedaan = (kijker: string) => lijst(kijker, ["vanzelf", "ja"], 60, new Date(Date.now() - 14 * 86_400_000).toISOString());

/** Hoeveel vragen er open staan voor deze persoon: voor de lijn op Vandaag. */
export async function telOpen(kijker: string): Promise<number> {
  return (await lijstOpen(kijker)).length;
}

async function zoek(id: string): Promise<Onderhoudsrij | null> {
  const { data, error } = await db().from("gezin_onderhoud").select(VELDEN).eq("id", id).maybeSingle();
  if (error) throw new Error(`Het voorstel lezen mislukt: ${error.message}`);
  return (data as Onderhoudsrij | null) ?? null;
}

/**
 * Het antwoord op een voorstel. Bij ja voert de hub het uit; in beide
 * gevallen leert de regel ervan. Geeft terug of de hub nu mag vragen de stand
 * van die regel te wijzigen.
 */
export async function beslis(kijker: string, id: string, antwoord: "ja" | "nee"): Promise<{ regel: Regelnaam; vraag: "vanzelf" | "nooit" | null; vervallen: boolean }> {
  const rij = await zoek(id);
  if (!rij || rij.staat !== "open" || !isRegel(rij.regel) || !(await zichtbaar(kijker, rij))) throw new Error("Dat voorstel bestaat niet meer.");
  let vorig: Vorig | null = null;
  if (antwoord === "ja") {
    vorig = rij.gegevens.ingreep ? await voerUit(rij, rij.gegevens.ingreep) : null;
    if (!vorig) {
      // De kaart wijzigde intussen: het voorstel vervalt, en de regel leert er niets uit.
      await db().from("gezin_onderhoud").delete().eq("id", rij.id);
      return { regel: rij.regel, vraag: null, vervallen: true };
    }
  }
  const { error } = await db()
    .from("gezin_onderhoud")
    .update({ staat: antwoord, door_persoon_id: kijker, beslist_op: new Date().toISOString(), gegevens: { ...rij.gegevens, ...(vorig ? { vorig } : {}) } })
    .eq("id", rij.id)
    .eq("staat", "open");
  if (error) throw new Error(`Het antwoord bewaren mislukt: ${error.message}`);
  const geheugen = naAntwoord((await lijstRegels()).get(rij.regel)!, antwoord);
  await bewaarRegel(geheugen);
  return { regel: rij.regel, vraag: metavraag(geheugen), vervallen: false };
}

/** Draait terug wat gebeurde na een ja of wat de hub zelf deed. De regel leert: dit telt als een nee. */
export async function draaiTerug(kijker: string, id: string): Promise<{ regel: Regelnaam; weerVragen: boolean }> {
  const rij = await zoek(id);
  if (!rij || (rij.staat !== "ja" && rij.staat !== "vanzelf") || !isRegel(rij.regel)) throw new Error("Dat is al teruggedraaid of bestaat niet meer.");
  // De kaart is na samenvoegen of vervagen niet meer "geldig", maar de eigenaar ziet ze nog bij wat voorbij is.
  if (!(await zoekKaart(kijker, rij.kaart_id))) throw new Error("Dat voorstel bestaat niet meer.");
  await maakOngedaan(rij);
  const { error } = await db().from("gezin_onderhoud").update({ staat: "teruggedraaid", door_persoon_id: kijker, beslist_op: new Date().toISOString() }).eq("id", rij.id);
  if (error) throw new Error(`Het terugdraaien noteren mislukt: ${error.message}`);
  const voor = (await lijstRegels()).get(rij.regel)!;
  const na = naTerugdraaien(voor, rij.staat === "vanzelf");
  await bewaarRegel(na);
  return { regel: rij.regel, weerVragen: voor.stand === "vanzelf" && na.stand === "vragen" };
}

/** De regels waarvoor de hub nu mag vragen de stand te wijzigen. */
export function metavragen(regels: Map<Regelnaam, Regelgeheugen>): { regel: Regelnaam; vraag: "vanzelf" | "nooit" }[] {
  return [...regels.values()].flatMap((geheugen) => {
    const vraag = metavraag(geheugen);
    return vraag ? [{ regel: geheugen.regel, vraag }] : [];
  });
}
