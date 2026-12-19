import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import type { Persoon } from "@/lib/gezin/afspraak";
import {
  KAARTSOORTEN,
  dagVoluit,
  draagtTekst,
  extraTekst,
  leesExtra,
  maakKenmerken,
  schoonMee,
  isNummer,
  isVoorbij,
  leesKaartformulier,
  magSamenvoegen,
  magZichtbaarheidKiezen,
  ondertitel,
  splitsDingen,
  verbandGeldt,
  wanneerTekst,
  type Ding,
  type Kaart,
} from "@/lib/gezin/geheugen";

const SANDRA: Persoon = { id: "11111111-1111-4111-8111-111111111111", naam: "Sandra", soort: "volwassene", kleur: "sandra", volgorde: 1, gebruiker_id: null };
const JAN: Persoon = { id: "22222222-2222-4222-8222-222222222222", naam: "Jan", soort: "volwassene", kleur: "jan", volgorde: 2, gebruiker_id: null };
const FINN: Persoon = { id: "33333333-3333-4333-8333-333333333333", naam: "Finn", soort: "kind", kleur: null, volgorde: 3, gebruiker_id: null };
const PERSONEN = [SANDRA, JAN, FINN];
const TAAK = "44444444-4444-4444-8444-444444444444";
const TAKEN = [{ id: TAAK }];

function kaart(over: Partial<Kaart> = {}): Kaart {
  return {
    id: "k1",
    bron_id: "b1",
    soort: "weetje",
    titel: "Iets",
    tekst: "",
    taak_id: null,
    draagt_soort: null,
    draagt_persoon_id: null,
    wanneer: null,
    tijdstip: null,
    herhaling: null,
    zekerheid: "gezegd",
    staat: "actief",
    geldig_van: "2026-12-01",
    geldig_tot: null,
    opgevolgd_door: null,
    vervalt_op: null,
    citaat: null,
    created_at: "2026-12-01T10:00:00Z",
    ...over,
  };
}

function ding(over: Partial<Ding> = {}): Ding {
  return { id: "d1", naam: "Finn", soort: null, samengevoegd_met: null, prive: false, bijnamen: [], opgegaan: [], kaarten: 0, ...over };
}

function formulier(velden: Record<string, string>) {
  return leesKaartformulier((naam) => velden[naam] ?? "", PERSONEN, TAKEN);
}

describe("wanneer een kaart voorbij is", () => {
  it("is een verbeterde of afgesloten kaart voorbij, maar niet op haar laatste dag", () => {
    expect(isVoorbij(kaart({ opgevolgd_door: "k2" }), "2026-12-16")).toBe(true);
    expect(isVoorbij(kaart({ geldig_tot: "2026-12-15" }), "2026-12-16")).toBe(true);
    expect(isVoorbij(kaart({ geldig_tot: "2026-12-16" }), "2026-12-16")).toBe(false);
    expect(isVoorbij(kaart(), "2026-12-16")).toBe(false);
  });

  it("is een gebeurtenis voorbij de dag erna; iets te doen blijft staan", () => {
    expect(isVoorbij(kaart({ soort: "gebeurtenis", wanneer: "2026-12-16" }), "2026-12-16")).toBe(false);
    expect(isVoorbij(kaart({ soort: "gebeurtenis", wanneer: "2026-12-15" }), "2026-12-16")).toBe(true);
    expect(isVoorbij(kaart({ soort: "te_doen", wanneer: "2026-12-01" }), "2026-12-16")).toBe(false);
  });

  it("gebruikt dezelfde regel als de databank", () => {
    const sql = readFileSync(new URL("../../supabase/migrations/20261216100000_gezin_geheugen.sql", import.meta.url), "utf8");
    expect(sql).toContain("k.opgevolgd_door is null");
    expect(sql).toContain("(k.geldig_tot is null or k.geldig_tot >= p_vandaag)");
    expect(sql).toContain("not (k.soort = 'gebeurtenis' and k.wanneer is not null and k.wanneer < p_vandaag)");
    for (const soort of KAARTSOORTEN) expect(sql).toContain(`'${soort}'`);
  });
});

describe("een dag in woorden", () => {
  it("rekent de weekdag zelf uit", () => {
    expect(dagVoluit("2026-12-15")).toBe("dinsdag 15 december 2026");
    expect(dagVoluit("2027-01-01")).toBe("vrijdag 1 januari 2027");
    expect(dagVoluit("2028-02-29")).toBe("dinsdag 29 februari 2028");
  });

  it("zegt wanneer een kaart speelt", () => {
    expect(wanneerTekst(kaart({ wanneer: "2026-12-15", tijdstip: "16:30:00" }))).toBe("dinsdag 15 december 2026 om 16:30");
    expect(wanneerTekst(kaart({ herhaling: "wekelijks", wanneer: "2026-12-15" }))).toBe("elke week vanaf dinsdag 15 december 2026");
    expect(wanneerTekst(kaart())).toBe("");
  });

  it("vat een kaart samen in één regel", () => {
    expect(draagtTekst(kaart({ draagt_soort: "persoon", draagt_persoon_id: SANDRA.id }), PERSONEN)).toBe("Sandra");
    expect(draagtTekst(kaart({ draagt_soort: "samen" }), PERSONEN)).toBe("Samen");
    expect(ondertitel(kaart({ soort: "te_doen", wanneer: "2026-12-14", draagt_soort: "persoon", draagt_persoon_id: SANDRA.id }), PERSONEN, "2026-12-10")).toBe(
      "te doen · maandag 14 december 2026 · Sandra",
    );
    expect(ondertitel(kaart({ zekerheid: "gegokt", staat: "voorgesteld", opgevolgd_door: "k2" }), PERSONEN, "2026-12-10")).toBe(
      "weetje · gegokt · voorgesteld · verbeterd",
    );
  });
});

describe("het formulier van een kaart", () => {
  it("leest een volledige kaart", () => {
    expect(
      formulier({ soort: "te_doen", titel: "  Zwemzak   klaarzetten ", wanneer: "2026-12-14", tijdstip: "19:00", taak: TAAK, draagt: SANDRA.id, dingen: "Finn, zwembad" }),
    ).toEqual({
      gegevens: {
        soort: "te_doen",
        titel: "Zwemzak klaarzetten",
        tekst: "",
        taak_id: TAAK,
        draagt_soort: "persoon",
        draagt_persoon_id: SANDRA.id,
        wanneer: "2026-12-14",
        tijdstip: "19:00",
        herhaling: null,
        vervalt_op: null,
        kenmerken: { links: [] },
      },
      dingen: ["Finn", "zwembad"],
    });
  });

  it("weigert wat niet kan, met een gewone zin", () => {
    expect(formulier({ soort: "iets", titel: "x" })).toMatch(/Kies wat het is/);
    expect(formulier({ soort: "weetje", titel: " " })).toMatch(/titel/);
    expect(formulier({ soort: "weetje", titel: "x".repeat(201) })).toMatch(/te lang/);
    expect(formulier({ soort: "weetje", titel: "x", wanneer: "2026-02-30" })).toMatch(/bestaat niet/);
    expect(formulier({ soort: "weetje", titel: "x", tijdstip: "25:00", wanneer: "2026-12-14" })).toMatch(/uur/);
    expect(formulier({ soort: "weetje", titel: "x", tijdstip: "10:00" })).toMatch(/ook een dag/);
    expect(formulier({ soort: "gebeurtenis", titel: "x" })).toMatch(/dag nodig/);
    expect(formulier({ soort: "ritme", titel: "x" })).toMatch(/hoe vaak/);
    expect(formulier({ soort: "weetje", titel: "x", herhaling: "soms" })).toMatch(/hoe vaak/);
    expect(formulier({ soort: "weetje", titel: "x", taak: "55555555-5555-4555-8555-555555555555" })).toMatch(/taak/);
  });

  it("laat enkel een volwassene of samen dragen", () => {
    expect(formulier({ soort: "weetje", titel: "x", draagt: FINN.id })).toMatch(/uit de lijst/);
    expect(formulier({ soort: "weetje", titel: "x", draagt: "onbekend" })).toMatch(/uit de lijst/);
    const samen = formulier({ soort: "weetje", titel: "x", draagt: "samen" });
    expect(typeof samen !== "string" && samen.gegevens).toMatchObject({ draagt_soort: "samen", draagt_persoon_id: null });
  });

  it("splitst de dingen zonder dubbels of lege namen", () => {
    expect(splitsDingen("Finn, de  school ; finn\n , Juf Ans")).toEqual(["Finn", "de school", "Juf Ans"]);
    expect(splitsDingen("")).toEqual([]);
    expect(splitsDingen("a".repeat(100))[0]).toHaveLength(80);
    expect(splitsDingen(Array.from({ length: 30 }, (_, i) => `ding ${i}`).join(","))).toHaveLength(12);
  });
});

describe("wie wat mag in het geheugen", () => {
  it("laat enkel wie iets ingaf kiezen wie het ziet", () => {
    expect(magZichtbaarheidKiezen({ van_persoon_id: SANDRA.id }, SANDRA.id)).toBe(true);
    expect(magZichtbaarheidKiezen({ van_persoon_id: SANDRA.id }, JAN.id)).toBe(false);
    expect(magZichtbaarheidKiezen({ van_persoon_id: null }, JAN.id)).toBe(false);
  });

  it("houdt samenvoegen één stap, zodat het terug kan", () => {
    const finn = ding();
    const finneke = ding({ id: "d2", naam: "Finneke" });
    expect(magSamenvoegen(finneke, finn)).toBeNull();
    expect(magSamenvoegen(finn, finn)).toMatch(/zichzelf/);
    expect(magSamenvoegen(ding({ id: "d2", naam: "Finneke", samengevoegd_met: "d9" }), finn)).toMatch(/al samengevoegd/);
    expect(magSamenvoegen(finneke, ding({ samengevoegd_met: "d9" }))).toMatch(/zelf samengevoegd/);
    expect(magSamenvoegen(ding({ id: "d2", naam: "Finneke", opgegaan: ["Fi"] }), finn)).toMatch(/Maak die eerst los/);
  });

  it("voegt iets privé nooit samen met iets van het gezin", () => {
    expect(magSamenvoegen(ding({ id: "d2", naam: "Dokter", prive: true }), ding())).toMatch(/enkel voor jou/);
    expect(magSamenvoegen(ding({ id: "d2", naam: "Dokter" }), ding({ prive: true }))).toMatch(/enkel voor jou/);
  });

  it("kent het begin en het einde van een verband", () => {
    expect(verbandGeldt({ geldig_van: "2026-09-01", geldig_tot: "2027-06-30" }, "2026-12-16")).toBe(true);
    expect(verbandGeldt({ geldig_van: "2026-09-01", geldig_tot: "2027-06-30" }, "2027-07-01")).toBe(false);
    expect(verbandGeldt({ geldig_van: "2027-09-01", geldig_tot: null }, "2026-12-16")).toBe(false);
    expect(verbandGeldt({ geldig_van: null, geldig_tot: null }, "2026-12-16")).toBe(true);
  });

  it("laat enkel echte nummers door naar de databank", () => {
    expect(isNummer(SANDRA.id)).toBe(true);
    expect(isNummer("1 or 1=1")).toBe(false);
    expect(isNummer("")).toBe(false);
  });
});

describe("wie rijdt en wat mee moet", () => {
  it("leest enkel een volwassene van het gezin als chauffeur", () => {
    expect(leesExtra({ rijdt: JAN.id, mee: ["zwemzak"] }, PERSONEN)).toEqual({ rijdt: JAN.id, mee: ["zwemzak"] });
    expect(leesExtra({ rijdt: FINN.id }, PERSONEN)).toEqual({ rijdt: null, mee: [] });
    expect(leesExtra({ rijdt: "iemand anders", mee: "zwemzak" }, PERSONEN)).toEqual({ rijdt: null, mee: [] });
    expect(leesExtra(null, PERSONEN)).toEqual({ rijdt: null, mee: [] });
  });

  it("maakt de lijst proper: kort, zonder dubbels, hoogstens tien", () => {
    expect(schoonMee([" zwemzak ", "ZWEMZAK", "", 3, "hand  doek"])).toEqual(["zwemzak", "hand doek"]);
    expect(schoonMee(Array.from({ length: 14 }, (_, i) => `ding ${i}`))).toHaveLength(10);
    expect(schoonMee(["x".repeat(90)])[0]).toHaveLength(60);
    expect(schoonMee("zwemzak")).toEqual([]);
  });

  it("bewaart enkel wat ingevuld is, en zegt het in één regel", () => {
    expect(maakKenmerken({ rijdt: null, mee: [] })).toEqual({});
    expect(maakKenmerken({ rijdt: JAN.id, mee: [] })).toEqual({ rijdt: JAN.id });
    expect(extraTekst(kaart({ kenmerken: { rijdt: JAN.id, mee: ["zwemzak", "handdoek"] } }), PERSONEN)).toBe("Jan rijdt · mee: zwemzak, handdoek");
    expect(extraTekst(kaart({ kenmerken: { mee: ["zwemzak"] } }), PERSONEN)).toBe("mee: zwemzak");
    expect(extraTekst(kaart(), PERSONEN)).toBe("");
    expect(ondertitel(kaart({ soort: "gebeurtenis", wanneer: "2026-12-22", kenmerken: { rijdt: JAN.id } }), PERSONEN, "2026-12-16")).toContain("Jan rijdt");
  });

  it("leest ze uit het formulier, enkel bij een dag", () => {
    const goed = formulier({ soort: "gebeurtenis", titel: "Zwemmen", wanneer: "2026-12-22", rijdt: JAN.id, mee: "zwemzak, handdoek; duikbril" });
    expect(typeof goed).not.toBe("string");
    if (typeof goed !== "string") expect(goed.gegevens.kenmerken).toEqual({ rijdt: JAN.id, mee: ["zwemzak", "handdoek", "duikbril"], links: [] });
    const leeg = formulier({ soort: "weetje", titel: "Iets" });
    if (typeof leeg !== "string") expect(leeg.gegevens.kenmerken).toEqual({ links: [] });
    expect(formulier({ soort: "gebeurtenis", titel: "Zwemmen", wanneer: "2026-12-22", rijdt: FINN.id })).toBe("Kies wie rijdt uit de lijst.");
    expect(formulier({ soort: "weetje", titel: "Iets", mee: "zwemzak" })).toBe("Wie rijdt en wat mee moet, hoort bij een dag: kies ook een dag.");
  });
});
