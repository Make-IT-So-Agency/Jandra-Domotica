import { describe, expect, it } from "vitest";

import type { Drager, Persoon } from "@/lib/gezin/afspraak";
import type { Kaart } from "@/lib/gezin/geheugen";
import { bleefLiggen, dagnaam, dragerVan, maandagVan, weekbeeld, weekmelding } from "@/lib/gezin/week";

const PERSONEN: Persoon[] = [
  { id: "jan", naam: "Jan", soort: "volwassene", kleur: "jan", volgorde: 1, gebruiker_id: "g1" },
  { id: "sandra", naam: "Sandra", soort: "volwassene", kleur: "sandra", volgorde: 2, gebruiker_id: "g2" },
];
const DRAGERS: Drager[] = [
  { id: "d1", taak_id: "school", fase: 5, soort: "persoon", persoon_id: "sandra", geldig_van: "2026-01-01", geldig_tot: null, gewijzigd_door: null },
  { id: "d2", taak_id: "was", fase: 1, soort: "samen", persoon_id: null, geldig_van: "2026-01-01", geldig_tot: null, gewijzigd_door: null },
];
const kaart = (velden: Partial<Kaart>): Kaart => ({
  id: "k", bron_id: "b", soort: "gebeurtenis", titel: "Iets", tekst: "", taak_id: null, draagt_soort: null, draagt_persoon_id: null, wanneer: null, tijdstip: null,
  herhaling: null, zekerheid: "gezegd", staat: "actief", geldig_van: "2026-12-01", geldig_tot: null, opgevolgd_door: null, vervalt_op: null, citaat: null, created_at: "2026-12-01T08:00:00Z", ...velden,
});

describe("de week", () => {
  it("begint op maandag", () => {
    expect(maandagVan("2026-12-15")).toBe("2026-12-14");
    expect(maandagVan("2026-12-14")).toBe("2026-12-14");
    expect(maandagVan("2026-12-20")).toBe("2026-12-14");
    expect(dagnaam("2026-12-20")).toBe("zondag");
  });

  it("zet elke kaart op haar dag, op uur, en laat weg wat buiten de week valt", () => {
    const week = weekbeeld(
      [
        kaart({ id: "a", titel: "Tandarts", wanneer: "2026-12-15", tijdstip: "16:30" }),
        kaart({ id: "b", titel: "Zwemmen", wanneer: "2026-12-15", tijdstip: "09:00", taak_id: "school" }),
        kaart({ id: "c", titel: "Volgende week", wanneer: "2026-12-21" }),
        kaart({ id: "d", titel: "Weetje met dag", soort: "weetje", wanneer: "2026-12-16" }),
        kaart({ id: "e", titel: "Verbeterd", wanneer: "2026-12-16", opgevolgd_door: "x" }),
      ],
      "2026-12-14",
      DRAGERS,
      PERSONEN,
    );
    expect(week).toHaveLength(7);
    expect(week[1].items.map((item) => `${item.kaart.titel}:${item.drager}`)).toEqual(["Zwemmen:Sandra", "Tandarts:"]);
    expect(week.flatMap((dag) => dag.items)).toHaveLength(2);
  });

  it("toont elke keer van een ritme in de week, maar geen dagelijks ritme", () => {
    const week = weekbeeld(
      [
        kaart({ id: "r", titel: "Vuilnis", soort: "ritme", wanneer: "2026-12-02", herhaling: "wekelijks", draagt_soort: "samen" }),
        kaart({ id: "s", titel: "Tanden poetsen", soort: "ritme", wanneer: "2026-12-01", herhaling: "dagelijks" }),
      ],
      "2026-12-14",
      DRAGERS,
      PERSONEN,
    );
    expect(week.map((dag) => dag.items.length)).toEqual([0, 0, 1, 0, 0, 0, 0]);
    expect(week[2].items[0]).toMatchObject({ drager: "Samen", samen: true });
  });

  it("zoekt de drager: de kaart, dan wie uitvoert, dan wie vooruitziet", () => {
    expect(dragerVan(kaart({ draagt_soort: "persoon", draagt_persoon_id: "jan", taak_id: "school" }), "2026-12-15", DRAGERS, PERSONEN)).toEqual({ naam: "Jan", samen: false });
    expect(dragerVan(kaart({ taak_id: "school" }), "2026-12-15", DRAGERS, PERSONEN)).toEqual({ naam: "Sandra", samen: false });
    expect(dragerVan(kaart({ taak_id: "was" }), "2026-12-15", DRAGERS, PERSONEN)).toEqual({ naam: "Samen", samen: true });
    expect(dragerVan(kaart({}), "2026-12-15", DRAGERS, PERSONEN)).toEqual({ naam: "", samen: false });
  });
});

describe("het weekoverleg", () => {
  it("krijgt wat een week bleef liggen zonder reactie", () => {
    expect(bleefLiggen({ tonen_vanaf: "2026-12-08", reactie: null }, "2026-12-15")).toBe(true);
    expect(bleefLiggen({ tonen_vanaf: "2026-12-09", reactie: null }, "2026-12-15")).toBe(false);
    expect(bleefLiggen({ tonen_vanaf: "2026-12-01", reactie: "later" }, "2026-12-15")).toBe(false);
  });

  it("vat de week samen in een melding", () => {
    expect(weekmelding(0, 0).tekst).toBe("Volgende week: een lege week.");
    expect(weekmelding(5, 2).tekst).toBe("Volgende week: 5 dingen in de agenda, 2 punten om te bespreken.");
  });
});
