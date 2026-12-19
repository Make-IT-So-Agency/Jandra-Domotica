import type { Persoon } from "./afspraak";
import { HERHALINGNAMEN, dagKort, dagVoluit, draagtTekst, leesExtra, leesLinks, linkregels, type Kaart, type Kaartsoort } from "./geheugen";

/**
 * Een kaart aanpassen, veld per veld. Puur.
 *
 * Een kaart wordt nooit overschreven: elke aanpassing maakt een nieuwe
 * versie, met een zin die zegt wat er wijzigde. Die zin schrijft de app zelf,
 * zodat iemand die enkel de dag verzet of een ander aanduidt, niets hoeft uit
 * te leggen.
 */

export const AANPASVELDEN = ["titel", "wanneer", "herhaling", "draagt", "rijdt", "mee", "tekst", "links"] as const;
export type Aanpasveld = (typeof AANPASVELDEN)[number];

export function isAanpasveld(waarde: string): waarde is Aanpasveld {
  return (AANPASVELDEN as readonly string[]).includes(waarde);
}

/** Welke velden bij welke soort kaart horen: een weetje heeft geen dag en geen drager. */
export function veldenVoor(soort: Kaartsoort): Aanpasveld[] {
  if (soort === "gebeurtenis") return ["titel", "wanneer", "herhaling", "draagt", "rijdt", "mee", "tekst", "links"];
  if (soort === "ritme") return ["titel", "wanneer", "herhaling", "draagt", "rijdt", "mee", "tekst", "links"];
  if (soort === "te_doen") return ["titel", "wanneer", "herhaling", "draagt", "tekst", "links"];
  return ["titel", "tekst", "links"];
}

/** Of je op deze soort kaart iemand kan aanduiden die het draagt. */
export function heeftDrager(soort: Kaartsoort): boolean {
  return veldenVoor(soort).includes("draagt");
}

/** De kaart zoals het formulier ze kent: elk veld als tekst. Wat hier niet overschreven wordt, blijft zoals het was. */
export function veldenVan(kaart: Kaart, dingen: string[], personen: Persoon[]): Record<string, string> {
  const extra = leesExtra(kaart.kenmerken, personen);
  return {
    soort: kaart.soort,
    titel: kaart.titel,
    tekst: kaart.tekst ?? "",
    wanneer: kaart.wanneer ?? "",
    tijdstip: kaart.tijdstip?.slice(0, 5) ?? "",
    herhaling: kaart.herhaling ?? "",
    vervalt_op: kaart.vervalt_op ?? "",
    taak: kaart.taak_id ?? "",
    draagt: kaart.draagt_soort === "samen" ? "samen" : kaart.draagt_soort === "hub" ? "hub" : kaart.draagt_soort === "persoon" ? (kaart.draagt_persoon_id ?? "") : "",
    rijdt: extra.rijdt ?? "",
    mee: extra.mee.join(", "),
    links: linkregels(leesLinks(kaart.kenmerken)),
    dingen: dingen.join(", "),
  };
}

const naamVan = (waarde: string, personen: Persoon[]) => (waarde === "samen" ? "jullie samen" : waarde === "hub" ? "de hub" : (personen.find((persoon) => persoon.id === waarde)?.naam ?? ""));

/** De zin die bij de nieuwe versie bewaard wordt: wie wat wijzigde. */
export function redenVoor(veld: Aanpasveld, door: string, nieuw: Record<string, string>, personen: Persoon[]): string {
  if (veld === "draagt") return nieuw.draagt ? `${door} zette dit op ${naamVan(nieuw.draagt, personen)}.` : `${door} haalde weg wie dit draagt.`;
  if (veld === "wanneer") {
    if (!nieuw.wanneer) return `${door} haalde de dag weg.`;
    return `${door} zette dit op ${dagVoluit(nieuw.wanneer)}${nieuw.tijdstip ? ` om ${nieuw.tijdstip}` : ""}.`;
  }
  if (veld === "herhaling") return nieuw.herhaling ? `${door} zette dit op ${HERHALINGNAMEN[nieuw.herhaling as keyof typeof HERHALINGNAMEN] ?? nieuw.herhaling}.` : `${door} zette de herhaling af.`;
  if (veld === "rijdt") return nieuw.rijdt ? `${door} duidde ${naamVan(nieuw.rijdt, personen)} aan om te rijden.` : `${door} haalde weg wie rijdt.`;
  if (veld === "mee") return nieuw.mee ? `${door} paste aan wat mee moet: ${nieuw.mee}.` : `${door} haalde weg wat mee moet.`;
  if (veld === "titel") return `${door} paste de titel aan.`;
  if (veld === "links") return nieuw.links ? `${door} paste de links aan.` : `${door} haalde de links weg.`;
  return `${door} paste de uitleg aan.`;
}

/** Wat er tussen twee versies verschilt, in gewone woorden: voor de melding na een verbetering. */
export function verschil(oud: Kaart, nieuw: Kaart, personen: Persoon[], hubnaam?: string): string[] {
  const uit: string[] = [];
  const extraOud = leesExtra(oud.kenmerken, personen);
  const extraNieuw = leesExtra(nieuw.kenmerken, personen);
  if (oud.titel !== nieuw.titel) uit.push(`de titel werd “${nieuw.titel}”`);
  if (oud.wanneer !== nieuw.wanneer) uit.push(nieuw.wanneer ? `de dag werd ${dagVoluit(nieuw.wanneer)}` : "de dag is weg");
  if ((oud.tijdstip ?? "").slice(0, 5) !== (nieuw.tijdstip ?? "").slice(0, 5)) uit.push(nieuw.tijdstip ? `het uur werd ${nieuw.tijdstip.slice(0, 5)}` : "het uur is weg");
  if (oud.herhaling !== nieuw.herhaling) uit.push(nieuw.herhaling ? `het komt ${HERHALINGNAMEN[nieuw.herhaling]} terug` : "het komt niet meer terug");
  if (draagtTekst(oud, personen) !== draagtTekst(nieuw, personen)) uit.push(draagtTekst(nieuw, personen) ? `${draagtTekst(nieuw, personen, hubnaam)} draagt het` : "niemand draagt het nog");
  if (extraOud.rijdt !== extraNieuw.rijdt) uit.push(extraNieuw.rijdt ? `${naamVan(extraNieuw.rijdt, personen)} rijdt` : "niemand rijdt nog");
  if (extraOud.mee.join("|") !== extraNieuw.mee.join("|")) uit.push(extraNieuw.mee.length > 0 ? `mee: ${extraNieuw.mee.join(", ")}` : "er moet niets meer mee");
  if ((oud.tekst ?? "") !== (nieuw.tekst ?? "")) uit.push("de uitleg is aangepast");
  if (oud.soort !== nieuw.soort) uit.push("het soort kaart is gewijzigd");
  return uit;
}

/**
 * Wat er tussen twee versies verschilt, zo kort als kan: voor naast een kaart
 * in het gesprek. Zegt hoe het was waar dat het snelst leest ("dag: was za 19
 * dec"), en anders enkel wat aangepast is.
 */
export function verschilKort(oud: Kaart, nieuw: Kaart, personen: Persoon[], vandaag: string, hubnaam?: string): string[] {
  const uit: string[] = [];
  const extraOud = leesExtra(oud.kenmerken, personen);
  const extraNieuw = leesExtra(nieuw.kenmerken, personen);
  if (oud.wanneer !== nieuw.wanneer) uit.push(oud.wanneer ? `dag: was ${dagKort(oud.wanneer, vandaag)}` : "dag erbij");
  const uur = (kaart: Kaart) => (kaart.tijdstip ?? "").slice(0, 5);
  if (uur(oud) !== uur(nieuw)) uit.push(uur(oud) ? `uur: was ${uur(oud)}` : "uur erbij");
  if (oud.herhaling !== nieuw.herhaling) uit.push(nieuw.herhaling ? `komt nu ${HERHALINGNAMEN[nieuw.herhaling]} terug` : "komt niet meer terug");
  if (draagtTekst(oud, personen) !== draagtTekst(nieuw, personen)) uit.push(draagtTekst(nieuw, personen) ? `nu op ${draagtTekst(nieuw, personen, hubnaam)}` : "niemand draagt het nog");
  if (extraOud.rijdt !== extraNieuw.rijdt) uit.push(extraNieuw.rijdt ? `${naamVan(extraNieuw.rijdt, personen)} rijdt nu` : "niemand rijdt nog");
  if (extraOud.mee.join("|") !== extraNieuw.mee.join("|")) uit.push("wat mee moet");
  if (oud.titel !== nieuw.titel) uit.push("titel");
  if ((oud.tekst ?? "") !== (nieuw.tekst ?? "")) uit.push("uitleg");
  if (linkregels(leesLinks(oud.kenmerken)) !== linkregels(leesLinks(nieuw.kenmerken))) uit.push("links");
  return uit;
}

/* ------------------------------------------------------------------ */
/* Iemand aanduiden, en zeggen dat het niet gaat                       */
/* ------------------------------------------------------------------ */

/** Wat er in het gesprek bij een toewijzing bewaard wordt. */
export interface Toewijzing {
  kaart_id: string;
  titel: string;
  /** Wie het toewees. */
  door: string;
  /** Aan wie: een persoon, of "samen". */
  aan: string;
  staat: "open" | "geweigerd" | "aanvaard";
  /** Wie zei dat het niet gaat. */
  geweigerd_door?: string;
  /** Wie zei dat hij het neemt. */
  aanvaard_door?: string;
}

export function leesToewijzing(gegevens: unknown): Toewijzing | null {
  const ruw = (gegevens as { toewijzing?: unknown } | null)?.toewijzing as Partial<Toewijzing> | undefined;
  if (!ruw || typeof ruw.kaart_id !== "string" || typeof ruw.door !== "string" || typeof ruw.aan !== "string") return null;
  return {
    kaart_id: ruw.kaart_id,
    titel: typeof ruw.titel === "string" ? ruw.titel : "",
    door: ruw.door,
    aan: ruw.aan,
    staat: ruw.staat === "geweigerd" ? "geweigerd" : ruw.staat === "aanvaard" ? "aanvaard" : "open",
    ...(typeof ruw.geweigerd_door === "string" ? { geweigerd_door: ruw.geweigerd_door } : {}),
    ...(typeof ruw.aanvaard_door === "string" ? { aanvaard_door: ruw.aanvaard_door } : {}),
  };
}

/** Of een toewijzing iemand anders treft dan wie ze deed: dan komt er een bericht in het gesprek. */
export function treftAnder(draagt: string, door: string): boolean {
  // Wat de assistent draagt, treft niemand: daar valt niets te aanvaarden of te weigeren.
  if (draagt === "hub" || draagt.startsWith("hub:")) return false;
  return draagt === "samen" || (draagt !== "" && draagt !== door);
}

/** Of deze persoon kan antwoorden, met "ik neem het" of "dat gaat niet": wie het kreeg, en bij "samen" de ander. */
export function magWeigeren(toewijzing: Toewijzing, kijker: string): boolean {
  if (toewijzing.staat !== "open") return false;
  return toewijzing.aan === "samen" ? toewijzing.door !== kijker : toewijzing.aan === kijker;
}
