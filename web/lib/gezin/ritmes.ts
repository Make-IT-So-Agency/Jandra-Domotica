/**
 * Ritmes: wat in het gezin terugkomt. Het deel zonder databank: het
 * beginritme dat de hub per taak voorstelt, wanneer een voorstel de eerste
 * keer zou vallen, en hoe een ritme op het scherm komt. Zie
 * tests/gezin-ritmes.test.ts.
 *
 * Een voorstel is geen kennis: het geheugen weet er niets van tot iemand ja
 * zegt. Pas dan wordt het een kaart, gezegd door wie ja zei.
 */

import type { Taak } from "./afspraak";
import { GEZIN } from "./afspraak";
import { HERHALINGNAMEN, type Herhaling, type Kaart } from "./geheugen";
import { plus, volgendeKeer } from "./signalen";

export const RITMES = `${GEZIN}/ritmes`;

/** Eén voorstel uit het beginritme. */
export interface Ritmevoorstel {
  /** Vast en uniek: hiermee onthoudt de hub wat jullie erover beslisten. */
  sleutel: string;
  /** Een stuk van de naam van de taak waar het bij hoort; leeg als er geen taak voor is. */
  taak: string;
  titel: string;
  /** Waarom de hub dit voorstelt, in één zin. */
  reden: string;
  herhaling: Exclude<Herhaling, "dagelijks">;
  /** Bij een jaarlijks ritme: de maand (1 tot 12) waarin de hub het zou zetten. */
  maand?: number;
  /** Bij een wekelijks ritme: de weekdag (0 = zondag). */
  weekdag?: number;
}

const jaar = (sleutel: string, taak: string, maand: number, titel: string, reden: string): Ritmevoorstel => ({ sleutel, taak, titel, reden, herhaling: "jaarlijks", maand });

/**
 * Het beginritme: wat in de meeste gezinnen terugkomt, per taak van blad 1.
 * Bewust kort en zonder de dagelijkse dingen: die hoeft niemand te horen.
 */
export const BEGINRITME: Ritmevoorstel[] = [
  { sleutel: "menu:week", taak: "weekmenu", titel: "Weekmenu maken", reden: "Eén keer per week beslissen wat er gegeten wordt, spaart elke avond de vraag uit.", herhaling: "wekelijks", weekdag: 6 },
  { sleutel: "boodschappen:week", taak: "boodschappen", titel: "Grote boodschappen", reden: "Een vaste dag voor de grote boodschappen.", herhaling: "wekelijks", weekdag: 6 },
  jaar("huis:ketel", "onderhoud huis", 1, "Verwarmingsketel laten nakijken", "Een ketel heeft een periodiek onderhoud nodig; de afspraak maak je best op voorhand."),
  jaar("huis:rookmelders", "onderhoud huis", 10, "Rookmelders testen", "Eén keer per jaar testen en de batterijen nakijken."),
  jaar("huis:goten", "onderhoud huis", 11, "Dakgoten leegmaken", "Na de bladval, voor de winter."),
  jaar("kleding:zomer", "kleding", 3, "Zomerkleding en schoenen nakijken", "Maten nakijken voor het warm wordt: wat is te klein?"),
  jaar("kleding:winter", "kleding", 9, "Winterkleding en schoenen nakijken", "Jassen, laarzen en mutsen passen voor het koud wordt."),
  jaar("school:zomer", "school", 2, "Zomerkampen en opvang voor de zomer boeken", "De inschrijvingen openen vroeg en zijn snel volzet."),
  jaar("school:gerief", "school", 8, "Schoolgerief en boekentassen", "De lijst van de school overlopen voor 1 september."),
  jaar("hobby:inschrijven", "hobby", 6, "Hobby's en sport inschrijven voor volgend schooljaar", "De meeste clubs schrijven in voor de zomer."),
  jaar("dokter:tandarts-voorjaar", "dokter", 3, "Tandarts: controle in het voorjaar", "Twee controles per jaar, voor het hele gezin."),
  jaar("dokter:tandarts-najaar", "dokter", 9, "Tandarts: controle in het najaar", "Twee controles per jaar, voor het hele gezin."),
  jaar("huisdieren:dierenarts", "huisdieren", 4, "Dierenarts: jaarlijkse controle en vaccins", "Eén keer per jaar."),
  { sleutel: "rekeningen:maand", taak: "rekeningen", titel: "Rekeningen nakijken en betalen", reden: "Een vast moment per maand, zodat niets blijft liggen.", herhaling: "maandelijks" },
  jaar("belastingen:aangifte", "belastingen", 6, "Belastingaangifte nakijken en indienen", "De aangifte komt in het voorjaar; de termijn loopt in de zomer af."),
  jaar("contracten:energie", "verzekeringen", 10, "Energiecontract vergelijken", "Eén keer per jaar vergelijken loont meestal."),
  jaar("contracten:verzekeringen", "verzekeringen", 11, "Verzekeringen overlopen", "Klopt wat verzekerd is nog met wat jullie hebben?"),
  { sleutel: "budget:maand", taak: "sparen", titel: "Budget van de maand bekijken", reden: "Kort samen kijken wat erin en eruit ging.", herhaling: "maandelijks" },
  jaar("abonnementen:jaar", "abonnementen", 1, "Abonnementen overlopen: wat mag weg?", "Eén keer per jaar opzeggen wat niemand nog gebruikt."),
  { sleutel: "agenda:weekoverleg", taak: "gezinsagenda", titel: "Weekoverleg: de week overlopen", reden: "Het vaste kwartier per week, met De week erbij.", herhaling: "wekelijks", weekdag: 0 },
  { sleutel: "verjaardagen:maand", taak: "verjaardagen", titel: "Verjaardagen van volgende maand: cadeaus voorzien", reden: "Een maand vooraf kijken wie jarig is, dan komt geen cadeau te laat.", herhaling: "maandelijks" },
  jaar("feest:sinterklaas", "feestdagen", 11, "Sinterklaas voorbereiden", "Brieven, cadeaus en wie waar viert."),
  jaar("feest:kerst", "feestdagen", 12, "Kerst en nieuwjaar voorbereiden", "Wie komt, wat eten jullie, welke cadeaus."),
  jaar("vakantie:zomer", "vakanties", 1, "Zomervakantie plannen en boeken", "Vroeg boeken geeft meer keuze en is vaak goedkoper."),
  jaar("auto:keuring", "", 5, "Autokeuring", "De uitnodiging komt met de post; de dag hangt af van jullie wagen."),
  jaar("auto:onderhoud", "", 5, "Onderhoud van de auto", "Eén keer per jaar, of volgens het boekje van de wagen."),
  jaar("auto:winterbanden", "", 11, "Winterbanden leggen", "Voor de eerste vorst."),
  jaar("auto:zomerbanden", "", 4, "Zomerbanden leggen", "Als de vorst voorbij is."),
];

/** De taak waar een voorstel bij hoort: de eerste actieve taak met dat woord in haar naam. */
export function taakVoor(voorstel: Pick<Ritmevoorstel, "taak">, taken: Taak[]): Taak | null {
  if (!voorstel.taak) return null;
  return taken.find((taak) => taak.actief && taak.naam.toLowerCase().includes(voorstel.taak)) ?? null;
}

const tweeCijfers = (getal: number) => String(getal).padStart(2, "0");

/**
 * De dag waarop een voorstel de eerste keer zou vallen, op of na vandaag:
 * jaarlijks de vijftiende van zijn maand, maandelijks de eerste van de
 * volgende maand, wekelijks de eerstvolgende keer op zijn weekdag. Het is een
 * aanzet: wie ja zegt, kiest zelf de dag.
 */
export function eersteKeer(voorstel: Pick<Ritmevoorstel, "herhaling" | "maand" | "weekdag">, vandaag: string): string {
  const [ditJaar, dezeMaand] = vandaag.split("-").map(Number);
  if (voorstel.herhaling === "jaarlijks") {
    const maand = voorstel.maand ?? dezeMaand;
    const dag = `${ditJaar}-${tweeCijfers(maand)}-15`;
    return dag >= vandaag ? dag : `${ditJaar + 1}-${tweeCijfers(maand)}-15`;
  }
  if (voorstel.herhaling === "maandelijks") {
    return dezeMaand === 12 ? `${ditJaar + 1}-01-01` : `${ditJaar}-${tweeCijfers(dezeMaand + 1)}-01`;
  }
  const nu = new Date(`${vandaag}T00:00:00Z`).getUTCDay();
  const verder = ((voorstel.weekdag ?? 6) - nu + 7) % 7;
  return plus(vandaag, verder === 0 ? 7 : verder);
}

/** Een voorstel dat nog open staat, klaar voor het scherm. */
export interface OpenVoorstel {
  voorstel: Ritmevoorstel;
  taak: Taak | null;
  dag: string;
}

/**
 * Wat nog open staat: de voorstellen waar niemand ja of nee op zei. Een
 * voorstel bij een taak die jullie schrapten, valt weg.
 */
export function openVoorstellen(taken: Taak[], beslist: Set<string>, vandaag: string, alle: Ritmevoorstel[] = BEGINRITME): OpenVoorstel[] {
  const uit: OpenVoorstel[] = [];
  for (const voorstel of alle) {
    if (beslist.has(voorstel.sleutel)) continue;
    const taak = taakVoor(voorstel, taken);
    if (voorstel.taak && !taak) continue;
    uit.push({ voorstel, taak, dag: eersteKeer(voorstel, vandaag) });
  }
  return uit;
}

/** Een ritme dat geldt, klaar voor het scherm. */
export interface Ritmeregel {
  kaart: Kaart;
  /** De eerstvolgende keer, op of na vandaag; leeg bij een dagelijks ritme of een ritme zonder dag. */
  volgende: string | null;
}

/** De ritmes die nu gelden, de dichtste keer eerst. Wat geen volgende keer heeft, komt achteraan. */
export function geldendeRitmes(kaarten: Kaart[], vandaag: string): Ritmeregel[] {
  return kaarten
    .filter((kaart) => kaart.herhaling && kaart.staat === "actief" && !kaart.opgevolgd_door && (!kaart.geldig_tot || kaart.geldig_tot >= vandaag))
    .map((kaart) => ({ kaart, volgende: kaart.wanneer ? volgendeKeer(kaart.wanneer, kaart.herhaling!, vandaag) : null }))
    .sort((a, b) => (a.volgende ?? "9999").localeCompare(b.volgende ?? "9999") || a.kaart.titel.localeCompare(b.kaart.titel, "nl"));
}

/** "elk jaar", "elke week": hoe vaak, in gewone woorden. */
export function hoeVaak(herhaling: Herhaling): string {
  return HERHALINGNAMEN[herhaling];
}

/**
 * Leest wat iemand bij een voorstel invulde voor hij ja zei: de dag en hoe
 * vaak. Geeft een zin terug als er iets aan scheelt.
 */
export function leesJa(dag: string, herhaling: string, vandaag: string): { dag: string; herhaling: Exclude<Herhaling, "dagelijks"> } | string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dag) || !Number.isFinite(Date.parse(`${dag}T00:00:00Z`))) return "Kies de dag waarop het de eerste keer valt.";
  if (dag < plus(vandaag, -366)) return "Die dag ligt te ver terug.";
  if (herhaling !== "wekelijks" && herhaling !== "tweewekelijks" && herhaling !== "maandelijks" && herhaling !== "jaarlijks") return "Kies hoe vaak het terugkomt.";
  return { dag, herhaling };
}

/* ------------------------------------------------------------------ */
/* Ritmes herkennen uit wat het gezin ingaf                            */
/* ------------------------------------------------------------------ */

/** Hoeveel keer iets gezien moet zijn voor de hub er een ritme in durft te zien. */
export const MIN_KEREN = 3;

const STAPPEN: { herhaling: Exclude<Herhaling, "dagelijks">; van: number; tot: number }[] = [
  { herhaling: "wekelijks", van: 6, tot: 8 },
  { herhaling: "tweewekelijks", van: 13, tot: 15 },
  { herhaling: "maandelijks", van: 27, tot: 32 },
  { herhaling: "jaarlijks", van: 350, tot: 380 },
];

const DIAKRITISCH = new RegExp("[\\u0300-\\u036f]", "g");

/** De titel zonder wat van keer tot keer verschilt: hoofdletters, cijfers, leestekens. */
export function kern(titel: string): string {
  return titel
    .toLowerCase()
    .normalize("NFD")
    .replace(DIAKRITISCH, "")
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const dagenTussen = (van: string, tot: string) => Math.round((Date.parse(`${tot}T00:00:00Z`) - Date.parse(`${van}T00:00:00Z`)) / 86_400_000);

/** Welk ritme in een reeks dagen zit: enkel als elke stap even groot is. Minstens drie dagen. */
export function ritmeIn(dagen: string[]): Exclude<Herhaling, "dagelijks"> | null {
  const uniek = [...new Set(dagen)].sort();
  if (uniek.length < MIN_KEREN) return null;
  let gevonden: Exclude<Herhaling, "dagelijks"> | null = null;
  for (let i = 1; i < uniek.length; i += 1) {
    const stap = dagenTussen(uniek[i - 1], uniek[i]);
    const past = STAPPEN.find((kandidaat) => stap >= kandidaat.van && stap <= kandidaat.tot)?.herhaling ?? null;
    if (!past || (gevonden && past !== gevonden)) return null;
    gevonden = past;
  }
  return gevonden;
}

/** Een ritme dat de hub herkende, met het bewijs erbij. */
export interface Herkend {
  sleutel: string;
  titel: string;
  taak_id: string | null;
  herhaling: Exclude<Herhaling, "dagelijks">;
  /** De dagen waarop de hub het zag: het bewijs. */
  gezien: string[];
  /** De eerstvolgende keer, op of na vandaag. */
  dag: string;
}

/**
 * Zoekt ritmes in losse kaarten: dezelfde titel, bij dezelfde taak, minstens
 * drie keer, telkens even ver uit elkaar. Wat al een ritme is met die titel,
 * waar al over beslist is, of wat al twee stappen lang niet meer voorkwam,
 * valt weg. `sleutelVoor` maakt van kern en herhaling een vaste sleutel.
 */
export function herkenRitmes(kaarten: Kaart[], beslist: Set<string>, vandaag: string, sleutelVoor: (kern: string, herhaling: string) => string): Herkend[] {
  const alRitme = new Set(kaarten.filter((kaart) => kaart.herhaling && !kaart.opgevolgd_door && (!kaart.geldig_tot || kaart.geldig_tot >= vandaag)).map((kaart) => kern(kaart.titel)));
  const groepen = new Map<string, Kaart[]>();
  for (const kaart of kaarten) {
    if (kaart.herhaling || kaart.opgevolgd_door || kaart.staat !== "actief" || !kaart.wanneer) continue;
    if (kaart.soort !== "gebeurtenis" && kaart.soort !== "te_doen") continue;
    const naam = kern(kaart.titel);
    if (naam.length < 3) continue;
    const groep = `${naam}|${kaart.taak_id ?? ""}`;
    groepen.set(groep, [...(groepen.get(groep) ?? []), kaart]);
  }
  const uit: Herkend[] = [];
  for (const groep of groepen.values()) {
    const naam = kern(groep[0].titel);
    if (alRitme.has(naam)) continue;
    const gezien = [...new Set(groep.map((kaart) => kaart.wanneer!))].sort();
    const herhaling = ritmeIn(gezien);
    if (!herhaling) continue;
    const sleutel = sleutelVoor(naam, herhaling);
    if (beslist.has(sleutel)) continue;
    const laatste = gezien[gezien.length - 1];
    const stap = STAPPEN.find((kandidaat) => kandidaat.herhaling === herhaling)!;
    // Wat al twee stappen niet meer voorkwam, is wellicht gestopt.
    if (dagenTussen(laatste, vandaag) > stap.tot * 2) continue;
    // De eerstvolgende keer die nog niet als kaart bestaat.
    const dag = volgendeKeer(laatste, herhaling, laatste >= vandaag ? plus(laatste, 1) : vandaag);
    if (!dag) continue;
    // De schrijfwijze die het vaakst voorkomt; bij gelijkspel de kortste (zonder "3" of een datum erachter).
    const geteld = new Map<string, number>();
    for (const kaart of groep) geteld.set(kaart.titel.trim(), (geteld.get(kaart.titel.trim()) ?? 0) + 1);
    const titel = [...geteld.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length || a[0].localeCompare(b[0], "nl"))[0][0];
    uit.push({ sleutel, titel, taak_id: groep[0].taak_id, herhaling, gezien, dag });
  }
  return uit.sort((a, b) => a.dag.localeCompare(b.dag) || a.titel.localeCompare(b.titel, "nl"));
}

/* ------------------------------------------------------------------ */
/* Leren uit wat jullie afvinken                                       */
/* ------------------------------------------------------------------ */

/** Eén reactie op een keer van een ritme. */
export interface Ritmereactie {
  kaart_id: string;
  dag: string;
  reactie: "gedaan" | "niet_nodig";
}

/** Per ritme: hoe vaak het gedaan werd, en of de laatste twee keren "niet nodig" waren. */
export function leerUitReacties(reacties: Ritmereactie[]): Map<string, { gedaan: number; nogNodig: boolean }> {
  const perKaart = new Map<string, Map<string, "gedaan" | "niet_nodig">>();
  for (const rij of reacties) {
    const dagen = perKaart.get(rij.kaart_id) ?? new Map<string, "gedaan" | "niet_nodig">();
    // Wie samen draagt, krijgt elk een signaal: vinkte één het af, dan is het gedaan.
    if (dagen.get(rij.dag) !== "gedaan") dagen.set(rij.dag, rij.reactie);
    perKaart.set(rij.kaart_id, dagen);
  }
  const uit = new Map<string, { gedaan: number; nogNodig: boolean }>();
  for (const [kaart, dagen] of perKaart) {
    const reeks = [...dagen.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, reactie]) => reactie);
    const laatste = reeks.slice(-2);
    uit.set(kaart, { gedaan: reeks.filter((reactie) => reactie === "gedaan").length, nogNodig: laatste.length === 2 && laatste.every((reactie) => reactie === "niet_nodig") });
  }
  return uit;
}

/** "gezegd · 3 keer gedaan": hoe zeker een ritme is, in gewone woorden. */
export function zekerheidstekst(zekerheid: string, gedaan: number): string {
  return gedaan > 0 ? `${zekerheid} · ${gedaan} keer gedaan` : zekerheid;
}
