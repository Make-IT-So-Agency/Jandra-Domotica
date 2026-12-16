import { describe, expect, it } from "vitest";

import type { Taak } from "@/lib/gezin/afspraak";
import type { Kaart } from "@/lib/gezin/geheugen";
import { BEGINRITME, eersteKeer, geldendeRitmes, leesJa, openVoorstellen, taakVoor } from "@/lib/gezin/ritmes";

const taak = (naam: string, over: Partial<Taak> = {}): Taak => ({ id: `t-${naam}`, naam, domein: "", volgorde: 10, af_is: null, actief: true, ...over });
// De namen van blad 1.
const BLAD = [
  "Weekmenu & maaltijden",
  "Boodschappen & voorraad",
  "Schoonmaak & opruimen",
  "Was (sorteren, wassen, vouwen)",
  "Onderhoud huis & tuin",
  "Kapotte spullen repareren/vervangen",
  "School / opvang (communicatie & brieven)",
  "Kleding & schoenen (maten/seizoen)",
  "Hobby's, sport & vervoer",
  "Dokter, tandarts & vaccinaties",
  "Oppas regelen",
  "Verzorging & voer huisdieren",
  "Rekeningen betalen",
  "Belastingen & toeslagen",
  "Verzekeringen & energiecontracten",
  "Sparen & budgetteren",
  "Abonnementen beheren",
  "Gezinsagenda bijhouden",
  "Verjaardagen & cadeaus (familie/vrienden)",
  "Feestdagen & tradities voorbereiden",
  "Vakanties & weekendjes weg plannen",
  "Afspraken met vrienden/familie initiëren",
].map((naam) => taak(naam));

const kaart = (over: Partial<Kaart> = {}): Kaart =>
  ({ id: "k1", bron_id: "b1", soort: "ritme", titel: "Ketel", tekst: "", taak_id: null, draagt_soort: null, draagt_persoon_id: null, wanneer: "2026-01-15", tijdstip: null, herhaling: "jaarlijks", zekerheid: "gezegd", staat: "actief", geldig_van: "2026-01-01", geldig_tot: null, opgevolgd_door: null, vervalt_op: null, citaat: null, created_at: "2026-01-01T00:00:00Z", ...over }) as Kaart;

describe("het beginritme", () => {
  it("heeft unieke sleutels die de databank aanvaardt, en nooit een dagelijks ritme", () => {
    const sleutels = BEGINRITME.map((voorstel) => voorstel.sleutel);
    expect(new Set(sleutels).size).toBe(sleutels.length);
    for (const voorstel of BEGINRITME) {
      expect(voorstel.sleutel).toMatch(/^[a-z][a-z0-9:-]{1,79}$/);
      expect(["wekelijks", "tweewekelijks", "maandelijks", "jaarlijks"]).toContain(voorstel.herhaling);
      expect(voorstel.titel.length).toBeGreaterThan(3);
      expect(voorstel.reden.length).toBeGreaterThan(10);
      if (voorstel.herhaling === "jaarlijks") expect(voorstel.maand).toBeGreaterThanOrEqual(1);
    }
  });

  it("vindt voor elk voorstel met een taak een taak van blad 1", () => {
    for (const voorstel of BEGINRITME.filter((rij) => rij.taak)) {
      expect(taakVoor(voorstel, BLAD), voorstel.sleutel).not.toBeNull();
    }
    expect(taakVoor({ taak: "" }, BLAD)).toBeNull();
    expect(taakVoor({ taak: "kleding" }, [taak("Kleding & schoenen", { actief: false })])).toBeNull();
  });
});

describe("de eerste keer van een voorstel", () => {
  it("zet een jaarlijks ritme op de vijftiende van zijn maand, dit jaar of het volgende", () => {
    expect(eersteKeer({ herhaling: "jaarlijks", maand: 1 }, "2026-12-16")).toBe("2027-01-15");
    expect(eersteKeer({ herhaling: "jaarlijks", maand: 12 }, "2026-12-15")).toBe("2026-12-15");
    expect(eersteKeer({ herhaling: "jaarlijks", maand: 12 }, "2026-12-16")).toBe("2027-12-15");
    expect(eersteKeer({ herhaling: "jaarlijks", maand: 3 }, "2026-02-01")).toBe("2026-03-15");
  });

  it("zet een maandelijks ritme op de eerste van volgende maand, ook over nieuwjaar", () => {
    expect(eersteKeer({ herhaling: "maandelijks" }, "2026-12-16")).toBe("2027-01-01");
    expect(eersteKeer({ herhaling: "maandelijks" }, "2026-03-31")).toBe("2026-04-01");
  });

  it("zet een wekelijks ritme op de eerstvolgende keer van zijn weekdag, nooit vandaag", () => {
    // 16 december 2026 is een woensdag.
    expect(eersteKeer({ herhaling: "wekelijks", weekdag: 6 }, "2026-12-16")).toBe("2026-12-19");
    expect(eersteKeer({ herhaling: "wekelijks", weekdag: 0 }, "2026-12-16")).toBe("2026-12-20");
    expect(eersteKeer({ herhaling: "wekelijks", weekdag: 3 }, "2026-12-16")).toBe("2026-12-23");
  });
});

describe("wat nog open staat", () => {
  it("laat weg waar al over beslist is, en wat bij een geschrapte taak hoort", () => {
    const alles = openVoorstellen(BLAD, new Set(), "2026-12-16");
    expect(alles).toHaveLength(BEGINRITME.length);
    expect(openVoorstellen(BLAD, new Set(["huis:ketel", "auto:keuring"]), "2026-12-16")).toHaveLength(BEGINRITME.length - 2);
    const zonderKleding = openVoorstellen(BLAD.filter((rij) => !rij.naam.startsWith("Kleding")), new Set(), "2026-12-16");
    expect(zonderKleding.some((rij) => rij.voorstel.sleutel.startsWith("kleding:"))).toBe(false);
    // Wat geen taak heeft (de auto), blijft staan.
    expect(openVoorstellen([], new Set(), "2026-12-16").map((rij) => rij.voorstel.sleutel)).toEqual(BEGINRITME.filter((rij) => !rij.taak).map((rij) => rij.sleutel));
  });
});

describe("de ritmes die gelden", () => {
  it("neemt enkel actieve kaarten met een herhaling, de dichtste keer eerst", () => {
    const regels = geldendeRitmes(
      [
        kaart({ id: "a", titel: "Ketel", wanneer: "2026-01-15" }),
        kaart({ id: "b", titel: "Zwemmen", herhaling: "wekelijks", wanneer: "2026-12-01" }),
        kaart({ id: "c", titel: "Tanden poetsen", herhaling: "dagelijks" }),
        kaart({ id: "d", herhaling: null, soort: "gebeurtenis" }),
        kaart({ id: "e", opgevolgd_door: "x" }),
        kaart({ id: "f", staat: "voorgesteld" }),
        kaart({ id: "g", geldig_tot: "2026-06-01" }),
      ],
      "2026-12-16",
    );
    expect(regels.map((regel) => [regel.kaart.id, regel.volgende])).toEqual([
      ["b", "2026-12-22"],
      ["a", "2027-01-15"],
      ["c", null],
    ]);
  });
});

describe("ja zeggen op een voorstel", () => {
  it("vraagt een echte dag en een herhaling die geen elke dag is", () => {
    expect(leesJa("2027-01-20", "jaarlijks", "2026-12-16")).toEqual({ dag: "2027-01-20", herhaling: "jaarlijks" });
    expect(typeof leesJa("", "jaarlijks", "2026-12-16")).toBe("string");
    expect(typeof leesJa("20 januari", "jaarlijks", "2026-12-16")).toBe("string");
    expect(typeof leesJa("2027-01-20", "dagelijks", "2026-12-16")).toBe("string");
    expect(typeof leesJa("2027-01-20", "", "2026-12-16")).toBe("string");
    expect(typeof leesJa("2020-01-20", "jaarlijks", "2026-12-16")).toBe("string");
  });
});
