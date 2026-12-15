import { describe, expect, it } from "vitest";

import {
  AiFout,
  DIENSTEN,
  STANDAARD,
  WERKSOORTEN,
  dollar,
  duurTekst,
  keuzeVan,
  kost,
  leesModelkeuze,
  perDag,
  perModelEnWerk,
  totaal,
  voerUit,
  volledigeInstellingen,
  zoekModel,
  type Dienst,
  type Instelling,
  type Opdracht,
  type Verbruikslog,
  type Verbruiksrij,
} from "@/lib/gezin/ai/soorten";
import { menuVoor, paginasVan } from "@/lib/navigatie";
import { magAiDienstBeheren, type Gebruiker } from "@/lib/rollen";

const OPDRACHT: Opdracht = { berichten: [{ rol: "gebruiker", delen: [{ soort: "tekst", tekst: "Dag" }] }] };
const INSTELLING: Instelling = { werk: "lezen", dienst: "claude", model: "claude-opus-5-5", inspanning: "medium" };

function nepdienst(over: Partial<Dienst> = {}): Dienst {
  return {
    id: "claude",
    heeftSleutel: () => true,
    vraag: async (_opdracht, model) => ({ tekst: "Hier ben ik.", model, tokensIn: 1000, tokensUit: 500 }),
    ...over,
  };
}

/** Een klok die bij elke vraag 400 ms verder staat. */
function klok(): () => number {
  let nu = 0;
  return () => (nu += 400) - 400;
}

function rij(over: Partial<Verbruiksrij>): Verbruiksrij {
  return { dag: "2026-12-15", dienst: "claude", model: "claude-opus-5-5", werk: "lezen", oproepen: 1, mislukt: 0, tokens_in: 0, tokens_uit: 0, kost_usd: 0, duur_ms: 0, ...over };
}

describe("de keuze van dienst en model", () => {
  it("start bij Claude met Opus 5.5, voor elke soort werk", () => {
    expect(volledigeInstellingen([])).toEqual(WERKSOORTEN.map((werk) => ({ werk, ...STANDAARD })));
    expect(zoekModel(STANDAARD.dienst, STANDAARD.model)?.naam).toBe("Claude Opus 5.5");
  });

  it("houdt wat bewaard is, en valt terug op de standaard voor wat niet meer bestaat", () => {
    const instellingen = volledigeInstellingen([
      { werk: "lezen", dienst: "claude", model: "claude-haiku-5-5", inspanning: "low" },
      { werk: "chatten", dienst: "claude", model: "bestaat-niet", inspanning: "high" },
    ]);
    expect(instellingen[0]).toEqual({ werk: "lezen", dienst: "claude", model: "claude-haiku-5-5", inspanning: "low" });
    expect(instellingen[1]).toEqual({ werk: "nadenken", ...STANDAARD });
    expect(instellingen[2]).toEqual({ werk: "chatten", dienst: "claude", model: "claude-opus-5-5", inspanning: "high" });
  });

  it("leest een keuze uit het formulier enkel als dienst en model bestaan", () => {
    for (const dienst of DIENSTEN) {
      for (const model of dienst.modellen) {
        expect(leesModelkeuze(keuzeVan({ dienst: dienst.id, model: model.id }))).toEqual({ dienst: dienst.id, model: model.id });
      }
    }
    expect(leesModelkeuze("claude:gpt")).toBeNull();
    expect(leesModelkeuze("iets:claude-opus-5-5")).toBeNull();
    expect(leesModelkeuze("")).toBeNull();
  });

  it("gebruikt modelnamen zonder datum erachter", () => {
    for (const model of DIENSTEN.flatMap((dienst) => dienst.modellen)) expect(model.id).not.toMatch(/\d{8}$/);
  });
});

describe("wat een oproep kost", () => {
  it("rekent per miljoen tokens, in en uit apart", () => {
    expect(kost("claude", "claude-opus-5-5", 1_000_000, 1_000_000)).toBe(24);
    expect(kost("claude", "claude-sonnet-5-5", 500_000, 100_000)).toBe(2);
    expect(kost("claude", "claude-haiku-5-5", 100_000, 10_000)).toBeCloseTo(0.015);
  });

  it("rekent bij Haiku de hogere prijs voor een vraag boven 100.000 tokens", () => {
    expect(kost("claude", "claude-haiku-5-5", 200_000, 10_000)).toBeCloseTo(0.125);
  });

  it("verzint geen prijs voor een model dat het niet kent", () => {
    expect(kost("claude", "onbekend", 1_000_000, 1_000_000)).toBe(0);
  });

  it("toont ook een fractie van een cent", () => {
    expect(dollar(0.0012)).toBe("$ 0,0012");
    expect(dollar(12.5)).toBe("$ 12,50");
    expect(dollar(0)).toBe("$ 0,00");
    expect(dollar(0.00001)).toBe("< $ 0,0001");
    expect(duurTekst(850)).toBe("850 ms");
    expect(duurTekst(2400)).toBe("2,4 s");
    expect(duurTekst(null)).toBe("—");
  });
});

describe("een opdracht uitvoeren", () => {
  it("geeft het antwoord met duur en kost, en schrijft het verbruik weg", async () => {
    const log: Verbruikslog[] = [];
    const resultaat = await voerUit(INSTELLING, OPDRACHT, nepdienst(), async (regel) => void log.push(regel), klok());
    expect(resultaat.tekst).toBe("Hier ben ik.");
    expect(resultaat.kost).toBeCloseTo(0.014);
    expect(resultaat.duurMs).toBe(400);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ werk: "lezen", dienst: "claude", model: "claude-opus-5-5", tokens_in: 1000, tokens_uit: 500, gelukt: true, fout: null });
  });

  it("geeft de instelling door aan de dienst", async () => {
    const gezien: unknown[] = [];
    const dienst = nepdienst({
      vraag: async (opdracht, model, inspanning) => {
        gezien.push(opdracht, model, inspanning);
        return { tekst: "ok", model, tokensIn: 1, tokensUit: 1 };
      },
    });
    await voerUit({ ...INSTELLING, model: "claude-haiku-5-5", inspanning: "low" }, OPDRACHT, dienst, async () => {});
    expect(gezien).toEqual([OPDRACHT, "claude-haiku-5-5", "low"]);
  });

  it("roept de dienst niet aan zonder sleutel, en zegt welk geheim ontbreekt", async () => {
    const log: Verbruikslog[] = [];
    let aangeroepen = false;
    const dienst = nepdienst({
      heeftSleutel: () => false,
      vraag: async () => {
        aangeroepen = true;
        throw new Error("mag niet");
      },
    });
    await expect(voerUit(INSTELLING, OPDRACHT, dienst, async (regel) => void log.push(regel))).rejects.toMatchObject({ soort: "geen_sleutel" });
    expect(aangeroepen).toBe(false);
    expect(log[0]).toMatchObject({ gelukt: false, kost_usd: 0 });
    expect(log[0].fout).toContain("ANTHROPIC_API_KEY");
  });

  it("schrijft een mislukking weg, met wat ze toch al kostte", async () => {
    const log: Verbruikslog[] = [];
    const dienst = nepdienst({
      vraag: async () => {
        throw new AiFout("afgebroken", "Het antwoord was te lang en is afgebroken.", { model: "claude-opus-5-5", tokensIn: 1000, tokensUit: 2000 });
      },
    });
    await expect(voerUit(INSTELLING, OPDRACHT, dienst, async (regel) => void log.push(regel))).rejects.toBeInstanceOf(AiFout);
    expect(log[0]).toMatchObject({ gelukt: false, tokens_uit: 2000, fout: "afgebroken: Het antwoord was te lang en is afgebroken." });
    expect(log[0].kost_usd).toBeCloseTo(0.044);
  });

  it("maakt van een onverwachte fout een gewone zin, zonder de inhoud ervan te bewaren", async () => {
    const log: Verbruikslog[] = [];
    const dienst = nepdienst({
      vraag: async () => {
        throw new Error("geheime inhoud van de vraag");
      },
    });
    await expect(voerUit(INSTELLING, OPDRACHT, dienst, async (regel) => void log.push(regel))).rejects.toMatchObject({ soort: "onbekend" });
    expect(log[0].fout).not.toContain("geheime");
  });

  it("verliest het antwoord niet als het verbruik wegschrijven mislukt", async () => {
    const resultaat = await voerUit(INSTELLING, OPDRACHT, nepdienst(), async () => {
      throw new Error("databank weg");
    });
    expect(resultaat.tekst).toBe("Hier ben ik.");
  });

  it("rekent met de prijs van het gevraagde model als de dienst uitweek naar een onbekend model", async () => {
    const dienst = nepdienst({ vraag: async () => ({ tekst: "ok", model: "een-ander-model", tokensIn: 1_000_000, tokensUit: 0 }) });
    const log: Verbruikslog[] = [];
    const resultaat = await voerUit(INSTELLING, OPDRACHT, dienst, async (regel) => void log.push(regel));
    expect(resultaat.kost).toBe(4);
    expect(log[0].model).toBe("een-ander-model");
  });
});

describe("het verbruik optellen", () => {
  const rijen = [
    rij({ dag: "2026-12-15", oproepen: 3, mislukt: 1, tokens_in: 3000, tokens_uit: 600, kost_usd: 0.024, duur_ms: 4000 }),
    rij({ dag: "2026-12-14", oproepen: 2, tokens_in: 2000, tokens_uit: 400, kost_usd: 0.016, duur_ms: 2000 }),
    rij({ dag: "2026-12-15", model: "claude-haiku-5-5", werk: "chatten", oproepen: 10, kost_usd: 0.001, duur_ms: 5000 }),
    rij({ dag: "2026-12-15", werk: "nadenken", oproepen: 1, mislukt: 1 }),
  ];

  it("telt per model en werk, het duurste eerst, met de gemiddelde duur van wat lukte", () => {
    const regels = perModelEnWerk(rijen);
    expect(regels.map((regel) => `${regel.model} ${regel.werk}`)).toEqual([
      "claude-opus-5-5 lezen",
      "claude-haiku-5-5 chatten",
      "claude-opus-5-5 nadenken",
    ]);
    expect(regels[0]).toMatchObject({ oproepen: 5, mislukt: 1, tokensIn: 5000, tokensUit: 1000, duur: 1500 });
    expect(regels[0].kost).toBeCloseTo(0.04);
    expect(regels[2].duur).toBeNull();
  });

  it("telt per dag, de recentste eerst, en alles samen", () => {
    expect(perDag(rijen).map((dag) => [dag.dag, dag.oproepen, dag.mislukt])).toEqual([
      ["2026-12-15", 14, 2],
      ["2026-12-14", 2, 0],
    ]);
    expect(totaal(rijen)).toMatchObject({ oproepen: 16, mislukt: 2 });
    expect(totaal(rijen).kost).toBeCloseTo(0.041);
    expect(totaal([])).toEqual({ oproepen: 0, mislukt: 0, kost: 0 });
  });

  it("kan om met getallen die de databank als tekst geeft", () => {
    const tekst = rij({ oproepen: "2", mislukt: "0", kost_usd: "0.5", duur_ms: "3000" } as unknown as Partial<Verbruiksrij>);
    expect(perModelEnWerk([tekst])[0]).toMatchObject({ oproepen: 2, kost: 0.5, duur: 1500 });
  });
});

describe("wie de AI-dienst mag instellen", () => {
  const basis = { id: "1", email: "iemand@voorbeeld.be", naam: null, actief: true, vennootschap_ids: [] };

  it("is enkel de hoofdbeheerder, en enkel die ziet de pagina in het menu", () => {
    for (const rol of ["hoofdbeheerder", "vennootschapsbeheerder", "boekhouder", "kijker"] as const) {
      const gebruiker = { ...basis, rol } as unknown as Gebruiker;
      const inMenu = menuVoor(gebruiker).flatMap(paginasVan).some((pagina) => pagina.pad === "/ai-dienst");
      expect(magAiDienstBeheren(gebruiker)).toBe(rol === "hoofdbeheerder");
      expect(inMenu).toBe(rol === "hoofdbeheerder");
    }
  });
});
