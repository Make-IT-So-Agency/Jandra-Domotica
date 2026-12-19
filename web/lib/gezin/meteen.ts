/**
 * Meldingen die meteen vertrekken als er in het gesprek iets gebeurt, naast
 * de bundel van 's ochtends en 's avonds. Hier staan enkel de regels: wie
 * krijgt wat, en wanneer blijft het stil. Versturen gebeurt elders.
 */

export type Meteensoort =
  /** Iemand noemt je met een apenstaartje. */
  | "genoemd"
  /** Een vraag aan jou, met ja en nee op de melding. */
  | "vraag"
  /** Iemand zette iets op jou. */
  | "toewijzing"
  /** De ander antwoordt op je vraag, of neemt of weigert wat je op hem zette. */
  | "antwoord"
  /** De assistent ziet iets dat botst, of stelt voor de afspraak te wijzigen. */
  | "assistent"
  /** De assistent antwoordt op wat je zelf schreef. */
  | "eigen"
  /** De ander antwoordt op een bericht van jou, of reageert erop met een emoji. */
  | "reactie"
  /** Een gewoon bericht van de ander. */
  | "bericht";

/** Wat iemand op de pagina Meldingen aan of uit zet. */
export interface Meteenkeuzes {
  vraag: boolean;
  toewijzing: boolean;
  antwoord: boolean;
  assistent: boolean;
  reactie: boolean;
  bericht: boolean;
}

export const ALLES_METEEN: Meteenkeuzes = { vraag: true, toewijzing: true, antwoord: true, assistent: true, reactie: true, bericht: true };

export const STIL_VANAF = 22;
export const STIL_TOT = 7;

/** Tussen 22 en 7 uur blijft het stil. Wat dan gebeurt, staat in de bundel van de ochtend. */
export function isStil(uur: number): boolean {
  return uur >= STIL_VANAF || uur < STIL_TOT;
}

/** Zo lang na de laatste keer dat het gesprek ververste, telt het nog als open. Het ververst om de paar seconden. */
export const OPEN_SECONDEN = 30;

/** Of iemand het gesprek nu open heeft staan: dan ziet hij het daar. */
export function gesprekOpen(gelezenTot: string | null | undefined, nu: Date): boolean {
  if (!gelezenTot) return false;
  const tijd = new Date(gelezenTot).getTime();
  return Number.isFinite(tijd) && nu.getTime() - tijd < OPEN_SECONDEN * 1000;
}

export interface Meteenstand {
  keuzes: Meteenkeuzes;
  /** Het uur in België, 0 tot 23. */
  uur: number;
  /** Of het gesprek bij deze persoon open staat. */
  open: boolean;
  /** Of er sinds het laatste bezoek al een melding "nieuw bericht" vertrok. */
  alGemeld: boolean;
}

/**
 * Of deze melding nu vertrekt.
 *
 * - Wie je bij naam noemt, vraagt er zelf om: dat komt altijd, ook 's nachts.
 * - Al de rest zwijgt tussen 22 en 7 uur, en volgt wat je zelf koos.
 * - Een antwoord van de assistent op je eigen bericht komt enkel als je het
 *   gesprek intussen sloot.
 * - Een gewoon bericht meldt zich één keer; daarna blijft het stil tot je
 *   het gesprek opende.
 * - Een antwoord op jouw bericht komt elke keer, tenzij je het gesprek open
 *   hebt staan.
 */
export function magMeteen(soort: Meteensoort, stand: Meteenstand): boolean {
  if (soort === "genoemd") return true;
  if (isStil(stand.uur)) return false;
  if (soort === "eigen") return stand.keuzes.assistent && !stand.open;
  if (soort === "reactie") return stand.keuzes.reactie && !stand.open;
  if (soort === "bericht") return stand.keuzes.bericht && !stand.open && !stand.alGemeld;
  return stand.keuzes[soort];
}

/** Een eigen merk per onderwerp: een vraag met knoppen verdwijnt niet onder een later bericht. */
export function meldmerk(soort: Meteensoort, id?: string): string {
  return id && /^[0-9a-f-]{36}$/i.test(id) ? `${soort}-${id}` : soort;
}

const kort = (tekst: string, lengte = 140) => {
  const net = tekst.trim().replace(/\s+/g, " ");
  return net.length > lengte ? `${net.slice(0, lengte - 1).trimEnd()}…` : net;
};

export interface Knop {
  actie: string;
  titel: string;
}

export const VRAAGKNOPPEN: Knop[] = [
  { actie: "ja", titel: "Ja" },
  { actie: "nee", titel: "Nee" },
];

export const TOEWIJSKNOPPEN: Knop[] = [
  { actie: "aanvaard", titel: "Ok, ik neem het" },
  { actie: "weiger", titel: "Dat gaat niet" },
];

export type Toewijskeuze = "aanvaard" | "weiger";

/** Wat een knop op een melding kan zeggen, per soort. Al de rest weigert de server. */
export function leesMeldantwoord(lijf: unknown): { soort: "vraag"; id: string; keuze: "ja" | "nee" } | { soort: "toewijzing"; id: string; keuze: Toewijskeuze } | null {
  const ruw = lijf as { soort?: unknown; id?: unknown; keuze?: unknown } | null;
  if (!ruw || typeof ruw.id !== "string" || !/^[0-9a-f-]{36}$/i.test(ruw.id)) return null;
  if (ruw.soort === "vraag" && (ruw.keuze === "ja" || ruw.keuze === "nee")) return { soort: "vraag", id: ruw.id, keuze: ruw.keuze };
  if (ruw.soort === "toewijzing" && (ruw.keuze === "aanvaard" || ruw.keuze === "weiger")) return { soort: "toewijzing", id: ruw.id, keuze: ruw.keuze };
  return null;
}

/* De zinnen op de melding. Kort: een melding toont maar een paar regels. */

export const meldtekst = {
  genoemd: (van: string, tekst: string) => ({ titel: `${van} noemt je in het gesprek`, tekst: kort(tekst) }),
  vraag: (van: string, tekst: string) => ({ titel: `${van} vraagt`, tekst: kort(tekst) }),
  toewijzing: (van: string, titel: string, samen: boolean) => ({ titel: samen ? `${van} zette iets op jullie samen` : `${van} zette iets op jou`, tekst: kort(titel) }),
  antwoordOpVraag: (van: string, antwoord: "ja" | "nee", tekst: string) => ({ titel: `${van} zegt ${antwoord}`, tekst: kort(tekst) }),
  aanvaard: (van: string, titel: string) => ({ titel: `${van} neemt het`, tekst: kort(titel) }),
  geweigerd: (van: string, titel: string) => ({ titel: `${van} kan het niet nemen`, tekst: `${kort(titel, 100)} · Wie neemt het?` }),
  botsing: (hub: string, zin: string) => ({ titel: `${hub}: dit botst`, tekst: kort(zin) }),
  voorstel: (hub: string) => ({ titel: `${hub} stelt een wijziging van de afspraak voor`, tekst: "Er verandert niets tot een van jullie bevestigt." }),
  eigen: (hub: string, tekst: string) => ({ titel: `${hub} antwoordde`, tekst: kort(tekst) || "Je bericht is gelezen." }),
  reactie: (van: string, tekst: string, citaat: string) => ({ titel: `${van} antwoordde op jouw bericht`, tekst: `Jij: ${kort(citaat, 60)}\n${kort(tekst, 100)}` }),
  emoji: (van: string, emoji: string, citaat: string) => ({ titel: `${van} reageerde met ${emoji}`, tekst: `Jij: ${kort(citaat, 100)}` }),
  bericht: (van: string, tekst: string) => ({ titel: `${van} in het gesprek`, tekst: kort(tekst) }),
};
