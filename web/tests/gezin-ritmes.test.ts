import { describe, expect, it } from "vitest";

import type { Taak } from "@/lib/gezin/afspraak";
import type { Kaart } from "@/lib/gezin/geheugen";
import { BEGINRITME, eersteKeer, geldendeRitmes, herkenRitmes, kern, leerUitReacties, leesJa, openVoorstellen, ritmeIn, taakVoor, zekerheidstekst } from "@/lib/gezin/ritmes";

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

describe("een ritme herkennen", () => {
  const sleutel = (naam: string, herhaling: string) => `herkend:${naam}:${herhaling}`;
  const keer = (id: string, wanneer: string, over: Partial<Kaart> = {}) => kaart({ id, soort: "gebeurtenis", titel: "Zwemmen Finn", herhaling: null, wanneer, ...over });

  it("haalt de kern uit een titel: zonder hoofdletters, cijfers en leestekens", () => {
    expect(kern("  Zwemmen  Finn (3)! ")).toBe("zwemmen finn");
    expect(kern("Tandarts Noé")).toBe("tandarts noe");
    expect(kern("12/01")).toBe("");
  });

  it("ziet enkel een ritme als elke stap even groot is, na minstens drie keer", () => {
    expect(ritmeIn(["2026-12-01", "2026-12-08", "2026-12-15"])).toBe("wekelijks");
    expect(ritmeIn(["2026-11-03", "2026-11-17", "2026-12-01"])).toBe("tweewekelijks");
    expect(ritmeIn(["2026-10-01", "2026-11-01", "2026-12-02"])).toBe("maandelijks");
    expect(ritmeIn(["2024-12-10", "2025-12-12", "2026-12-11"])).toBe("jaarlijks");
    expect(ritmeIn(["2026-12-01", "2026-12-08"])).toBeNull();
    expect(ritmeIn(["2026-12-01", "2026-12-08", "2026-12-08"])).toBeNull();
    expect(ritmeIn(["2026-12-01", "2026-12-08", "2026-12-22"])).toBeNull();
    expect(ritmeIn(["2026-12-01", "2026-12-04", "2026-12-07"])).toBeNull();
  });

  it("stelt een ritme voor met het bewijs en de eerstvolgende keer", () => {
    const kaarten = [keer("a", "2026-12-01"), keer("b", "2026-12-08", { titel: "zwemmen Finn" }), keer("c", "2026-12-15")];
    expect(herkenRitmes(kaarten, new Set(), "2026-12-16", sleutel)).toEqual([
      { sleutel: "herkend:zwemmen finn:wekelijks", titel: "Zwemmen Finn", taak_id: null, herhaling: "wekelijks", gezien: ["2026-12-01", "2026-12-08", "2026-12-15"], dag: "2026-12-22" },
    ]);
    // De titel die het vaakst voorkomt wint; bij gelijkspel de kortste.
    const namen = [keer("a", "2026-12-01", { titel: "Muziekles Noé" }), keer("b", "2026-12-08", { titel: "muziekles Noé" }), keer("c", "2026-12-15", { titel: "Muziekles Noé 3" }), keer("d", "2026-12-22", { titel: "Muziekles Noé" })];
    expect(herkenRitmes(namen, new Set(), "2026-12-16", sleutel)[0].titel).toBe("Muziekles Noé");
    // Staat de laatste keer nog voor de deur, dan is de volgende de keer daarna.
    const straks = [keer("a", "2026-12-08"), keer("b", "2026-12-15"), keer("c", "2026-12-22")];
    expect(herkenRitmes(straks, new Set(), "2026-12-16", sleutel)[0].dag).toBe("2026-12-29");
  });

  it("zwijgt als het al een ritme is, als er al over beslist is, of als het al lang stilviel", () => {
    const kaarten = [keer("a", "2026-12-01"), keer("b", "2026-12-08"), keer("c", "2026-12-15")];
    expect(herkenRitmes([...kaarten, kaart({ id: "r", titel: "Zwemmen Finn", herhaling: "wekelijks" })], new Set(), "2026-12-16", sleutel)).toEqual([]);
    expect(herkenRitmes(kaarten, new Set(["herkend:zwemmen finn:wekelijks"]), "2026-12-16", sleutel)).toEqual([]);
    expect(herkenRitmes(kaarten, new Set(), "2027-02-01", sleutel)).toEqual([]);
  });

  it("houdt taken uit elkaar en telt geen verbeterde of onzekere kaarten", () => {
    const gemengd = [keer("a", "2026-12-01", { taak_id: "t1" }), keer("b", "2026-12-08", { taak_id: "t2" }), keer("c", "2026-12-15", { taak_id: "t1" })];
    expect(herkenRitmes(gemengd, new Set(), "2026-12-16", sleutel)).toEqual([]);
    const metOud = [keer("a", "2026-12-01"), keer("b", "2026-12-08", { opgevolgd_door: "x" }), keer("c", "2026-12-15", { staat: "te_bekijken" }), keer("d", "2026-12-22", { soort: "weetje" })];
    expect(herkenRitmes(metOud, new Set(), "2026-12-16", sleutel)).toEqual([]);
  });
});

describe("leren uit wat jullie afvinken", () => {
  it("telt hoe vaak een ritme gedaan werd, één keer per dag", () => {
    const geleerd = leerUitReacties([
      { kaart_id: "k1", dag: "2026-12-01", reactie: "gedaan" },
      { kaart_id: "k1", dag: "2026-12-01", reactie: "niet_nodig" },
      { kaart_id: "k1", dag: "2026-12-08", reactie: "gedaan" },
      { kaart_id: "k2", dag: "2026-12-08", reactie: "niet_nodig" },
    ]);
    expect(geleerd.get("k1")).toEqual({ gedaan: 2, nogNodig: false });
    expect(geleerd.get("k2")).toEqual({ gedaan: 0, nogNodig: false });
    expect(zekerheidstekst("gezegd", 2)).toBe("gezegd · 2 keer gedaan");
    expect(zekerheidstekst("gezegd", 0)).toBe("gezegd");
  });

  it("vraagt of het nog nodig is na twee keer niet nodig op rij, niet eerder", () => {
    const rij = (dag: string, reactie: "gedaan" | "niet_nodig") => ({ kaart_id: "k1", dag, reactie });
    expect(leerUitReacties([rij("2026-12-01", "gedaan"), rij("2026-12-08", "niet_nodig"), rij("2026-12-15", "niet_nodig")]).get("k1")?.nogNodig).toBe(true);
    expect(leerUitReacties([rij("2026-12-01", "niet_nodig"), rij("2026-12-08", "niet_nodig"), rij("2026-12-15", "gedaan")]).get("k1")?.nogNodig).toBe(false);
    expect(leerUitReacties([rij("2026-12-15", "niet_nodig")]).get("k1")?.nogNodig).toBe(false);
  });
});
