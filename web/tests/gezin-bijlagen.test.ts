import { describe, expect, it } from "vitest";

import {
  MAX_BIJLAGEN,
  MAX_GROOTTE,
  controleerAanbod,
  grootteTekst,
  isBijlageId,
  leesBijlageIds,
  maakPad,
  nazichtTekst,
  planNazicht,
  type Nazicht,
  type Opslagbestand,
} from "@/lib/gezin/bijlagen";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const nu = new Date("2026-12-17T03:40:00Z");
const eergisteren = "2026-12-15T10:00:00Z";
const daarnet = "2026-12-17T03:00:00Z";
const bestand = (pad: string, grootte = 400_000, gemaaktOp: string | null = eergisteren): Opslagbestand => ({ pad, grootte, gemaaktOp });

describe("wat het formulier meestuurt", () => {
  it("houdt enkel geldige nummers over, elk één keer", () => {
    expect(leesBijlageIds([id(1), id(1).toUpperCase(), "../../etc", "", null, id(2)])).toEqual([id(1), id(2)]);
  });

  it("neemt er hoogstens zes", () => {
    expect(leesBijlageIds(Array.from({ length: 9 }, (_, n) => id(n)))).toHaveLength(MAX_BIJLAGEN);
  });

  it("herkent een nummer", () => {
    expect(isBijlageId(id(7))).toBe(true);
    expect(isBijlageId("7")).toBe(false);
    expect(isBijlageId(`${id(7)}/..`)).toBe(false);
  });

  it("maakt een pad waar geen naam van de gebruiker in zit", () => {
    expect(maakPad(id(3))).toBe(`bijlagen/${id(3)}.jpg`);
  });
});

describe("wat de hub aanvaardt", () => {
  it("weigert een lege of te grote foto", () => {
    expect(controleerAanbod(0)).toMatch(/leeg/);
    expect(controleerAanbod(Number.NaN)).toMatch(/leeg/);
    expect(controleerAanbod(MAX_GROOTTE + 1)).toMatch(/te groot/);
    expect(controleerAanbod(480_000)).toBeNull();
  });

  it("zegt de grootte in mensentaal", () => {
    expect(grootteTekst(480_000)).toBe("469 kB");
    expect(grootteTekst(1_572_864)).toBe("1,5 MB");
  });
});

describe("het nachtelijke nazicht", () => {
  const a = maakPad(id(1));
  const b = maakPad(id(2));
  const c = maakPad(id(3));
  const verwacht = [a, b, c].map((pad) => ({ pad, grootte: 400_000 }));
  const gekend = new Set([a, b, c]);

  it("doet niets als alles er twee keer staat", () => {
    const alles = [a, b, c].map((pad) => bestand(pad));
    expect(planNazicht(verwacht, gekend, alles, alles, nu)).toEqual({ kopieer: [], herstel: [], vermist: [], weesInEmmer: [], weesInKopie: [] });
  });

  it("kopieert wat nog geen kopie heeft, of een kopie van een andere grootte", () => {
    const plan = planNazicht(verwacht, gekend, [bestand(a), bestand(b), bestand(c)], [bestand(a), bestand(b, 12)], nu);
    expect(plan.kopieer).toEqual([b, c]);
    expect(plan.herstel).toEqual([]);
  });

  it("zet terug wat uit de hoofdbucket verdween, ook als er een leeg bestand staat", () => {
    const plan = planNazicht(verwacht, gekend, [bestand(a), bestand(c, 0)], [bestand(a), bestand(b), bestand(c)], nu);
    expect(plan.herstel).toEqual([b, c]);
    expect(plan.vermist).toEqual([]);
  });

  it("meldt wat nergens meer staat", () => {
    const plan = planNazicht(verwacht, gekend, [bestand(a)], [bestand(a)], nu);
    expect(plan.vermist).toEqual([b, c]);
  });

  it("ruimt in de hoofdbucket enkel op wat geen rij heeft en ouder is dan een dag", () => {
    const oud = maakPad(id(8));
    const vers = maakPad(id(9));
    const zonderDatum = maakPad(id(10));
    const lopend = maakPad(id(11));
    const plan = planNazicht(
      verwacht,
      new Set([...gekend, lopend]),
      [bestand(a), bestand(b), bestand(c), bestand(oud), bestand(vers, 400_000, daarnet), bestand(zonderDatum, 400_000, null), bestand(lopend)],
      [bestand(a), bestand(b), bestand(c)],
      nu,
    );
    expect(plan.weesInEmmer).toEqual([oud]);
  });

  it("haalt uit de kopie weg wat gewist is, maar niet wat nog aan een bron hangt", () => {
    const gewist = maakPad(id(8));
    const plan = planNazicht(verwacht, gekend, [bestand(a), bestand(b), bestand(c)], [bestand(a), bestand(b), bestand(c), bestand(gewist, 400_000, daarnet)], nu);
    expect(plan.weesInKopie).toEqual([gewist]);
  });
});

describe("de zin over het nazicht", () => {
  const moment = () => "17 december om 04:40";
  const basis: Nazicht = { gelopen_op: "2026-12-17T03:40:00Z", bijlagen: 12, gekopieerd: 0, hersteld: 0, vermist: 0, opgeruimd: 0, fout: null };

  it("zegt dat het nog moet gebeuren", () => {
    expect(nazichtTekst(null, moment)).toMatch(/nog niet nagekeken/);
  });

  it("zegt dat alles een kopie heeft", () => {
    expect(nazichtTekst(basis, moment)).toBe("12 foto's, nagekeken op 17 december om 04:40 · elk met een kopie.");
    expect(nazichtTekst({ ...basis, bijlagen: 1 }, moment)).toMatch(/^1 foto,/);
    expect(nazichtTekst({ ...basis, bijlagen: 0 }, moment)).toMatch(/nog niets te kopiëren/);
  });

  it("verzwijgt niet wat weg is, teruggezet werd of misliep", () => {
    expect(nazichtTekst({ ...basis, vermist: 2 }, moment)).toMatch(/2 niet meer te vinden/);
    expect(nazichtTekst({ ...basis, vermist: 2 }, moment)).not.toMatch(/elk met een kopie/);
    expect(nazichtTekst({ ...basis, hersteld: 1 }, moment)).toMatch(/1 teruggezet uit de kopie/);
    expect(nazichtTekst({ ...basis, fout: "de opslag antwoordt niet" }, moment)).toMatch(/mislukte.*de opslag antwoordt niet/);
  });
});
