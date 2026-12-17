import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  dagTekst,
  dragerOp,
  dragerkleur,
  dragernaam,
  gepland,
  geschiedenis,
  isDag,
  isHoeVaak,
  keuzewaarde,
  lastPerSoort,
  leesKeuze,
  perDomein,
  telling,
  vandaag,
  volgordeVoorNieuw,
  zelfdeKeuze,
  type Drager,
  type Fase,
  type Persoon,
  type Taak,
} from "@/lib/gezin/afspraak";

const SANDRA: Persoon = { id: "s", naam: "Sandra", soort: "volwassene", kleur: "sandra", volgorde: 1, gebruiker_id: null };
const JAN: Persoon = { id: "j", naam: "Jan", soort: "volwassene", kleur: "jan", volgorde: 2, gebruiker_id: null };
const FINN: Persoon = { id: "f", naam: "Finn", soort: "kind", kleur: null, volgorde: 3, gebruiker_id: null };
const PERSONEN = [SANDRA, JAN, FINN];

const BEGIN = "2026-12-14";

/**
 * Blad 1 zoals de migratie het inlaadt: uit het bestand zelf gelezen, zodat
 * deze test faalt als iemand daar een letter wijzigt.
 */
function blad1(): { taken: Taak[]; rijen: Drager[] } {
  const sql = readFileSync(path.join(__dirname, "../../supabase/migrations/20261214100000_gezin_afspraak.sql"), "utf8");
  const taken: Taak[] = [];
  const rijen: Drager[] = [];
  for (const [, volgorde, domein, naam, fasen] of sql.matchAll(/\((\d+),\s+'((?:[^']|'')+)',\s+'((?:[^']|'')+)',\s+'([ABSN]{5})'\)/g)) {
    const id = `t${volgorde}`;
    taken.push({ id, naam: naam.replace(/''/g, "'"), domein, volgorde: Number(volgorde) * 10, af_is: null, actief: true });
    [...fasen].forEach((code, index) => {
      rijen.push({
        id: `${id}-${index + 1}`,
        taak_id: id,
        fase: (index + 1) as Fase,
        soort: code === "S" ? "samen" : code === "N" ? "nvt" : "persoon",
        persoon_id: code === "A" ? SANDRA.id : code === "B" ? JAN.id : null,
        geldig_van: BEGIN,
        geldig_tot: null,
        gewijzigd_door: null,
      });
    });
  }
  return { taken, rijen };
}

function rij(overschrijf: Partial<Drager>): Drager {
  return { id: "r", taak_id: "was", fase: 4, soort: "persoon", persoon_id: JAN.id, geldig_van: BEGIN, geldig_tot: null, gewijzigd_door: null, ...overschrijf };
}

describe("blad 1 van de Excel", () => {
  const { taken, rijen } = blad1();

  it("heeft 22 taken in vier domeinen, elk met vijf fasen", () => {
    expect(taken).toHaveLength(22);
    expect(rijen).toHaveLength(110);
    expect(perDomein(taken).map((domein) => `${domein.naam}: ${domein.taken.length}`)).toEqual([
      "Huishouden & maaltijden: 6",
      "Zorg, gezin & huisdieren: 6",
      "Administratie & financiën: 5",
      "Sociaal, agenda & vrije tijd: 5",
    ]);
  });

  it("telt over de vier denkfasen 32 voor Sandra, 32 voor Jan en 22 samen", () => {
    const uitkomst = telling(taken, rijen, PERSONEN, BEGIN);
    expect(uitkomst.perPersoon.map(({ persoon, aantal }) => `${persoon.naam} ${aantal}`)).toEqual(["Sandra 32", "Jan 32"]);
    expect(uitkomst.samen).toBe(22);
    expect(uitkomst.nvt).toBe(2);
  });

  it("telt het uitvoeren apart: Sandra 1, Jan 3, samen 18", () => {
    const uitkomst = telling(taken, rijen, PERSONEN, BEGIN, [5]);
    expect(uitkomst.perPersoon.map(({ aantal }) => aantal)).toEqual([1, 3]);
    expect(uitkomst.samen).toBe(18);
  });

  it("telt een taak die niet meer actief is niet mee", () => {
    const zonderWas = taken.map((taak) => (taak.naam.startsWith("Was") ? { ...taak, actief: false } : taak));
    const uitkomst = telling(zonderWas, rijen, PERSONEN, BEGIN);
    expect(uitkomst.perPersoon.map(({ aantal }) => aantal)).toEqual([32, 29]);
    expect(uitkomst.nvt).toBe(1);
  });

  it("telt niets vóór de afspraak begon", () => {
    const uitkomst = telling(taken, rijen, PERSONEN, "2026-12-13");
    expect(uitkomst.perPersoon.map(({ aantal }) => aantal)).toEqual([0, 0]);
    expect(uitkomst.samen).toBe(0);
  });
});

describe("wie draagt op welke dag", () => {
  // Jan draagt het opvolgen van de was tot eind december; vanaf januari Sandra.
  const rijen = [
    rij({ id: "oud", geldig_tot: "2026-12-31" }),
    rij({ id: "nieuw", persoon_id: SANDRA.id, geldig_van: "2027-01-01" }),
  ];

  it("geeft de oude drager tot en met de laatste dag", () => {
    expect(dragerOp(rijen, "was", 4, "2026-12-31")?.id).toBe("oud");
  });

  it("geeft de nieuwe drager vanaf de eerste dag", () => {
    expect(dragerOp(rijen, "was", 4, "2027-01-01")?.id).toBe("nieuw");
  });

  it("geeft niets voor een andere fase of een andere taak", () => {
    expect(dragerOp(rijen, "was", 5, "2027-01-01")).toBeNull();
    expect(dragerOp(rijen, "tuin", 4, "2027-01-01")).toBeNull();
  });

  it("toont wat er al vastligt voor later, en niets als er niets vastligt", () => {
    expect(gepland(rijen, "was", 4, "2026-12-20")?.id).toBe("nieuw");
    expect(gepland(rijen, "was", 4, "2027-01-01")).toBeNull();
  });

  it("telt op elke dag met wie er die dag draagt", () => {
    const taak: Taak = { id: "was", naam: "Was", domein: "Huishouden", volgorde: 1, af_is: null, actief: true };
    expect(telling([taak], rijen, PERSONEN, "2026-12-31", [4]).perPersoon.map(({ aantal }) => aantal)).toEqual([0, 1]);
    expect(telling([taak], rijen, PERSONEN, "2027-01-01", [4]).perPersoon.map(({ aantal }) => aantal)).toEqual([1, 0]);
  });

  it("schrijft de geschiedenis met de oude en de nieuwe drager, de nieuwste eerst", () => {
    const meer = [...rijen.map((r) => (r.id === "nieuw" ? { ...r, geldig_tot: "2027-05-31", gewijzigd_door: "jan@voorbeeld.be" } : r)), rij({ id: "samen", soort: "samen", persoon_id: null, geldig_van: "2027-06-01" })];
    expect(geschiedenis(meer, "was", PERSONEN)).toEqual([
      { fase: 4, vanaf: "2027-06-01", van: "Sandra", naar: "Samen", door: null },
      { fase: 4, vanaf: "2027-01-01", van: "Jan", naar: "Sandra", door: "jan@voorbeeld.be" },
    ]);
  });

  it("noemt het begin van de afspraak geen wijziging", () => {
    expect(geschiedenis([rij({})], "was", PERSONEN)).toEqual([]);
  });
});

describe("een keuze in een vakje", () => {
  it("leest samen, n.v.t. en een volwassene", () => {
    expect(leesKeuze("samen", PERSONEN)).toEqual({ soort: "samen", persoon_id: null });
    expect(leesKeuze("nvt", PERSONEN)).toEqual({ soort: "nvt", persoon_id: null });
    expect(leesKeuze("j", PERSONEN)).toEqual({ soort: "persoon", persoon_id: "j" });
  });

  it("weigert een kind, een onbekende en een lege waarde", () => {
    expect(leesKeuze("f", PERSONEN)).toBeNull();
    expect(leesKeuze("x", PERSONEN)).toBeNull();
    expect(leesKeuze("", PERSONEN)).toBeNull();
  });

  it("zet een keuze terug om naar de waarde van de keuzelijst", () => {
    for (const waarde of ["samen", "nvt", "j", "s"]) expect(keuzewaarde(leesKeuze(waarde, PERSONEN))).toBe(waarde);
    expect(keuzewaarde(null)).toBe("");
  });

  it("vergelijkt twee keuzes", () => {
    expect(zelfdeKeuze(leesKeuze("j", PERSONEN), rij({}))).toBe(true);
    expect(zelfdeKeuze(leesKeuze("s", PERSONEN), rij({}))).toBe(false);
    expect(zelfdeKeuze(null, null)).toBe(true);
    expect(zelfdeKeuze(null, rij({}))).toBe(false);
  });

  it("geeft elk vakje zijn naam en kleur", () => {
    expect(dragernaam(rij({}), PERSONEN)).toBe("Jan");
    expect(dragerkleur(rij({}), PERSONEN)).toBe("jan");
    expect(dragernaam(rij({ soort: "samen", persoon_id: null }), PERSONEN)).toBe("Samen");
    expect(dragerkleur(rij({ soort: "samen", persoon_id: null }), PERSONEN)).toBe("samen");
    expect(dragernaam(rij({ soort: "nvt", persoon_id: null }), PERSONEN)).toBe("N.v.t.");
    expect(dragernaam(null, PERSONEN)).toBe("—");
  });
});

describe("dagen", () => {
  it("aanvaardt enkel een dag die bestaat", () => {
    expect(isDag("2027-01-01")).toBe(true);
    expect(isDag("2028-02-29")).toBe(true);
    expect(isDag("2027-02-29")).toBe(false);
    expect(isDag("2027-02-30")).toBe(false);
    expect(isDag("01/01/2027")).toBe(false);
    expect(isDag("")).toBe(false);
  });

  it("neemt vandaag in België, ook rond middernacht", () => {
    // 23.30 uur in Brussel op 31 december is in UTC nog 22.30 uur dezelfde dag.
    expect(vandaag(new Date("2026-12-31T22:30:00Z"))).toBe("2026-12-31");
    // 00.30 uur in Brussel op 1 januari is in UTC nog 31 december.
    expect(vandaag(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    // In de zomer loopt Brussel twee uur voor.
    expect(vandaag(new Date("2027-06-30T22:30:00Z"))).toBe("2027-07-01");
  });

  it("schrijft een dag zoals wij", () => {
    expect(dagTekst("2026-12-14")).toBe("14/12/2026");
  });
});

describe("een nieuwe taak", () => {
  const { taken } = blad1();

  it("komt achteraan in een bestaand domein, vóór het volgende", () => {
    const volgorde = volgordeVoorNieuw(taken, "Huishouden & maaltijden");
    expect(volgorde).toBe(61);
    const namen = perDomein([...taken, { id: "n", naam: "Ramen wassen", domein: "Huishouden & maaltijden", volgorde, af_is: null, actief: true }])[0].taken.map((taak) => taak.naam);
    expect(namen.at(-1)).toBe("Ramen wassen");
    expect(namen).toHaveLength(7);
  });

  it("komt in een nieuw domein achteraan", () => {
    expect(volgordeVoorNieuw(taken, "Auto")).toBe(230);
    expect(volgordeVoorNieuw([], "Auto")).toBe(10);
  });
});

describe("de last per soort taak", () => {
  /** De indeling zoals de migratie ze zet: uit het bestand zelf gelezen. */
  function ingedeeld(): { taken: Taak[]; rijen: Drager[] } {
    const { taken, rijen } = blad1();
    const sql = readFileSync(path.join(__dirname, "../../supabase/migrations/20261229100000_gezin_taaksoort.sql"), "utf8");
    const soort = new Map<string, string>();
    for (const [, naam, hoeVaak] of sql.matchAll(/\('((?:[^']|'')+)',\s+'(dagelijks|wekelijks|af_en_toe)'\)/g)) soort.set(naam.replace(/''/g, "'"), hoeVaak);
    return { taken: taken.map((taak) => ({ ...taak, hoe_vaak: isHoeVaak(soort.get(taak.naam)) ? (soort.get(taak.naam) as Taak["hoe_vaak"]) : null })), rijen };
  }

  it("deelt elke taak van blad 1 in", () => {
    const { taken } = ingedeeld();
    expect(taken).toHaveLength(22);
    expect(taken.filter((taak) => !taak.hoe_vaak).map((taak) => taak.naam)).toEqual([]);
  });

  it("splitst dezelfde telling op per soort, zonder een vakje te verliezen", () => {
    const { taken, rijen } = ingedeeld();
    const last = lastPerSoort(taken, rijen, PERSONEN, BEGIN);
    expect(last.map((regel) => [regel.soort, regel.taken])).toEqual([
      ["dagelijks", 5],
      ["wekelijks", 4],
      ["af_en_toe", 13],
    ]);
    const geheel = telling(taken, rijen, PERSONEN, BEGIN);
    for (const { persoon, aantal } of geheel.perPersoon) {
      expect(last.reduce((som, regel) => som + (regel.telling.perPersoon.find((rij) => rij.persoon.id === persoon.id)?.aantal ?? 0), 0)).toBe(aantal);
    }
    expect(last.reduce((som, regel) => som + regel.telling.samen, 0)).toBe(geheel.samen);
  });

  it("zet apart wat niet ingedeeld is, en laat een lege soort weg", () => {
    const { taken, rijen } = blad1();
    const gemengd = taken.map((taak, index) => ({ ...taak, hoe_vaak: index === 0 ? ("dagelijks" as const) : null, actief: index !== 1 }));
    const last = lastPerSoort(gemengd, rijen, PERSONEN, BEGIN);
    expect(last.map((regel) => [regel.soort, regel.taken])).toEqual([
      ["dagelijks", 1],
      [null, 20],
    ]);
  });

  it("herkent enkel de drie soorten", () => {
    expect(isHoeVaak("dagelijks")).toBe(true);
    expect(isHoeVaak("af_en_toe")).toBe(true);
    expect(isHoeVaak("soms")).toBe(false);
    expect(isHoeVaak(null)).toBe(false);
  });
});
