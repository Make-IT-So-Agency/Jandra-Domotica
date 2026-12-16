/**
 * De AI-dienst van Gezin, het deel zonder databank of netwerk: welke soorten
 * werk er zijn, welke diensten en modellen je kan kiezen, wat een oproep
 * kost, en hoe het verbruik opgeteld wordt. Zie tests/gezin-ai.test.ts.
 *
 * Een dienst toevoegen is hier één item in DIENSTEN en één adapter in
 * lib/gezin/ai/; de rest van de code kent enkel `vraagAi`.
 */

export const WERKSOORTEN = ["lezen", "nadenken", "chatten"] as const;
export type Werk = (typeof WERKSOORTEN)[number];

export const WERKNAMEN: Record<Werk, string> = {
  lezen: "Lezen",
  nadenken: "Nadenken",
  chatten: "Chatten",
};

export const WERKUITLEG: Record<Werk, string> = {
  lezen: "Wat binnenkomt begrijpen: een zin, een foto, een brief.",
  nadenken: "Vooruitdenken: wat komt eraan, wat ontbreekt, wat botst.",
  chatten: "Antwoorden in het gesprek met de hub.",
};

export const INSPANNINGEN = ["low", "medium", "high"] as const;
export type Inspanning = (typeof INSPANNINGEN)[number];

export const INSPANNINGNAMEN: Record<Inspanning, string> = {
  low: "Snel",
  medium: "Gewoon",
  high: "Grondig",
};

export interface Model {
  id: string;
  naam: string;
  /** Dollar per miljoen tokens. */
  prijsIn: number;
  prijsUit: number;
  /** Sommige modellen rekenen meer aan voor een lange vraag: vanaf zoveel tokens gelden deze prijzen. */
  lang?: { vanaf: number; prijsIn: number; prijsUit: number };
  /** Eén zin voor wie kiest. */
  uitleg: string;
}

export interface Dienstbeschrijving {
  id: string;
  naam: string;
  /** De naam van het geheim bij Vercel waarin de sleutel staat. */
  sleutelnaam: string;
  modellen: Model[];
}

/** De prijzen zijn die van 3 november 2026; wijzigen ze, dan wijzigt deze lijst. */
export const DIENSTEN: Dienstbeschrijving[] = [
  {
    id: "claude",
    naam: "Claude (Anthropic)",
    sleutelnaam: "ANTHROPIC_API_KEY",
    modellen: [
      { id: "claude-opus-5-5", naam: "Claude Opus 5.5", prijsIn: 4, prijsUit: 20, uitleg: "Het sterkste van de drie; de start." },
      { id: "claude-sonnet-5-5", naam: "Claude Sonnet 5.5", prijsIn: 2, prijsUit: 10, uitleg: "Half zo duur, voor gewoon werk." },
      {
        id: "claude-haiku-5-5",
        naam: "Claude Haiku 5.5",
        prijsIn: 0.1,
        prijsUit: 0.5,
        lang: { vanaf: 100_000, prijsIn: 0.5, prijsUit: 2.5 },
        uitleg: "Veruit het goedkoopst en het snelst.",
      },
    ],
  },
];

export interface Instelling {
  werk: Werk;
  dienst: string;
  model: string;
  inspanning: Inspanning;
}

/** Waar we mee starten, en waar we op terugvallen als de databank niets zegt. */
export const STANDAARD: Omit<Instelling, "werk"> = { dienst: "claude", model: "claude-opus-5-5", inspanning: "medium" };

export function isWerk(waarde: string): waarde is Werk {
  return (WERKSOORTEN as readonly string[]).includes(waarde);
}

export function isInspanning(waarde: string): waarde is Inspanning {
  return (INSPANNINGEN as readonly string[]).includes(waarde);
}

export function zoekDienst(id: string): Dienstbeschrijving | null {
  return DIENSTEN.find((dienst) => dienst.id === id) ?? null;
}

export function zoekModel(dienst: string, model: string): Model | null {
  return zoekDienst(dienst)?.modellen.find((kandidaat) => kandidaat.id === model) ?? null;
}

/** De waarde van een keuzelijst: dienst en model in één, bv. "claude:claude-opus-5-5". */
export function keuzeVan(instelling: Pick<Instelling, "dienst" | "model">): string {
  return `${instelling.dienst}:${instelling.model}`;
}

/** Het omgekeerde van keuzeVan; null als die dienst of dat model niet bestaat. */
export function leesModelkeuze(waarde: string): { dienst: string; model: string } | null {
  const [dienst, ...rest] = waarde.split(":");
  const model = rest.join(":");
  return zoekModel(dienst, model) ? { dienst, model } : null;
}

/**
 * De instelling voor elke soort werk: wat bewaard is, of de standaard waar
 * niets bewaard is of waar de bewaarde keuze niet meer bestaat.
 */
export function volledigeInstellingen(bewaard: Partial<Instelling>[]): Instelling[] {
  return WERKSOORTEN.map((werk) => {
    const rij = bewaard.find((kandidaat) => kandidaat.werk === werk);
    const geldig = rij?.dienst && rij.model && zoekModel(rij.dienst, rij.model);
    return {
      werk,
      dienst: geldig ? rij!.dienst! : STANDAARD.dienst,
      model: geldig ? rij!.model! : STANDAARD.model,
      inspanning: rij?.inspanning && isInspanning(rij.inspanning) ? rij.inspanning : STANDAARD.inspanning,
    };
  });
}

/**
 * Wat een oproep kost, in dollar. Een onbekend model kost hier niets: we
 * verzinnen geen prijs, en het verbruik toont dan enkel de tokens.
 */
export function kost(dienst: string, model: string, tokensIn: number, tokensUit: number): number {
  const gevonden = zoekModel(dienst, model);
  if (!gevonden) return 0;
  const prijs = gevonden.lang && tokensIn > gevonden.lang.vanaf ? gevonden.lang : gevonden;
  return (tokensIn * prijs.prijsIn + tokensUit * prijs.prijsUit) / 1_000_000;
}

/** Het verbruik van één dag, voor één model en één soort werk; zo geeft de databank het. */
export interface Verbruiksrij {
  dag: string;
  dienst: string;
  model: string;
  werk: string;
  oproepen: number;
  mislukt: number;
  tokens_in: number;
  tokens_uit: number;
  kost_usd: number;
  /** De som van de duur van de gelukte oproepen, in milliseconden. */
  duur_ms: number;
}

export interface Verbruiksregel {
  dienst: string;
  model: string;
  werk: string;
  oproepen: number;
  mislukt: number;
  tokensIn: number;
  tokensUit: number;
  kost: number;
  /** Gemiddelde duur van de gelukte oproepen, in milliseconden; null als er geen lukte. */
  duur: number | null;
}

/** Het verbruik per model en soort werk, het duurste eerst. */
export function perModelEnWerk(rijen: Verbruiksrij[]): Verbruiksregel[] {
  const regels = new Map<string, Verbruiksregel & { duurSom: number }>();
  for (const rij of rijen) {
    const sleutel = `${rij.dienst}|${rij.model}|${rij.werk}`;
    const regel =
      regels.get(sleutel) ??
      { dienst: rij.dienst, model: rij.model, werk: rij.werk, oproepen: 0, mislukt: 0, tokensIn: 0, tokensUit: 0, kost: 0, duur: null, duurSom: 0 };
    regel.oproepen += Number(rij.oproepen);
    regel.mislukt += Number(rij.mislukt);
    regel.tokensIn += Number(rij.tokens_in);
    regel.tokensUit += Number(rij.tokens_uit);
    regel.kost += Number(rij.kost_usd);
    regel.duurSom += Number(rij.duur_ms);
    regels.set(sleutel, regel);
  }
  return [...regels.values()]
    .map(({ duurSom, ...regel }) => {
      const gelukt = regel.oproepen - regel.mislukt;
      return { ...regel, duur: gelukt > 0 ? Math.round(duurSom / gelukt) : null };
    })
    .sort((a, b) => b.kost - a.kost || b.oproepen - a.oproepen || a.model.localeCompare(b.model) || a.werk.localeCompare(b.werk));
}

export interface Dagregel {
  dag: string;
  oproepen: number;
  mislukt: number;
  kost: number;
}

/** Het verbruik per dag, de recentste eerst. */
export function perDag(rijen: Verbruiksrij[]): Dagregel[] {
  const dagen = new Map<string, Dagregel>();
  for (const rij of rijen) {
    const regel = dagen.get(rij.dag) ?? { dag: rij.dag, oproepen: 0, mislukt: 0, kost: 0 };
    regel.oproepen += Number(rij.oproepen);
    regel.mislukt += Number(rij.mislukt);
    regel.kost += Number(rij.kost_usd);
    dagen.set(rij.dag, regel);
  }
  return [...dagen.values()].sort((a, b) => b.dag.localeCompare(a.dag));
}

/** Alles samen: voor de tegels bovenaan. */
export function totaal(rijen: Verbruiksrij[]): { oproepen: number; mislukt: number; kost: number } {
  return perDag(rijen).reduce(
    (som, dag) => ({ oproepen: som.oproepen + dag.oproepen, mislukt: som.mislukt + dag.mislukt, kost: som.kost + dag.kost }),
    { oproepen: 0, mislukt: 0, kost: 0 },
  );
}

/** Een bedrag in dollar, met genoeg cijfers om ook een fractie van een cent te zien. */
export function dollar(bedrag: number): string {
  if (bedrag > 0 && bedrag < 0.0001) return "< $ 0,0001";
  const cijfers = bedrag !== 0 && Math.abs(bedrag) < 0.01 ? 4 : 2;
  return `$ ${bedrag.toLocaleString("nl-BE", { minimumFractionDigits: cijfers, maximumFractionDigits: cijfers })}`;
}

/** Een duur in gewone woorden: 850 ms of 2,4 s. */
export function duurTekst(ms: number | null): string {
  if (ms === null) return "—";
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toLocaleString("nl-BE", { maximumFractionDigits: 1 })} s`;
}

/** Eén deel van een bericht: tekst, of een beeld als base64. */
export type Berichtdeel =
  | { soort: "tekst"; tekst: string }
  | { soort: "beeld"; mediatype: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; base64: string }
  /** Een pdf, zoals een factuur in bijlage bij een mail. */
  | { soort: "document"; mediatype: "application/pdf"; base64: string };

export interface Bericht {
  rol: "gebruiker" | "hub";
  delen: Berichtdeel[];
}

export interface Opdracht {
  /** Wat de hub is en moet doen; staat los van wat er binnenkomt. */
  systeem?: string;
  berichten: Bericht[];
  /** Hoeveel tokens het antwoord hoogstens mag tellen. */
  maxTokens?: number;
  /**
   * Een JSON-schema: het antwoord moet dan JSON in die vorm zijn. Een dienst
   * die dat kan afdwingen, doet dat; de code leest het antwoord hoe dan ook na.
   */
  vorm?: Record<string, unknown>;
}

export interface Antwoord {
  tekst: string;
  /** Het model dat echt antwoordde; kan een ander zijn dan gevraagd als de dienst uitweek. */
  model: string;
  tokensIn: number;
  tokensUit: number;
}

/** Wat er mis kan gaan, zodat de schermen er een gewone zin van kunnen maken. */
export type Foutsoort = "geen_sleutel" | "sleutel_geweigerd" | "te_druk" | "geweigerd" | "afgebroken" | "dienst" | "onbekend";

export class AiFout extends Error {
  constructor(
    public readonly soort: Foutsoort,
    boodschap: string,
    /** Wat de mislukte oproep toch al kostte, als de dienst dat meldde. */
    public readonly verbruik?: { model: string; tokensIn: number; tokensUit: number },
  ) {
    super(boodschap);
    this.name = "AiFout";
  }
}

/** Wat een adapter moet kunnen: zeggen of hij een sleutel heeft, en een opdracht uitvoeren. */
export interface Dienst {
  id: string;
  heeftSleutel(): boolean | Promise<boolean>;
  vraag(opdracht: Opdracht, model: string, inspanning: Inspanning): Promise<Antwoord>;
}

/** Eén regel voor het verbruik; de inhoud van de vraag of het antwoord staat er nooit in. */
export interface Verbruikslog {
  werk: Werk;
  dienst: string;
  model: string;
  tokens_in: number;
  tokens_uit: number;
  kost_usd: number;
  duur_ms: number;
  gelukt: boolean;
  fout: string | null;
}

export interface Resultaat extends Antwoord {
  duurMs: number;
  kost: number;
}

/**
 * Voert één opdracht uit bij een dienst, meet hoe lang het duurde en schrijft
 * het verbruik weg, gelukt of niet. Het wegschrijven mag zelf mislukken: een
 * antwoord dat er is, gaat daardoor niet verloren.
 */
export async function voerUit(
  instelling: Instelling,
  opdracht: Opdracht,
  dienst: Dienst,
  log: (regel: Verbruikslog) => Promise<void>,
  klok: () => number = Date.now,
): Promise<Resultaat> {
  const start = klok();
  const schrijf = async (regel: Omit<Verbruikslog, "werk" | "dienst" | "duur_ms">) => {
    try {
      await log({ werk: instelling.werk, dienst: instelling.dienst, duur_ms: Math.max(0, Math.round(klok() - start)), ...regel });
    } catch (fout) {
      console.error("Het AI-verbruik wegschrijven mislukte:", fout instanceof Error ? fout.message : fout);
    }
  };
  // Week de dienst uit naar een model dat we niet kennen, dan rekenen we met de prijs van het gevraagde.
  const prijs = (model: string, tokensIn: number, tokensUit: number) =>
    kost(instelling.dienst, zoekModel(instelling.dienst, model) ? model : instelling.model, tokensIn, tokensUit);

  try {
    if (!(await dienst.heeftSleutel())) {
      const naam = zoekDienst(instelling.dienst)?.sleutelnaam ?? "de sleutel";
      throw new AiFout("geen_sleutel", `De sleutel van de AI-dienst ontbreekt. Geef hem in op de pagina AI-dienst (of zet het geheim ${naam}).`);
    }
    const antwoord = await dienst.vraag(opdracht, instelling.model, instelling.inspanning);
    const bedrag = prijs(antwoord.model, antwoord.tokensIn, antwoord.tokensUit);
    const duurMs = Math.max(0, Math.round(klok() - start));
    await schrijf({ model: antwoord.model, tokens_in: antwoord.tokensIn, tokens_uit: antwoord.tokensUit, kost_usd: bedrag, gelukt: true, fout: null });
    return { ...antwoord, duurMs, kost: bedrag };
  } catch (fout) {
    const bekend = fout instanceof AiFout ? fout : new AiFout("onbekend", "Er ging iets mis bij de AI-dienst.");
    if (!(fout instanceof AiFout)) console.error("Onverwachte fout bij de AI-dienst:", fout instanceof Error ? fout.message : fout);
    const verbruik = bekend.verbruik ?? { model: instelling.model, tokensIn: 0, tokensUit: 0 };
    await schrijf({
      model: verbruik.model,
      tokens_in: verbruik.tokensIn,
      tokens_uit: verbruik.tokensUit,
      kost_usd: prijs(verbruik.model, verbruik.tokensIn, verbruik.tokensUit),
      gelukt: false,
      fout: `${bekend.soort}: ${bekend.message}`.slice(0, 300),
    });
    throw bekend;
  }
}
