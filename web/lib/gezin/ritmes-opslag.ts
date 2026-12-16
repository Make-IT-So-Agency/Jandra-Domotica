import "server-only";

import { createHash } from "node:crypto";

import { db } from "@/lib/supabase";

import { vandaag } from "./afspraak";
import { heeftSleutel, vraagAi } from "./ai/dienst";
import { lijstInstellingen } from "./ai/opslag";
import { AiFout } from "./ai/soorten";
import { haalJson } from "./begrijpen";
import type { Kaart } from "./geheugen";
import { lijstKaarten, priveKaarten, voegKaartToe, zoekKaart } from "./geheugen-opslag";
import { lijstPersonen, lijstTaken } from "./opslag";
import {
  BEGINRITME,
  MAX_GROEPEN,
  PATROONNAMEN,
  RITMEVORM,
  RITME_SYSTEEM,
  herkenRitmes,
  hoeVaak,
  isPatroonsoort,
  leerUitReacties,
  leesGroepen,
  lijstVoorAi,
  plusMaanden,
  taakVoor,
  type Groep,
  type Herkend,
  type Patroonsoort,
  type Ritmereactie,
  type Ritmevoorstel,
} from "./ritmes";
import { zetSignalenKlaar } from "./signalen-opslag";

/** Wat het gezin over de voorstellen besliste: per sleutel ja of nee. */
export async function lijstBeslist(): Promise<Map<string, "ja" | "nee">> {
  const { data, error } = await db().from("gezin_ritmevoorstellen").select("sleutel, keuze");
  if (error) throw new Error(`De keuzes over de ritmes lezen mislukt: ${error.message}`);
  return new Map((data ?? []).map((rij) => [rij.sleutel as string, rij.keuze as "ja" | "nee"]));
}

const zoek = (sleutel: string): Ritmevoorstel | null => BEGINRITME.find((voorstel) => voorstel.sleutel === sleutel) ?? null;

/**
 * Ja op een voorstel: het wordt een ritme in het geheugen, gezegd door wie ja
 * zei, bij de taak waar het bij hoort. De keuze wordt eerst genoteerd, zodat
 * twee keer klikken geen twee kaarten geeft.
 */
export async function zegJa(persoonId: string, sleutel: string, dag: string, herhaling: Ritmevoorstel["herhaling"]): Promise<string> {
  const voorstel = zoek(sleutel);
  if (!voorstel) throw new Error("Dat voorstel bestaat niet meer.");
  const genoteerd = await db().from("gezin_ritmevoorstellen").insert({ sleutel, keuze: "ja", door_persoon_id: persoonId });
  if (genoteerd.error) throw new Error(genoteerd.error.code === "23505" ? "Daar is al over beslist." : `De keuze bewaren mislukt: ${genoteerd.error.message}`);
  try {
    const taak = taakVoor(voorstel, await lijstTaken());
    const kaart = await voegKaartToe(persoonId, {
      zin: `Ja op een voorstel van de hub: ${voorstel.titel}, ${hoeVaak(herhaling)}.`,
      prive: false,
      dingen: [],
      gegevens: { soort: "ritme", titel: voorstel.titel, tekst: "", taak_id: taak?.id ?? null, draagt_soort: null, draagt_persoon_id: null, wanneer: dag, tijdstip: null, herhaling, vervalt_op: null },
    });
    await db().from("gezin_ritmevoorstellen").update({ kaart_id: kaart.id }).eq("sleutel", sleutel);
    // Valt de eerste keer morgen, dan moet dat niet op de nachtelijke ronde wachten.
    await zetSignalenKlaar().catch((fout) => console.error("Gezin: signalen klaarzetten na een ritme mislukt:", fout instanceof Error ? fout.message : fout));
    return kaart.id;
  } catch (fout) {
    await db().from("gezin_ritmevoorstellen").delete().eq("sleutel", sleutel).eq("keuze", "ja").is("kaart_id", null);
    throw fout;
  }
}

/** Nee op één of meer voorstellen: ze komen niet terug, tot iemand ze terughaalt. */
export async function zegNee(persoonId: string, sleutels: string[]): Promise<number> {
  const geldig = sleutels.filter((sleutel) => zoek(sleutel));
  if (geldig.length === 0) return 0;
  const { data, error } = await db()
    .from("gezin_ritmevoorstellen")
    .upsert(geldig.map((sleutel) => ({ sleutel, keuze: "nee", door_persoon_id: persoonId })), { onConflict: "sleutel", ignoreDuplicates: true })
    .select("sleutel");
  if (error) throw new Error(`De keuze bewaren mislukt: ${error.message}`);
  return (data ?? []).length;
}

/** Haalt een geweigerd voorstel terug: het staat weer open. */
export async function haalVoorstelTerug(sleutel: string): Promise<void> {
  const { error } = await db().from("gezin_ritmevoorstellen").delete().eq("sleutel", sleutel).eq("keuze", "nee");
  if (error) throw new Error(`Terughalen mislukt: ${error.message}`);
}

/* ------------------------------------------------------------------ */
/* Herkennen en leren                                                  */
/* ------------------------------------------------------------------ */

const hash = (tekst: string) => createHash("sha256").update(tekst).digest("hex").slice(0, 24);

/** Een vaste sleutel voor een herkend ritme: dezelfde onderwerpen geven dezelfde sleutel, hoe vaak het ook terugkomt. */
export const sleutelVoorHerkend = (kernen: string[]) => `herkend:${hash([...kernen].sort().join("|"))}`;
/** Waarmee de hub onthoudt dat jullie over een onderwerp geen voorstel meer willen. */
const sleutelStil = (kern: string) => `stil:${hash(kern)}`;

/** De groepen die de AI de laatste nacht zag. */
async function lijstGroepen(): Promise<Groep[]> {
  const { data, error } = await db().from("gezin_ritmekandidaten").select("kaart_ids, vermoeden, reden").limit(MAX_GROEPEN);
  if (error) throw new Error(`De groepen van de nacht lezen mislukt: ${error.message}`);
  return ((data ?? []) as { kaart_ids: string[]; vermoeden: string | null; reden: string }[]).map((rij) => ({ kaarten: rij.kaart_ids, vermoeden: isPatroonsoort(rij.vermoeden) ? rij.vermoeden : null, reden: rij.reden }));
}

/** De kaarten waar de hub ritmes in mag zoeken: enkel wat het hele gezin ziet. */
async function gedeeldeKaarten(kijker: string): Promise<Kaart[]> {
  const alle = await lijstKaarten(kijker, { ookVoorbij: true });
  const prive = await priveKaarten(alle);
  return alle.filter((kaart) => !prive.has(kaart.id));
}

/**
 * De ritmes die de hub herkent in wat het gezin ingaf: wat de code zelf ziet,
 * en wat de AI 's nachts groepeerde en de code narekende. Enkel uit kaarten
 * die het hele gezin ziet: een voorstel mag niets verraden van wat "enkel
 * voor mij" is.
 */
export async function lijstHerkend(kijker: string, beslist: Map<string, "ja" | "nee">): Promise<Herkend[]> {
  const [kaarten, groepen] = await Promise.all([gedeeldeKaarten(kijker), lijstGroepen().catch(() => [])]);
  return herkenRitmes(kaarten, { beslist: new Set(beslist.keys()), stil: (kern) => beslist.has(sleutelStil(kern)), groepen }, vandaag(), sleutelVoorHerkend);
}

/**
 * Ja op een herkend ritme: het wordt een ritme-kaart, met de dagen waarop de
 * hub het zag als bewijs. Twee keer per jaar wordt twee jaarlijkse ritmes,
 * een half jaar uit elkaar.
 */
export async function zegJaOpHerkend(persoonId: string, sleutel: string, dag: string, soort: Patroonsoort): Promise<string> {
  const beslist = await lijstBeslist();
  const herkend = (await lijstHerkend(persoonId, beslist)).find((rij) => rij.sleutel === sleutel);
  if (!herkend) throw new Error("Dat voorstel bestaat niet meer.");
  const genoteerd = await db().from("gezin_ritmevoorstellen").insert({ sleutel, keuze: "ja", door_persoon_id: persoonId });
  if (genoteerd.error) throw new Error(genoteerd.error.code === "23505" ? "Daar is al over beslist." : `De keuze bewaren mislukt: ${genoteerd.error.message}`);
  try {
    const dagen = soort === "halfjaarlijks" ? [dag, plusMaanden(dag, 6)] : [dag];
    let eerste = "";
    for (const wanneer of dagen) {
      const kaart = await voegKaartToe(persoonId, {
        zin: `Ja op een ritme dat de hub herkende: ${herkend.titel}, ${PATROONNAMEN[soort]}. Gezien op ${herkend.gezien.join(", ")}.`,
        prive: false,
        dingen: [],
        gegevens: { soort: "ritme", titel: herkend.titel, tekst: "", taak_id: herkend.taak_id, draagt_soort: null, draagt_persoon_id: null, wanneer, tijdstip: null, herhaling: soort === "halfjaarlijks" ? "jaarlijks" : soort, vervalt_op: null },
      });
      eerste ||= kaart.id;
    }
    await db().from("gezin_ritmevoorstellen").update({ kaart_id: eerste }).eq("sleutel", sleutel);
    await zetSignalenKlaar().catch((fout) => console.error("Gezin: signalen klaarzetten na een ritme mislukt:", fout instanceof Error ? fout.message : fout));
    return eerste;
  } catch (fout) {
    await db().from("gezin_ritmevoorstellen").delete().eq("sleutel", sleutel).eq("keuze", "ja").is("kaart_id", null);
    throw fout;
  }
}

/**
 * Nee op een herkend ritme. De hub onthoudt het voorstel zelf én de
 * onderwerpen waar het over ging, zodat het niet terugkomt als er later een
 * kaart bijkomt of de AI de groep anders samenstelt.
 */
export async function zegNeeOpHerkend(persoonId: string, sleutel: string): Promise<void> {
  const beslist = await lijstBeslist();
  const herkend = (await lijstHerkend(persoonId, beslist)).find((rij) => rij.sleutel === sleutel);
  if (!herkend) throw new Error("Dat voorstel bestaat niet meer.");
  const rijen = [sleutel, ...herkend.kernen.map(sleutelStil)].map((naam) => ({ sleutel: naam, keuze: "nee", door_persoon_id: persoonId }));
  const { error } = await db().from("gezin_ritmevoorstellen").upsert(rijen, { onConflict: "sleutel", ignoreDuplicates: true });
  if (error) throw new Error(`De keuze bewaren mislukt: ${error.message}`);
}

export interface Nachtronde {
  /** Waarom de ronde niets vroeg, als dat zo is. */
  overgeslagen: "geen_sleutel" | "te_weinig" | "ongewijzigd" | null;
  groepen: number;
  fout: string | null;
}

/**
 * De nachtronde: de AI krijgt de losse afspraken en dingen te doen die het
 * hele gezin ziet (titel, dag, taak; niets anders) en zegt welke over
 * hetzelfde gaan. Wat ze teruggeeft, vervangt de groepen van de vorige nacht.
 * Wijzigde er niets sinds de vorige keer, dan vraagt de hub niets. Gooit nooit.
 */
export async function zoekRitmesMetAi(): Promise<Nachtronde> {
  const uit: Nachtronde = { overgeslagen: null, groepen: 0, fout: null };
  try {
    const nadenken = (await lijstInstellingen()).find((instelling) => instelling.werk === "nadenken");
    if (!nadenken || !(await heeftSleutel(nadenken.dienst))) return { ...uit, overgeslagen: "geen_sleutel" };
    const volwassene = (await lijstPersonen()).find((persoon) => persoon.soort === "volwassene");
    if (!volwassene) return { ...uit, overgeslagen: "te_weinig" };
    const [kaarten, taken] = await Promise.all([gedeeldeKaarten(volwassene.id), lijstTaken()]);
    const taaknaam = new Map(taken.map((taak) => [taak.id, taak.naam]));
    const { tekst, verwijzingen } = lijstVoorAi(kaarten, (id) => taaknaam.get(id) ?? "");
    if (verwijzingen.size < 4) return { ...uit, overgeslagen: "te_weinig" };

    const invoer = createHash("sha256").update(tekst).digest("hex");
    const vorige = await db().from("gezin_ritmeronde").select("invoer, fout").maybeSingle();
    if (vorige.data?.invoer === invoer && !vorige.data.fout) return { ...uit, overgeslagen: "ongewijzigd" };

    const antwoord = await vraagAi("nadenken", { systeem: RITME_SYSTEEM, berichten: [{ rol: "gebruiker", delen: [{ soort: "tekst", tekst: `De losse afspraken en dingen te doen:\n${tekst}` }] }], vorm: RITMEVORM, maxTokens: 4000 });
    const groepen = leesGroepen(haalJson(antwoord.tekst), verwijzingen);

    const weg = await db().from("gezin_ritmekandidaten").delete().not("id", "is", null);
    if (weg.error) throw new Error(`De oude groepen wissen mislukt: ${weg.error.message}`);
    if (groepen.length > 0) {
      const bewaard = await db().from("gezin_ritmekandidaten").insert(groepen.map((groep) => ({ kaart_ids: groep.kaarten, vermoeden: groep.vermoeden, reden: groep.reden })));
      if (bewaard.error) throw new Error(`De groepen bewaren mislukt: ${bewaard.error.message}`);
    }
    uit.groepen = groepen.length;
    await db().from("gezin_ritmeronde").upsert({ id: true, invoer, gelopen_op: new Date().toISOString(), groepen: groepen.length, fout: null }, { onConflict: "id" });
  } catch (fout) {
    uit.fout = (fout instanceof Error ? fout.message : String(fout)).slice(0, 300);
    if (!(fout instanceof AiFout)) console.error("Gezin: de nachtronde van de ritmes mislukt:", uit.fout);
    await db().from("gezin_ritmeronde").upsert({ id: true, gelopen_op: new Date().toISOString(), fout: uit.fout }, { onConflict: "id" });
  }
  return uit;
}

/** Wat de hub leerde uit Gedaan en Niet nodig op de ritmes: hoe vaak gedaan, en of het nog nodig lijkt. */
export async function geleerdOver(kaarten: Kaart[]): Promise<Map<string, { gedaan: number; nogNodig: boolean }>> {
  const ids = kaarten.map((kaart) => kaart.id);
  if (ids.length === 0) return new Map();
  const { data, error } = await db().from("gezin_signalen").select("kaart_id, dag, reactie").in("kaart_id", ids).eq("soort", "ritme").in("reactie", ["gedaan", "niet_nodig"]).order("dag").limit(2000);
  if (error) throw new Error(`De reacties op de ritmes lezen mislukt: ${error.message}`);
  return leerUitReacties((data ?? []) as Ritmereactie[]);
}

const sleutelHouden = (kaartId: string) => `houden:${kaartId}`;

/** De ritmes waarvan iemand zei ze te houden, ook al waren ze twee keer niet nodig. */
export function gehouden(beslist: Map<string, "ja" | "nee">): Set<string> {
  return new Set([...beslist.keys()].filter((sleutel) => sleutel.startsWith("houden:")).map((sleutel) => sleutel.slice(7)));
}

/** Houdt een ritme dat twee keer niet nodig was: de hub vraagt het niet opnieuw. */
export async function houdRitme(persoonId: string, kaartId: string): Promise<void> {
  if (!(await zoekKaart(persoonId, kaartId))) throw new Error("Dat ritme bestaat niet meer.");
  const { error } = await db().from("gezin_ritmevoorstellen").upsert({ sleutel: sleutelHouden(kaartId), keuze: "ja", door_persoon_id: persoonId }, { onConflict: "sleutel", ignoreDuplicates: true });
  if (error) throw new Error(`De keuze bewaren mislukt: ${error.message}`);
}

/**
 * Stopt een ritme: de kaart geldt tot en met gisteren en blijft in het
 * geheugen bij wat voorbij is. Wat al op Vandaag stond, verdwijnt vanzelf.
 */
export async function stopRitme(persoonId: string, kaartId: string): Promise<void> {
  const kaart = await zoekKaart(persoonId, kaartId);
  if (!kaart || !kaart.herhaling || kaart.opgevolgd_door) throw new Error("Dat ritme bestaat niet meer.");
  const dag = vandaag();
  const gisteren = new Date(Date.parse(`${dag}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const { error } = await db().from("gezin_kaarten").update({ geldig_tot: gisteren }).eq("id", kaartId).is("opgevolgd_door", null);
  if (error) throw new Error(`Het ritme stoppen mislukt: ${error.message}`);
}
