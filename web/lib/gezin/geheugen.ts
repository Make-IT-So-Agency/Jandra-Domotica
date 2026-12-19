/**
 * Het geheugen van Gezin, het deel zonder databank: wat een kaart, een bron en
 * een ding zijn, hoe een formulier een kaart wordt, en de regels over wie wat
 * mag. Zie tests/gezin-geheugen.test.ts.
 *
 * De regel "enkel voor mij" wordt in de databank afgedwongen (de functies
 * gezin_kaarten_voor en gezin_dingen_voor krijgen de kijker mee); hier staat
 * enkel wat de schermen nodig hebben om de juiste knoppen te tonen.
 */

import { GEZIN, isDag, type Persoon, type Taak } from "./afspraak";

export const GEHEUGEN = `${GEZIN}/geheugen`;

export const KAARTSOORTEN = ["gebeurtenis", "te_doen", "weetje", "voorkeur", "ritme"] as const;
export type Kaartsoort = (typeof KAARTSOORTEN)[number];

export const KAARTSOORTNAMEN: Record<Kaartsoort, string> = {
  gebeurtenis: "Gebeurtenis",
  te_doen: "Te doen",
  weetje: "Weetje",
  voorkeur: "Voorkeur",
  ritme: "Ritme",
};

/** Voor de filter bovenaan: het meervoud. */
export const KAARTSOORTFILTERS: Record<Kaartsoort, string> = {
  gebeurtenis: "Gebeurtenissen",
  te_doen: "Te doen",
  weetje: "Weetjes",
  voorkeur: "Voorkeuren",
  ritme: "Ritmes",
};

export const HERHALINGEN = ["dagelijks", "wekelijks", "tweewekelijks", "maandelijks", "jaarlijks"] as const;
export type Herhaling = (typeof HERHALINGEN)[number];

export const HERHALINGNAMEN: Record<Herhaling, string> = {
  dagelijks: "elke dag",
  wekelijks: "elke week",
  tweewekelijks: "om de twee weken",
  maandelijks: "elke maand",
  jaarlijks: "elk jaar",
};

export type Zekerheid = "gezegd" | "afgeleid" | "gegokt";
export const ZEKERHEIDNAMEN: Record<Zekerheid, string> = { gezegd: "gezegd", afgeleid: "afgeleid", gegokt: "gegokt" };

export type Kaartstaat = "actief" | "voorgesteld" | "te_bekijken";

export interface Kaart {
  id: string;
  bron_id: string;
  soort: Kaartsoort;
  titel: string;
  tekst: string;
  taak_id: string | null;
  draagt_soort: "persoon" | "samen" | "hub" | null;
  draagt_persoon_id: string | null;
  wanneer: string | null;
  tijdstip: string | null;
  herhaling: Herhaling | null;
  zekerheid: Zekerheid;
  staat: Kaartstaat;
  geldig_van: string;
  geldig_tot: string | null;
  opgevolgd_door: string | null;
  vervalt_op: string | null;
  citaat: string | null;
  /** Het vrije deel van een kaart. Nu: wie rijdt en wat mee moet (zie leesExtra). */
  kenmerken?: Record<string, unknown> | null;
  created_at: string;
}

export interface Bron {
  id: string;
  kanaal: "geheugen" | "chat" | "mail" | "agenda" | "gezinschat" | "meelezen";
  van_persoon_id: string | null;
  afzender: string | null;
  tekst: string;
  vertrouwen: "zelf_gezegd" | "doorgestuurd" | "van_buiten";
  zichtbaar: "gezin" | "eigenaar";
  soort: "invoer" | "verbetering";
  staat: "te_verwerken" | "verwerkt" | "mislukt";
  created_at: string;
}

export interface Ding {
  id: string;
  naam: string;
  soort: string | null;
  samengevoegd_met: string | null;
  /** Enkel zichtbaar voor wie het ingaf. */
  prive: boolean;
  bijnamen: string[];
  /** De namen van de dingen die in dit ding opgingen. */
  opgegaan: string[];
  /** Hoeveel kaarten nu gelden en voor de kijker zichtbaar zijn. */
  kaarten: number;
}

export interface Verband {
  id: string;
  van_ding_id: string;
  naar_ding_id: string;
  soort: string;
  geldig_van: string | null;
  geldig_tot: string | null;
}

export const KANAALNAMEN: Record<Bron["kanaal"], string> = {
  geheugen: "ingegeven in Geheugen",
  chat: "gezegd in de chat",
  mail: "uit een mail",
  agenda: "uit de agenda",
  gezinschat: "gezegd in de gezinschat",
  meelezen: "meegelezen uit een ander deel van de app",
};

export const VERTROUWENNAMEN: Record<Bron["vertrouwen"], string> = {
  zelf_gezegd: "zelf gezegd",
  doorgestuurd: "doorgestuurd",
  van_buiten: "van buiten",
};

export function isKaartsoort(waarde: string): waarde is Kaartsoort {
  return (KAARTSOORTEN as readonly string[]).includes(waarde);
}

export function isHerhaling(waarde: string): waarde is Herhaling {
  return (HERHALINGEN as readonly string[]).includes(waarde);
}

/** Een nummer zoals de databank het geeft; houdt al de rest buiten een vraag aan de databank. */
export function isNummer(waarde: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(waarde);
}

/**
 * Of een kaart voorbij is op een dag: verbeterd, afgesloten, of een
 * gebeurtenis van een vroegere dag. Voorbij is niet weg: het blijft vindbaar.
 * De databank gebruikt dezelfde regel in gezin_kaarten_voor.
 */
export function isVoorbij(kaart: Pick<Kaart, "soort" | "wanneer" | "geldig_tot" | "opgevolgd_door">, dag: string): boolean {
  if (kaart.opgevolgd_door) return true;
  if (kaart.geldig_tot && kaart.geldig_tot < dag) return true;
  return kaart.soort === "gebeurtenis" && kaart.wanneer !== null && kaart.wanneer < dag;
}

const WEEKDAGEN = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
const MAANDEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

/** Een dag voluit, met de weekdag erbij: "dinsdag 15 december 2026". De code rekent de weekdag uit, niemand anders. */
export function dagVoluit(dag: string): string {
  const [jaar, maand, nummer] = dag.split("-").map(Number);
  const weekdag = new Date(Date.UTC(jaar, maand - 1, nummer)).getUTCDay();
  return `${WEEKDAGEN[weekdag]} ${nummer} ${MAANDEN[maand - 1]} ${jaar}`;
}

/** Wanneer een kaart speelt, in één regel; leeg als ze geen dag heeft. */
export function wanneerTekst(kaart: Pick<Kaart, "wanneer" | "tijdstip" | "herhaling">): string {
  const delen: string[] = [];
  if (kaart.herhaling) delen.push(HERHALINGNAMEN[kaart.herhaling]);
  if (kaart.wanneer) delen.push(kaart.herhaling ? `vanaf ${dagVoluit(kaart.wanneer)}` : dagVoluit(kaart.wanneer));
  if (kaart.tijdstip) delen.push(`om ${kaart.tijdstip.slice(0, 5)}`);
  return delen.join(" ");
}

/** Hoe de assistent heet als drager zolang niemand zijn eigen naam meegeeft. */
export const HUBDRAGER = "De hub";

/** Wie een kaart draagt, in één woord; leeg als niemand aangeduid is. */
export function draagtTekst(kaart: Pick<Kaart, "draagt_soort" | "draagt_persoon_id">, personen: Persoon[], hubnaam: string = HUBDRAGER): string {
  if (kaart.draagt_soort === "samen") return "Samen";
  if (kaart.draagt_soort === "hub") return hubnaam;
  if (kaart.draagt_soort === "persoon") return personen.find((persoon) => persoon.id === kaart.draagt_persoon_id)?.naam ?? "";
  return "";
}

/** Hoeveel dingen "mee" hoogstens telt, en hoe lang één ding mag zijn. */
export const MAX_MEE = 10;
export const MAX_MEE_LENGTE = 60;

/** Wat een afspraak meer zegt dan wanneer en wie: wie rijdt en wat mee moet. */
export interface Extra {
  /** Het nummer van de volwassene die rijdt. */
  rijdt: string | null;
  mee: string[];
}

/** Maakt een lijst van wat mee moet proper: korte woorden, geen dubbels, hoogstens tien. */
export function schoonMee(lijst: unknown): string[] {
  const uit: string[] = [];
  for (const deel of Array.isArray(lijst) ? lijst : []) {
    if (typeof deel !== "string") continue;
    const woord = deel.trim().replace(/\s+/g, " ").slice(0, MAX_MEE_LENGTE);
    if (woord && !uit.some((bestaand) => bestaand.toLowerCase() === woord.toLowerCase())) uit.push(woord);
  }
  return uit.slice(0, MAX_MEE);
}

/** Leest wie rijdt en wat mee moet uit het vrije deel van een kaart. Wie rijdt, moet een volwassene van het gezin zijn. */
export function leesExtra(kenmerken: unknown, personen: Persoon[]): Extra {
  const ruw = typeof kenmerken === "object" && kenmerken !== null ? (kenmerken as { rijdt?: unknown; mee?: unknown }) : {};
  const rijdt = personen.find((persoon) => persoon.id === ruw.rijdt && persoon.soort === "volwassene");
  return { rijdt: rijdt?.id ?? null, mee: schoonMee(ruw.mee) };
}

/** Hoeveel dagen vooraf een ritme of iets te doen op Vandaag komt. Standaard de avond ervoor. */
export type Vooraf = 0 | 1 | 3 | 7;

export function leesVooraf(kenmerken: unknown): Vooraf {
  const ruw = typeof kenmerken === "object" && kenmerken !== null ? (kenmerken as { vooraf?: unknown }).vooraf : undefined;
  return ruw === 0 || ruw === 3 || ruw === 7 ? ruw : 1;
}

/** Een link bij een kaart: naar het bericht op de site van wie het stuurde. */
export interface Kaartlink {
  tekst: string;
  url: string;
}

export const MAX_LINKS = 8;

/** Leest de links van een kaart. Enkel https, zonder naam en wachtwoord in het adres. */
export function leesLinks(kenmerken: unknown): Kaartlink[] {
  const ruw = typeof kenmerken === "object" && kenmerken !== null ? (kenmerken as { links?: unknown }).links : undefined;
  const uit: Kaartlink[] = [];
  for (const deel of Array.isArray(ruw) ? ruw : []) {
    if (typeof deel !== "object" || deel === null) continue;
    const { tekst, url } = deel as { tekst?: unknown; url?: unknown };
    if (typeof url !== "string" || url.length > 600) continue;
    try {
      const adres = new URL(url);
      if (adres.protocol !== "https:" || adres.username || adres.password) continue;
    } catch {
      continue;
    }
    uit.push({ tekst: typeof tekst === "string" && tekst.trim() ? tekst.trim().replace(/\s+/g, " ").slice(0, 200) : linknaam(url), url });
    if (uit.length >= MAX_LINKS) break;
  }
  return uit;
}

const geldigeLink = (url: string): boolean => {
  if (url.length > 600) return false;
  try {
    const adres = new URL(url);
    return adres.protocol === "https:" && !adres.username && !adres.password && adres.hostname.includes(".");
  } catch {
    return false;
  }
};

/** De naam waaronder een link getoond wordt als niemand er een gaf: de site, zonder "www.". */
export const linknaam = (url: string): string => new URL(url).hostname.replace(/^www\./, "");

/** De webadressen in een stuk tekst, elk één keer, in de volgorde waarin ze staan. Leestekens op het einde horen er niet bij. */
export function vindLinks(tekst: string): string[] {
  const uit: string[] = [];
  for (const ruw of tekst.match(/https:\/\/[^\s<>"“”‘’]+/gi) ?? []) {
    const url = ruw.replace(/[.,;:!?)\]}'…]+$/, "");
    if (geldigeLink(url) && !uit.includes(url)) uit.push(url);
    if (uit.length >= MAX_LINKS) break;
  }
  return uit;
}

/** De tekst zonder de webadressen erin, en zonder het woordje "Link:" dat ervoor stond. */
export function zonderLinks(tekst: string): string {
  return tekst
    .replace(/(?:\b(?:link|links|url|zie)\s*:\s*)?https:\/\/[^\s<>"“”‘’]+/gi, (stuk) => {
      // Het leesteken dat de zin afsloot, blijft staan.
      const slot = stuk.match(/[.,;:!?)\]}'…]+$/)?.[0] ?? "";
      return /[.!?]/.test(slot) ? slot.replace(/[^.!?]/g, "").slice(0, 1) : "";
    })
    .replace(/[ \t]+([.,;:!?])/g, "$1")
    .replace(/([.!?])\1+/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * De links van een kaart, voor het veld Links: één per regel, het adres
 * eerst en daarna eventueel hoe de link heet.
 */
export function linkregels(links: Kaartlink[]): string {
  return links.map((link) => (link.tekst && link.tekst !== linknaam(link.url) && link.tekst !== new URL(link.url).hostname ? `${link.url} ${link.tekst}` : link.url)).join("\n");
}

/**
 * Leest het veld Links: één link per regel, het adres eerst, en daarna
 * eventueel een naam. Geeft een zin terug als een regel geen adres is dat met
 * https:// begint.
 */
export function leesLinkveld(tekst: string): Kaartlink[] | string {
  const uit: Kaartlink[] = [];
  for (const regel of tekst.split(/\r?\n/).map((deel) => deel.trim()).filter(Boolean)) {
    const [url, ...rest] = regel.split(/\s+/);
    if (!geldigeLink(url)) return `“${regel.slice(0, 60)}” is geen link: begin met https://, één link per regel.`;
    if (uit.some((link) => link.url === url)) continue;
    if (uit.length >= MAX_LINKS) return `Hoogstens ${MAX_LINKS} links per kaart.`;
    uit.push({ url, tekst: rest.join(" ").slice(0, 200) || linknaam(url) });
  }
  return uit;
}

/** Alle links van een kaart: die in het veld Links, en de adressen die nog in de uitleg staan. */
export function linksVan(kaart: Pick<Kaart, "tekst" | "kenmerken">): Kaartlink[] {
  const uit = leesLinks(kaart.kenmerken);
  for (const url of vindLinks(kaart.tekst ?? "")) {
    if (uit.length >= MAX_LINKS) break;
    // Een adres dat de AI afkapte en dat voluit in het veld staat, telt niet nog eens.
    if (!uit.some((link) => link.url === url || link.url.startsWith(url))) uit.push({ url, tekst: linknaam(url) });
  }
  return uit;
}

/**
 * Wat een nieuwe versie van een kaart meeneemt van de vorige, ook als het
 * formulier of de AI er niets over zegt: hoeveel dagen vooraf ze getoond
 * wordt, en de links en de afzender van een melding.
 */
export function metVooraf(nieuw: Record<string, unknown>, oud: unknown): Record<string, unknown> {
  const vooraf = leesVooraf(oud);
  const uit: Record<string, unknown> = vooraf === 1 || "vooraf" in nieuw ? { ...nieuw } : { ...nieuw, vooraf };
  const links = leesLinks(oud);
  if (links.length > 0 && !("links" in uit)) uit.links = links;
  const melding = typeof oud === "object" && oud !== null ? (oud as { melding?: unknown }).melding : undefined;
  if (typeof melding === "string" && !("melding" in uit)) uit.melding = melding;
  const onderwerpen = typeof oud === "object" && oud !== null ? (oud as { onderwerpen?: unknown }).onderwerpen : undefined;
  if (Array.isArray(onderwerpen) && !("onderwerpen" in uit)) uit.onderwerpen = onderwerpen.filter((deel) => typeof deel === "string").slice(0, MAX_LINKS);
  // Wat de assistent met de kaart doet, blijft staan. Wie de kaart schrijft, haalt het weg als hij ze niet meer draagt.
  const hub = typeof oud === "object" && oud !== null ? (oud as { hub?: unknown }).hub : undefined;
  if (hub && typeof hub === "object" && !("hub" in uit)) uit.hub = hub;
  return uit;
}

/** Het vrije deel zoals het bewaard wordt: enkel wat ingevuld is. */
export function maakKenmerken(extra: Extra): Record<string, unknown> {
  return { ...(extra.rijdt ? { rijdt: extra.rijdt } : {}), ...(extra.mee.length > 0 ? { mee: extra.mee } : {}) };
}

/** "Jan rijdt · mee: zwemzak, handdoek", of leeg. */
export function extraTekst(kaart: Pick<Kaart, "kenmerken">, personen: Persoon[]): string {
  const extra = leesExtra(kaart.kenmerken, personen);
  const rijdt = personen.find((persoon) => persoon.id === extra.rijdt)?.naam;
  return [rijdt ? `${rijdt} rijdt` : "", extra.mee.length > 0 ? `mee: ${extra.mee.join(", ")}` : ""].filter(Boolean).join(" · ");
}

/** Een dag in het kort: "vandaag", "morgen", of "zo 20 dec" (met het jaar erbij als het een ander jaar is). */
export function dagKort(dag: string, vandaag: string): string {
  if (dag === vandaag) return "vandaag";
  const [jaar, maand, nummer] = dag.split("-").map(Number);
  const dit = Date.UTC(jaar, maand - 1, nummer);
  const [j, m, n] = vandaag.split("-").map(Number);
  if (dit - Date.UTC(j, m - 1, n) === 86_400_000) return "morgen";
  return `${WEEKDAGEN[new Date(dit).getUTCDay()].slice(0, 2)} ${nummer} ${MAANDEN[maand - 1].slice(0, 3)}${jaar === j ? "" : ` ${jaar}`}`;
}

/**
 * De regel onder de titel waar weinig plaats is, zoals in het gesprek: enkel
 * wat je nodig hebt om de kaart te plaatsen. Wie het draagt staat er niet in:
 * dat toont het knopje ernaast. "Te doen" en "gebeurtenis" evenmin: de dag
 * zegt genoeg.
 */
export function kortOnder(kaart: Kaart, personen: Persoon[], vandaag: string): string {
  const delen: string[] = [];
  if (kaart.soort !== "te_doen" && kaart.soort !== "gebeurtenis") delen.push(KAARTSOORTNAMEN[kaart.soort].toLowerCase());
  if (kaart.herhaling) delen.push(HERHALINGNAMEN[kaart.herhaling]);
  if (kaart.wanneer) delen.push(`${kaart.herhaling ? "vanaf " : ""}${dagKort(kaart.wanneer, vandaag)}${kaart.tijdstip ? ` ${kaart.tijdstip.slice(0, 5)}` : ""}`);
  const extra = extraTekst(kaart, personen);
  if (extra) delen.push(extra);
  if (kaart.vervalt_op) delen.push(`vervalt ${dagKort(kaart.vervalt_op, vandaag)}`);
  if (kaart.zekerheid === "gegokt") delen.push("onzeker");
  if (kaart.staat === "voorgesteld") delen.push("voorgesteld");
  if (kaart.staat === "te_bekijken") delen.push("te bekijken");
  return delen.join(" · ");
}

/** Wat het blokje vóór een kaart toont: de dag, of bij gebrek daaraan wat voor kaart het is. */
export type Dagblok =
  | { soort: "dag"; vandaag: boolean; weekdag: string; nummer: number; maand: string | null }
  | { soort: "ritme" | "doen" | "weetje" | "voorkeur" };

/**
 * Het blokje vóór een kaart, zoals in een agenda. Een kaart die terugkomt
 * toont het teken van een ritme: haar dag is enkel de eerste keer. De maand
 * staat er enkel bij als het een andere is dan die van vandaag.
 */
export function dagblok(kaart: Pick<Kaart, "soort" | "wanneer" | "herhaling">, vandaag: string): Dagblok {
  if (kaart.herhaling || kaart.soort === "ritme") return { soort: "ritme" };
  if (kaart.wanneer) {
    const [jaar, maand, nummer] = kaart.wanneer.split("-").map(Number);
    const weekdag = WEEKDAGEN[new Date(Date.UTC(jaar, maand - 1, nummer)).getUTCDay()].slice(0, 2);
    return { soort: "dag", vandaag: kaart.wanneer === vandaag, weekdag, nummer, maand: kaart.wanneer.slice(0, 7) === vandaag.slice(0, 7) ? null : MAANDEN[maand - 1].slice(0, 3) };
  }
  if (kaart.soort === "weetje") return { soort: "weetje" };
  if (kaart.soort === "voorkeur") return { soort: "voorkeur" };
  return { soort: "doen" };
}

/** Hoe het blokje heet voor wie het niet ziet. */
export function dagblokTekst(blok: Dagblok, kaart: Pick<Kaart, "wanneer">): string {
  if (blok.soort === "dag") return blok.vandaag ? "vandaag" : dagVoluit(kaart.wanneer!);
  return { ritme: "komt terug", doen: "te doen, zonder dag", weetje: "weetje", voorkeur: "voorkeur" }[blok.soort];
}

/**
 * De regel onder de titel naast zo'n blokje: wat het blokje en het knopje van
 * de drager niet al zeggen. Het uur, de herhaling, wie rijdt en wat mee moet,
 * en twijfel die ertoe doet.
 */
export function onderNaastBlok(kaart: Kaart, personen: Persoon[], vandaag: string): string {
  const delen: string[] = [];
  if (kaart.herhaling) delen.push(`${HERHALINGNAMEN[kaart.herhaling]}${kaart.wanneer ? `, vanaf ${dagKort(kaart.wanneer, vandaag)}` : ""}`);
  if (kaart.tijdstip) delen.push(kaart.tijdstip.slice(0, 5));
  const extra = extraTekst(kaart, personen);
  if (extra) delen.push(extra);
  if (kaart.vervalt_op) delen.push(`vervalt ${dagKort(kaart.vervalt_op, vandaag)}`);
  if (kaart.zekerheid === "gegokt") delen.push("onzeker");
  if (kaart.staat === "voorgesteld") delen.push("voorgesteld");
  if (kaart.staat === "te_bekijken") delen.push("te bekijken");
  return delen.join(" · ");
}

/** De regel onder de titel in een lijst: soort, wanneer, wie, en wat opvalt. */
export function ondertitel(kaart: Kaart, personen: Persoon[], dag: string, hubnaam: string = HUBDRAGER): string {
  const delen = [KAARTSOORTNAMEN[kaart.soort].toLowerCase(), wanneerTekst(kaart), draagtTekst(kaart, personen, hubnaam), extraTekst(kaart, personen)];
  if (kaart.vervalt_op) delen.push(`vervalt op ${dagVoluit(kaart.vervalt_op)}`);
  if (kaart.zekerheid !== "gezegd") delen.push(ZEKERHEIDNAMEN[kaart.zekerheid]);
  if (kaart.staat === "voorgesteld") delen.push("voorgesteld");
  if (kaart.staat === "te_bekijken") delen.push("te bekijken");
  if (isVoorbij(kaart, dag)) delen.push(kaart.opgevolgd_door ? "verbeterd" : "voorbij");
  return delen.filter(Boolean).join(" · ");
}

/** "Finn, de school ; Finn" wordt ["Finn", "de school"]: zonder dubbels, zonder lege namen. */
export function splitsDingen(tekst: string): string[] {
  const gezien = new Set<string>();
  const namen: string[] = [];
  for (const deel of tekst.split(/[,;\n]/)) {
    const naam = deel.trim().replace(/\s+/g, " ").slice(0, 80);
    if (!naam || gezien.has(naam.toLowerCase())) continue;
    gezien.add(naam.toLowerCase());
    namen.push(naam);
  }
  return namen.slice(0, 12);
}

/** Wat het formulier van een kaart oplevert, klaar voor de databank. */
export interface Kaartgegevens {
  soort: Kaartsoort;
  titel: string;
  tekst: string;
  taak_id: string | null;
  draagt_soort: "persoon" | "samen" | "hub" | null;
  draagt_persoon_id: string | null;
  wanneer: string | null;
  tijdstip: string | null;
  herhaling: Herhaling | null;
  vervalt_op: string | null;
  /** Wie rijdt en wat mee moet. Niet meegegeven bij een verbetering: dan blijft wat de kaart had. */
  kenmerken?: Record<string, unknown>;
}

export interface Kaartformulier {
  gegevens: Kaartgegevens;
  dingen: string[];
}

/**
 * Leest het formulier van een kaart. Geeft een zin terug als er iets aan
 * scheelt. Wie draagt, moet een volwassene zijn; de taak moet bestaan.
 */
export function leesKaartformulier(
  veld: (naam: string) => string,
  personen: Persoon[],
  taken: Pick<Taak, "id">[],
): Kaartformulier | string {
  const soort = veld("soort");
  const titel = veld("titel").trim().replace(/\s+/g, " ");
  const tekst = veld("tekst").trim();
  const wanneer = veld("wanneer");
  const tijdstip = veld("tijdstip");
  const herhaling = veld("herhaling");
  const vervaltOp = veld("vervalt_op");
  const taak = veld("taak");
  const draagt = veld("draagt");
  const rijdt = veld("rijdt");
  const mee = veld("mee");
  const links = leesLinkveld(veld("links"));
  if (typeof links === "string") return links;

  if (!isKaartsoort(soort)) return "Kies wat het is: een gebeurtenis, iets te doen, een weetje, een voorkeur of een ritme.";
  if (!titel) return "Geef het een titel.";
  if (titel.length > 200) return "De titel is te lang: hoogstens 200 tekens.";
  if (tekst.length > 4000) return "De tekst is te lang: hoogstens 4000 tekens.";
  if (wanneer && !isDag(wanneer)) return "Die dag bestaat niet.";
  if (vervaltOp && !isDag(vervaltOp)) return "De dag waarop het vervalt, bestaat niet.";
  if (tijdstip && !/^([01]\d|2[0-3]):[0-5]\d$/.test(tijdstip)) return "Dat uur bestaat niet.";
  if (tijdstip && !wanneer) return "Een uur zonder dag zegt niets: kies ook een dag.";
  if (herhaling && !isHerhaling(herhaling)) return "Kies hoe vaak het terugkomt.";
  if (soort === "gebeurtenis" && !wanneer) return "Een gebeurtenis heeft een dag nodig.";
  if (soort === "ritme" && !herhaling) return "Een ritme komt terug: kies hoe vaak.";
  if (taak && !taken.some((kandidaat) => kandidaat.id === taak)) return "Die taak bestaat niet meer.";
  if (rijdt && !personen.some((kandidaat) => kandidaat.id === rijdt && kandidaat.soort === "volwassene")) return "Kies wie rijdt uit de lijst.";
  if ((rijdt || mee.trim()) && !wanneer) return "Wie rijdt en wat mee moet, hoort bij een dag: kies ook een dag.";

  let draagtSoort: Kaartgegevens["draagt_soort"] = null;
  let draagtPersoon: string | null = null;
  if (draagt === "samen") {
    draagtSoort = "samen";
  } else if (draagt === "hub") {
    // Enkel om te behouden wat al zo stond: wat de assistent ermee doet, reist mee in de kenmerken.
    draagtSoort = "hub";
  } else if (draagt) {
    const persoon = personen.find((kandidaat) => kandidaat.id === draagt && kandidaat.soort === "volwassene");
    if (!persoon) return "Kies wie het draagt uit de lijst.";
    draagtSoort = "persoon";
    draagtPersoon = persoon.id;
  }

  return {
    gegevens: {
      soort,
      titel,
      tekst,
      taak_id: taak || null,
      draagt_soort: draagtSoort,
      draagt_persoon_id: draagtPersoon,
      wanneer: wanneer || null,
      tijdstip: tijdstip || null,
      herhaling: herhaling ? (herhaling as Herhaling) : null,
      vervalt_op: vervaltOp || null,
      kenmerken: { ...maakKenmerken({ rijdt: rijdt || null, mee: schoonMee(mee.split(/[,;\n]/)) }), links },
    },
    dingen: splitsDingen(veld("dingen")),
  };
}

/** Of deze persoon mag kiezen wie de kaart ziet: enkel wie de bron zelf ingaf. */
export function magZichtbaarheidKiezen(bron: Pick<Bron, "van_persoon_id">, persoonId: string): boolean {
  return bron.van_persoon_id === persoonId;
}

/**
 * Of twee dingen samengevoegd mogen worden, en zo niet, waarom niet. Het ding
 * dat opgaat mag zelf niets in zich hebben, en het doel mag zelf niet opgegaan
 * zijn: zo blijft samenvoegen één stap, die je terug kan draaien.
 */
export function magSamenvoegen(bron: Ding, doel: Ding): string | null {
  if (bron.id === doel.id) return "Een ding kan niet in zichzelf opgaan.";
  if (bron.samengevoegd_met) return `${bron.naam} is al samengevoegd. Maak dat eerst los.`;
  if (doel.samengevoegd_met) return `${doel.naam} is zelf samengevoegd met iets anders. Kies dat andere ding.`;
  if (bron.opgegaan.length > 0) return `In ${bron.naam} zijn al dingen opgegaan (${bron.opgegaan.join(", ")}). Maak die eerst los.`;
  if (bron.prive !== doel.prive) return "Een ding dat enkel voor jou is, kan niet opgaan in een ding van het gezin, of omgekeerd.";
  return null;
}

/** Of een verband tussen twee dingen geldt op een dag. */
export function verbandGeldt(verband: Pick<Verband, "geldig_van" | "geldig_tot">, dag: string): boolean {
  return (!verband.geldig_van || verband.geldig_van <= dag) && (!verband.geldig_tot || verband.geldig_tot >= dag);
}
