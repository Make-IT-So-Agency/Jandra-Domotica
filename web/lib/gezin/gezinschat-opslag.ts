import "server-only";

import { db } from "@/lib/supabase";

import { leesToewijzing, type Toewijzing } from "./aanpassen";
import { vandaag } from "./afspraak";
import { leesBewijs, type Bewijs } from "./begrijpen";
import { isNummer } from "./geheugen";
import { leesBeginpunten, type Beginpunt, type Vraag } from "./gezinschat";
import { plus } from "./signalen";

/**
 * De gezinschat en de vragen aan de ander, het deel met de databank. Het
 * gesprek is van alle volwassenen samen: wat "enkel voor mij" is, komt er
 * nooit in.
 */

export interface Chatregel {
  id: string;
  rol: "gebruiker" | "hub";
  persoon_id: string | null;
  soort: "bericht" | "antwoord" | "begin";
  tekst: string;
  bewijs: Bewijs;
  punten: (Beginpunt & { genomen?: string })[];
  /** Enkel bij de hub: iemand duidde een ander aan voor een kaart, en die kan zeggen dat het niet gaat. */
  toewijzing: Toewijzing | null;
  bron_id: string | null;
  /** Het bericht waarop dit een antwoord is. */
  antwoord_op: string | null;
  staat: "nieuw" | "bezig" | "klaar";
  pogingen: number;
  created_at: string;
}

const VELDEN = "id, rol, persoon_id, soort, tekst, gegevens, bron_id, antwoord_op, staat, pogingen, created_at";

type Rij = Omit<Chatregel, "bewijs" | "punten" | "toewijzing"> & { gegevens: unknown };

export function alsRegel({ gegevens, ...rij }: Rij): Chatregel {
  const punten = leesBeginpunten(gegevens).map((punt) => ({ ...punt, genomen: typeof (punt as { genomen?: unknown }).genomen === "string" ? ((punt as { genomen?: string }).genomen as string) : undefined }));
  return { ...rij, antwoord_op: rij.antwoord_op ?? null, bewijs: leesBewijs(gegevens), punten, toewijzing: leesToewijzing(gegevens) };
}

/** De laatste regels van de gezinschat, de oudste eerst. */
export async function lijstGezinschat(max = 100): Promise<Chatregel[]> {
  const { data, error } = await db().from("gezin_gezinschat").select(VELDEN).order("created_at", { ascending: false }).limit(max);
  if (error) throw new Error(`De gezinschat lezen mislukt: ${error.message}`);
  return ((data ?? []) as Rij[]).map(alsRegel).reverse();
}

/** Iets zeggen in de gezinschat. De hub leest het later, als het stil is. */
export async function stuurInGezinschat(persoonId: string, tekst: string, antwoordOp: string | null = null): Promise<void> {
  const { error } = await db().from("gezin_gezinschat").insert({ rol: "gebruiker", persoon_id: persoonId, tekst, staat: "nieuw", antwoord_op: antwoordOp });
  if (error) throw new Error(`Je bericht bewaren mislukt: ${error.message}`);
}

/**
 * Wist een eigen bericht. Een bericht waar de hub iets uit onthield, wis je
 * langs de kaart: dan gaat alles samen weg.
 */
export async function wisEigenBericht(persoonId: string, id: string): Promise<boolean> {
  if (!isNummer(id)) return false;
  const { data, error } = await db().from("gezin_gezinschat").delete().eq("id", id).eq("persoon_id", persoonId).eq("rol", "gebruiker").is("bron_id", null).select("id");
  if (error) throw new Error(`Wissen mislukt: ${error.message}`);
  return (data ?? []).length > 0;
}

export async function bewaarHubregel(regel: { soort: "antwoord" | "begin"; tekst: string; gegevens: unknown; bronId: string | null }): Promise<string> {
  const { data, error } = await db().from("gezin_gezinschat").insert({ rol: "hub", soort: regel.soort, tekst: regel.tekst.slice(0, 8000), gegevens: regel.gegevens, bron_id: regel.bronId }).select("id").single();
  if (error) throw new Error(`Het antwoord bewaren mislukt: ${error.message}`);
  return data.id as string;
}

export async function zoekHubregel(id: string): Promise<Chatregel | null> {
  if (!isNummer(id)) return null;
  const { data, error } = await db().from("gezin_gezinschat").select(VELDEN).eq("id", id).eq("rol", "hub").maybeSingle();
  if (error) throw new Error(`De gezinschat lezen mislukt: ${error.message}`);
  return data ? alsRegel(data as Rij) : null;
}

export async function bewaarGegevens(id: string, gegevens: unknown): Promise<void> {
  const { error } = await db().from("gezin_gezinschat").update({ gegevens }).eq("id", id);
  if (error) throw new Error(`De gezinschat bijwerken mislukt: ${error.message}`);
}

/** Zet de gelezen berichten op klaar, en hangt ze aan de bron als de hub er iets uit onthield. */
export async function sluitAf(ids: string[], bronId: string | null): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await db().from("gezin_gezinschat").update({ staat: "klaar", genomen_op: null, ...(bronId ? { bron_id: bronId } : {}) }).in("id", ids);
  if (error) throw new Error(`De gezinschat bijwerken mislukt: ${error.message}`);
}

/** Geeft berichten terug na een mislukte lezing: opnieuw proberen, of laten rusten. */
export async function geefTerug(ids: string[], opgeven: boolean): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await db().from("gezin_gezinschat").update({ staat: opgeven ? "klaar" : "nieuw", genomen_op: null }).in("id", ids);
  if (error) console.error("Gezin: berichten uit de gezinschat teruggeven mislukt:", error.message);
}

/** Waarover de hub de laatste maand al zelf begon, en of ze dat vandaag al deed. */
export async function eerderBegonnen(nu: Date = new Date()): Promise<{ vandaag: boolean; gevraagd: Set<string> }> {
  const dag = vandaag(nu);
  const { data, error } = await db()
    .from("gezin_gezinschat")
    .select("gegevens, created_at")
    .eq("rol", "hub")
    .eq("soort", "begin")
    .gte("created_at", `${plus(dag, -31)}T00:00:00Z`);
  if (error) throw new Error(`De gezinschat lezen mislukt: ${error.message}`);
  const gevraagd = new Set<string>();
  let begonnen = false;
  for (const rij of data ?? []) {
    if (vandaag(new Date(rij.created_at as string)) === dag) begonnen = true;
    for (const punt of leesBeginpunten(rij.gegevens)) {
      gevraagd.add(`${punt.kaart_id}:${punt.dag}`);
      if (punt.met_id) gevraagd.add(`${punt.met_id}:${punt.dag}`);
    }
  }
  return { vandaag: begonnen, gevraagd };
}

export type Priveuitkomst =
  | { soort: "verplaatst"; tekst: string }
  | { soort: "met_kaarten"; bronId: string }
  | { soort: "geweigerd"; reden: string };

/**
 * Wat er moet gebeuren om een eigen bericht uit de gezinschat alsnog privé te
 * maken. Leest enkel; de actie voert het uit.
 *
 * - De hub onthield er nog niets uit: het bericht gaat weg uit de gezinschat
 *   en komt als privébericht bij de hub.
 * - De hub onthield er iets uit, en alles wat ze toen las was van deze
 *   persoon: de kaarten worden privé, en de berichten en het ontvangstbewijs
 *   verhuizen naar het eigen gesprek (gezin_maak_gezinschat_prive, in één beweging).
 * - De hub las het samen met een bericht van de ander: dat kan niet in één
 *   keer privé, want dan verdwijnt ook wat de ander zei.
 */
export async function bekijkPriveMaken(persoonId: string, id: string): Promise<Priveuitkomst> {
  if (!isNummer(id)) return { soort: "geweigerd", reden: "Dat bericht bestaat niet meer." };
  const eigen = await db().from("gezin_gezinschat").select("id, tekst, bron_id, staat").eq("id", id).eq("persoon_id", persoonId).eq("rol", "gebruiker").maybeSingle();
  if (eigen.error) throw new Error(`De gezinschat lezen mislukt: ${eigen.error.message}`);
  if (!eigen.data) return { soort: "geweigerd", reden: "Dat bericht bestaat niet meer, of is niet van jou." };
  if (eigen.data.staat === "bezig") return { soort: "geweigerd", reden: "De hub leest dit bericht net. Probeer het over een minuut opnieuw." };
  const bronId = eigen.data.bron_id as string | null;
  if (!bronId) return { soort: "verplaatst", tekst: eigen.data.tekst as string };

  const samen = await db().from("gezin_gezinschat").select("id, rol, persoon_id, tekst, gegevens, created_at").eq("bron_id", bronId).order("created_at");
  if (samen.error) throw new Error(`De gezinschat lezen mislukt: ${samen.error.message}`);
  const rijen = samen.data ?? [];
  if (rijen.some((rij) => rij.rol === "gebruiker" && rij.persoon_id !== persoonId)) {
    return { soort: "geweigerd", reden: "De hub las dit samen met een bericht van iemand anders. Zet de kaart zelf op “enkel voor mij”, of wis ze: dan gaat alles uit dat stuk gesprek mee." };
  }
  // De bron moet ook zelf van deze persoon zijn: enkel wie iets ingaf, kiest wie het ziet.
  const bron = await db().from("gezin_bronnen").select("van_persoon_id").eq("id", bronId).maybeSingle();
  if (bron.error) throw new Error(`De gezinschat lezen mislukt: ${bron.error.message}`);
  if (!bron.data || bron.data.van_persoon_id !== persoonId) return { soort: "geweigerd", reden: "Dit komt niet enkel van jou: enkel wie het ingaf, kiest wie het ziet." };
  return { soort: "met_kaarten", bronId };
}

/** Haalt een eigen bericht zonder kaarten weg uit de gezinschat. Geeft terug of het er nog stond. */
export async function haalUitGezinschat(persoonId: string, id: string): Promise<boolean> {
  const { data, error } = await db().from("gezin_gezinschat").delete().eq("id", id).eq("persoon_id", persoonId).eq("rol", "gebruiker").is("bron_id", null).neq("staat", "bezig").select("id");
  if (error) throw new Error(`Het bericht weghalen mislukt: ${error.message}`);
  return (data ?? []).length > 0;
}

/**
 * Zet het ochtendbericht van de hub in het gezinsgesprek, hoogstens één per
 * dag. Geeft terug of het er nu bijkwam.
 */
export async function zetOchtendbericht(dag: string, tekst: string): Promise<boolean> {
  const bestaand = await db().from("gezin_gezinschat").select("id", { count: "exact", head: true }).eq("rol", "hub").eq("gegevens->>ochtend", dag);
  if (bestaand.error) throw new Error(`De gezinschat lezen mislukt: ${bestaand.error.message}`);
  if ((bestaand.count ?? 0) > 0) return false;
  const { error } = await db().from("gezin_gezinschat").insert({ rol: "hub", soort: "antwoord", tekst: tekst.slice(0, 8000), gegevens: { ochtend: dag } });
  if (error) throw new Error(`Het ochtendbericht bewaren mislukt: ${error.message}`);
  return true;
}

/** Onthoudt dat deze persoon het gesprek tot nu las. */
/** Wie komt kijken, mag bij een volgend bericht opnieuw een melding krijgen: dat veld gaat hier leeg. */
export async function markeerGelezen(persoonId: string): Promise<void> {
  const { error } = await db().from("gezin_gezinschat_gelezen").upsert({ persoon_id: persoonId, tot: new Date().toISOString(), bericht_gemeld_op: null }, { onConflict: "persoon_id" });
  if (error) console.error("Gezin: bijhouden tot waar je las mislukt:", error.message);
}

/**
 * Hoeveel regels van de ander of van de hub deze persoon nog niet las. Met
 * `voorMelding` tellen enkel de regels die nog in geen melding zaten.
 */
export async function ongelezen(persoonId: string, voorMelding = false): Promise<number> {
  const gelezen = await db().from("gezin_gezinschat_gelezen").select("tot, gemeld_tot").eq("persoon_id", persoonId).maybeSingle();
  if (gelezen.error) throw new Error(`De gezinschat lezen mislukt: ${gelezen.error.message}`);
  const grenzen = [gelezen.data?.tot as string | undefined, voorMelding ? (gelezen.data?.gemeld_tot as string | undefined) : undefined].filter((grens): grens is string => Boolean(grens)).sort();
  // Het ochtendbericht van de hub telt niet mee: het zegt enkel wat al in de melding van die ochtend staat.
  let vraag = db().from("gezin_gezinschat").select("id", { count: "exact", head: true }).or(`persoon_id.is.null,persoon_id.neq.${persoonId}`).is("gegevens->>ochtend", null);
  if (grenzen.length > 0) vraag = vraag.gt("created_at", grenzen[grenzen.length - 1]);
  const { count, error } = await vraag;
  if (error) throw new Error(`De gezinschat lezen mislukt: ${error.message}`);
  return count ?? 0;
}

/** Onthoudt wat net in een melding zat: de gezinschat tot nu, en deze vragen. */
export async function zetGemeld(persoonId: string, vragen: string[]): Promise<void> {
  const nu = new Date().toISOString();
  const bestaat = await db().from("gezin_gezinschat_gelezen").update({ gemeld_tot: nu }).eq("persoon_id", persoonId).select("persoon_id");
  if (!bestaat.error && (bestaat.data ?? []).length === 0) {
    // Wie de gezinschat nog nooit opende, heeft nog niets gelezen.
    const nieuw = await db().from("gezin_gezinschat_gelezen").insert({ persoon_id: persoonId, tot: "1970-01-01T00:00:00Z", gemeld_tot: nu });
    if (nieuw.error && nieuw.error.code !== "23505") console.error("Gezin: bijhouden wat gemeld is mislukt:", nieuw.error.message);
  }
  if (bestaat.error) console.error("Gezin: bijhouden wat gemeld is mislukt:", bestaat.error.message);
  if (vragen.length > 0) {
    const { error } = await db().from("gezin_vragen").update({ gemeld_op: nu }).in("id", vragen).is("gemeld_op", null);
    if (error) console.error("Gezin: bijhouden welke vragen gemeld zijn mislukt:", error.message);
  }
}

/* ------------------------------------------------------------------ */
/* Een vraag aan de ander                                              */
/* ------------------------------------------------------------------ */

const VRAAGVELDEN = "id, van_persoon_id, aan_persoon_id, tekst, antwoord, beantwoord_op, later_tot, gezien_op, gemeld_op, created_at";

export async function stelVraag(van: string, aan: string, tekst: string): Promise<string> {
  const { data, error } = await db().from("gezin_vragen").insert({ van_persoon_id: van, aan_persoon_id: aan, tekst }).select("id").single();
  if (error) throw new Error(`De vraag bewaren mislukt: ${error.message}`);
  return data.id as string;
}

export async function zoekVraag(id: string): Promise<Vraag | null> {
  if (!isNummer(id)) return null;
  const { data, error } = await db().from("gezin_vragen").select(VRAAGVELDEN).eq("id", id).maybeSingle();
  if (error) throw new Error(`De vraag lezen mislukt: ${error.message}`);
  return (data as Vraag | null) ?? null;
}

/** Tot waar iemand het gesprek las, en of er sindsdien al een melding "nieuw bericht" vertrok. */
export async function leesstand(persoonId: string): Promise<{ tot: string | null; alGemeld: boolean }> {
  const { data, error } = await db().from("gezin_gezinschat_gelezen").select("tot, bericht_gemeld_op").eq("persoon_id", persoonId).maybeSingle();
  if (error) throw new Error(`De gezinschat lezen mislukt: ${error.message}`);
  return { tot: (data?.tot as string | undefined) ?? null, alGemeld: Boolean(data?.bericht_gemeld_op) };
}

/**
 * Neemt de ene melding "nieuw bericht" die iemand krijgt tot hij komt kijken.
 * Geeft false terug als een ander bericht ze net voor was: de databank laat
 * er maar één door.
 */
export async function neemBerichtmelding(persoonId: string): Promise<boolean> {
  const nu = new Date().toISOString();
  const bestaand = await db().from("gezin_gezinschat_gelezen").update({ bericht_gemeld_op: nu }).eq("persoon_id", persoonId).is("bericht_gemeld_op", null).select("persoon_id");
  if (bestaand.error) throw new Error(`De gezinschat bijwerken mislukt: ${bestaand.error.message}`);
  if ((bestaand.data ?? []).length > 0) return true;
  // Wie het gesprek nog nooit opende, heeft nog geen rij.
  const nieuw = await db().from("gezin_gezinschat_gelezen").insert({ persoon_id: persoonId, tot: "1970-01-01T00:00:00Z", bericht_gemeld_op: nu });
  if (nieuw.error && nieuw.error.code !== "23505") throw new Error(`De gezinschat bijwerken mislukt: ${nieuw.error.message}`);
  return !nieuw.error;
}

/** De vragen die nog spelen voor deze persoon: gekregen en niet beantwoord, of gesteld en nog niet opgeborgen. */
export async function lijstVragen(persoonId: string): Promise<Vraag[]> {
  const { data, error } = await db()
    .from("gezin_vragen")
    .select(VRAAGVELDEN)
    .or(`and(aan_persoon_id.eq.${persoonId},antwoord.is.null),and(van_persoon_id.eq.${persoonId},gezien_op.is.null)`)
    .order("created_at");
  if (error) throw new Error(`De vragen lezen mislukt: ${error.message}`);
  return (data ?? []) as Vraag[];
}

/** Ja of nee zeggen op een vraag die je kreeg. */
export async function beantwoordVraag(persoonId: string, id: string, antwoord: "ja" | "nee"): Promise<boolean> {
  if (!isNummer(id)) return false;
  const { data, error } = await db()
    .from("gezin_vragen")
    .update({ antwoord, beantwoord_op: new Date().toISOString(), later_tot: null })
    .eq("id", id)
    .eq("aan_persoon_id", persoonId)
    .is("antwoord", null)
    .select("id");
  if (error) throw new Error(`Antwoorden mislukt: ${error.message}`);
  return (data ?? []).length > 0;
}

/** "Later": de vraag komt morgen terug. */
export async function stelVraagUit(persoonId: string, id: string): Promise<boolean> {
  if (!isNummer(id)) return false;
  const { data, error } = await db().from("gezin_vragen").update({ later_tot: plus(vandaag(), 1) }).eq("id", id).eq("aan_persoon_id", persoonId).is("antwoord", null).select("id");
  if (error) throw new Error(`Uitstellen mislukt: ${error.message}`);
  return (data ?? []).length > 0;
}

/** De vrager bergt een beantwoorde vraag op, of trekt een onbeantwoorde in. */
export async function bergVraagOp(persoonId: string, id: string): Promise<boolean> {
  if (!isNummer(id)) return false;
  const vraag = await db().from("gezin_vragen").select("id, antwoord").eq("id", id).eq("van_persoon_id", persoonId).maybeSingle();
  if (vraag.error) throw new Error(`De vraag lezen mislukt: ${vraag.error.message}`);
  if (!vraag.data) return false;
  const { error } = vraag.data.antwoord
    ? await db().from("gezin_vragen").update({ gezien_op: new Date().toISOString() }).eq("id", id)
    : await db().from("gezin_vragen").delete().eq("id", id).is("antwoord", null);
  if (error) throw new Error(`Opbergen mislukt: ${error.message}`);
  return true;
}
