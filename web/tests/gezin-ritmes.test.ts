import { describe, expect, it } from "vitest";

import type { Taak } from "@/lib/gezin/afspraak";
import type { Kaart } from "@/lib/gezin/geheugen";
import { BEGINRITME, eersteKeer, geldendeRitmes, herkenRitmes, kern, leerUitReacties, leesGroepen, leesJa, leesPatroon, lijstVoorAi, openVoorstellen, plusMaanden, taakVoor, volgendeVan, zekerheidstekst } from "@/lib/gezin/ritmes";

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

describe("een patroon in een reeks dagen", () => {
  it("ziet de gewone patronen, met een dag speling", () => {
    expect(leesPatroon(["2026-12-01", "2026-12-08", "2026-12-15"])).toEqual({ soort: "wekelijks", zekerheid: "vrij zeker", overgeslagen: 0 });
    expect(leesPatroon(["2026-12-01", "2026-12-09", "2026-12-15", "2026-12-22"])).toEqual({ soort: "wekelijks", zekerheid: "zeker", overgeslagen: 0 });
    expect(leesPatroon(["2026-11-03", "2026-11-17", "2026-12-01"])?.soort).toBe("tweewekelijks");
    expect(leesPatroon(["2026-10-01", "2026-11-01", "2026-12-02"])?.soort).toBe("maandelijks");
    expect(leesPatroon(["2025-03-10", "2025-09-12", "2026-03-11"])?.soort).toBe("halfjaarlijks");
    expect(leesPatroon(["2024-12-10", "2025-12-12", "2026-12-11"])?.soort).toBe("jaarlijks");
  });

  it("zegt na twee keer al misschien, en wordt zekerder met elke keer", () => {
    expect(leesPatroon(["2026-12-01", "2026-12-08"])).toEqual({ soort: "wekelijks", zekerheid: "misschien", overgeslagen: 0 });
    expect(leesPatroon(["2025-12-10", "2026-12-11"])).toEqual({ soort: "jaarlijks", zekerheid: "misschien", overgeslagen: 0 });
    expect(leesPatroon(["2026-12-01"])).toBeNull();
    expect(leesPatroon(["2026-12-01", "2026-12-01"])).toBeNull();
  });

  it("breekt niet op een overgeslagen keer, maar is er dan minder zeker van", () => {
    // Een week vakantie tussenin.
    expect(leesPatroon(["2026-12-01", "2026-12-08", "2026-12-22"])).toEqual({ soort: "wekelijks", zekerheid: "misschien", overgeslagen: 1 });
    expect(leesPatroon(["2026-11-24", "2026-12-01", "2026-12-08", "2026-12-22"])).toEqual({ soort: "wekelijks", zekerheid: "vrij zeker", overgeslagen: 1 });
    // Twee weken kerstvakantie.
    expect(leesPatroon(["2026-12-08", "2026-12-15", "2027-01-05", "2027-01-12"])).toEqual({ soort: "wekelijks", zekerheid: "vrij zeker", overgeslagen: 2 });
    // Een maand overgeslagen.
    expect(leesPatroon(["2026-08-01", "2026-09-01", "2026-11-01", "2026-12-01"])?.soort).toBe("maandelijks");
  });

  it("kiest het patroon dat gewoon past boven een patroon vol gaten", () => {
    // Om de twee weken, niet "elke week met telkens een gat".
    expect(leesPatroon(["2026-11-03", "2026-11-17", "2026-12-01", "2026-12-15"])).toEqual({ soort: "tweewekelijks", zekerheid: "zeker", overgeslagen: 0 });
  });

  it("ziet niets in wat geen patroon is", () => {
    expect(leesPatroon(["2026-12-01", "2026-12-04", "2026-12-07"])).toBeNull();
    expect(leesPatroon(["2026-12-01", "2026-12-08", "2026-12-11"])).toBeNull();
    expect(leesPatroon(["2026-12-01", "2027-02-20"])).toBeNull();
    // Meer gaten dan gewone stappen is geen patroon meer.
    expect(leesPatroon(["2026-11-03", "2026-11-17", "2026-12-01"])?.soort).not.toBe("wekelijks");
  });

  it("rekent maanden verder zonder een dag te verzinnen", () => {
    expect(plusMaanden("2026-08-31", 6)).toBe("2027-02-28");
    expect(plusMaanden("2026-03-15", 6)).toBe("2026-09-15");
    expect(volgendeVan("2026-03-11", "halfjaarlijks", "2026-12-16")).toBe("2027-03-11");
    expect(volgendeVan("2026-12-15", "wekelijks", "2026-12-16")).toBe("2026-12-22");
    expect(volgendeVan("2026-12-22", "wekelijks", "2026-12-16")).toBe("2026-12-29");
  });
});

describe("een ritme herkennen", () => {
  const sleutel = (kernen: string[]) => `herkend:${kernen.join("+")}`;
  const niets = { beslist: new Set<string>(), stil: () => false };
  const keer = (id: string, wanneer: string, over: Partial<Kaart> = {}) => kaart({ id, soort: "gebeurtenis", titel: "Zwemmen Finn", herhaling: null, wanneer, ...over });

  it("haalt de kern uit een titel: zonder hoofdletters, cijfers en leestekens", () => {
    expect(kern("  Zwemmen  Finn (3)! ")).toBe("zwemmen finn");
    expect(kern("Tandarts Noé")).toBe("tandarts noe");
    expect(kern("12/01")).toBe("");
  });

  it("stelt een ritme voor met het bewijs, de zekerheid en de eerstvolgende keer", () => {
    const kaarten = [keer("a", "2026-12-01"), keer("b", "2026-12-08", { titel: "zwemmen Finn" }), keer("c", "2026-12-15")];
    expect(herkenRitmes(kaarten, niets, "2026-12-16", sleutel)).toEqual([
      { sleutel: "herkend:zwemmen finn", titel: "Zwemmen Finn", taak_id: null, soort: "wekelijks", zekerheid: "vrij zeker", overgeslagen: 0, gezien: ["2026-12-01", "2026-12-08", "2026-12-15"], kaarten: ["a", "b", "c"], kernen: ["zwemmen finn"], dag: "2026-12-22", reden: "" },
    ]);
    // De titel die het vaakst voorkomt wint; bij gelijkspel de kortste.
    const namen = [keer("a", "2026-12-01", { titel: "Muziekles Noé" }), keer("b", "2026-12-08", { titel: "muziekles Noé" }), keer("c", "2026-12-15", { titel: "Muziekles Noé 3" }), keer("d", "2026-12-22", { titel: "Muziekles Noé" })];
    expect(herkenRitmes(namen, niets, "2026-12-16", sleutel)[0].titel).toBe("Muziekles Noé");
    // Twee keer volstaat voor een "misschien".
    expect(herkenRitmes([keer("a", "2026-12-08"), keer("b", "2026-12-15")], niets, "2026-12-16", sleutel)[0]).toMatchObject({ zekerheid: "misschien", dag: "2026-12-22" });
  });

  it("zwijgt als het al een ritme is, als er al over beslist is, na een nee, of als het al lang stilviel", () => {
    const kaarten = [keer("a", "2026-12-01"), keer("b", "2026-12-08"), keer("c", "2026-12-15")];
    expect(herkenRitmes([...kaarten, kaart({ id: "r", titel: "Zwemmen Finn", herhaling: "wekelijks" })], niets, "2026-12-16", sleutel)).toEqual([]);
    expect(herkenRitmes(kaarten, { ...niets, beslist: new Set(["herkend:zwemmen finn"]) }, "2026-12-16", sleutel)).toEqual([]);
    expect(herkenRitmes(kaarten, { ...niets, stil: (naam) => naam === "zwemmen finn" }, "2026-12-16", sleutel)).toEqual([]);
    expect(herkenRitmes(kaarten, niets, "2027-02-01", sleutel)).toEqual([]);
  });

  it("houdt taken uit elkaar en telt geen verbeterde of onzekere kaarten", () => {
    const gemengd = [keer("a", "2026-12-01", { taak_id: "t1" }), keer("b", "2026-12-09", { taak_id: "t2" }), keer("c", "2026-12-18", { taak_id: "t1" })];
    expect(herkenRitmes(gemengd, niets, "2026-12-19", sleutel)).toEqual([]);
    const metOud = [keer("a", "2026-12-01"), keer("b", "2026-12-08", { opgevolgd_door: "x" }), keer("c", "2026-12-15", { staat: "te_bekijken" }), keer("d", "2026-12-22", { soort: "weetje" })];
    expect(herkenRitmes(metOud, niets, "2026-12-16", sleutel)).toEqual([]);
  });
});

describe("de AI kijkt mee", () => {
  const sleutel = (kernen: string[]) => `herkend:${kernen.join("+")}`;
  const niets = { beslist: new Set<string>(), stil: () => false };
  const keer = (id: string, titel: string, wanneer: string) => kaart({ id, soort: "gebeurtenis", titel, herhaling: null, wanneer });
  const anders = [keer("a", "Zwemles Finn", "2026-12-01"), keer("b", "Finn gaat zwemmen", "2026-12-08"), keer("c", "Zwembad met Finn", "2026-12-15")];

  it("toont de AI enkel verwijzing, titel, dag en taak", () => {
    const { tekst, verwijzingen } = lijstVoorAi([...anders, kaart({ id: "r" }), keer("z", "Met | een\nstreep", "2026-12-20")], () => "Hobby's");
    expect(tekst.split("\n")).toEqual(["K1 | Zwemles Finn | 2026-12-01 (dinsdag)", "K2 | Finn gaat zwemmen | 2026-12-08 (dinsdag)", "K3 | Zwembad met Finn | 2026-12-15 (dinsdag)", "K4 | Met een streep | 2026-12-20 (zondag)"]);
    expect(verwijzingen.get("K2")).toBe("b");
    expect(verwijzingen.size).toBe(4);
  });

  it("houdt van het antwoord enkel over wat bestaat", () => {
    const verwijzingen = new Map([["K1", "a"], ["K2", "b"], ["K3", "c"]]);
    const groepen = leesGroepen({ groepen: [{ kaarten: ["k1", "K2", "K9", "K2"], herhaling: "wekelijks", reden: "  elke   dinsdag " }, { kaarten: ["K2", "K3"], herhaling: "jaarlijks", reden: "" }, { kaarten: "K1", herhaling: "x" }, 7] }, verwijzingen);
    // K2 hoort al bij de eerste groep, dus de tweede houdt één kaart over en valt weg.
    expect(groepen).toEqual([{ kaarten: ["a", "b"], vermoeden: "wekelijks", reden: "elke dinsdag" }]);
    expect(leesGroepen(null, verwijzingen)).toEqual([]);
    expect(leesGroepen({ groepen: [{ kaarten: ["K1", "K3"], herhaling: "onregelmatig", reden: "voor elke vakantie" }] }, verwijzingen)[0].vermoeden).toBeNull();
  });

  it("laat de code het patroon narekenen in een groep van de AI", () => {
    // Zonder de AI ziet de code hier niets: drie verschillende titels.
    expect(herkenRitmes(anders, niets, "2026-12-16", sleutel)).toEqual([]);
    const metAi = herkenRitmes(anders, { ...niets, groepen: [{ kaarten: ["a", "b", "c", "bestaat-niet"], vermoeden: "maandelijks", reden: "zwemmen met Finn" }] }, "2026-12-16", sleutel);
    expect(metAi).toHaveLength(1);
    // De code zegt wekelijks, wat de AI ook dacht.
    expect(metAi[0]).toMatchObject({ soort: "wekelijks", zekerheid: "vrij zeker", gezien: ["2026-12-01", "2026-12-08", "2026-12-15"], reden: "zwemmen met Finn", dag: "2026-12-22" });
  });

  it("houdt een vermoeden van de AI over als onzeker wanneer de dagen niet kloppen", () => {
    const los = [keer("a", "Koffers pakken", "2026-10-28"), keer("b", "Valiezen maken", "2026-12-19")];
    const voorstel = herkenRitmes(los, { ...niets, groepen: [{ kaarten: ["a", "b"], vermoeden: "maandelijks", reden: "telkens voor een schoolvakantie" }] }, "2026-12-20", sleutel);
    expect(voorstel[0]).toMatchObject({ zekerheid: "onzeker", soort: "maandelijks", reden: "telkens voor een schoolvakantie" });
    // Zonder vermoeden en zonder patroon: niets.
    expect(herkenRitmes(los, { ...niets, groepen: [{ kaarten: ["a", "b"], vermoeden: null, reden: "" }] }, "2026-12-20", sleutel)).toEqual([]);
  });

  it("toont niet twee keer hetzelfde, en blijft stil na een nee op het onderwerp", () => {
    const zelfde = [keer("a", "Zwemmen Finn", "2026-12-01"), keer("b", "Zwemmen Finn", "2026-12-08"), keer("c", "Zwemmen Finn", "2026-12-15")];
    // De AI zegt wat de code al zag: één voorstel.
    expect(herkenRitmes(zelfde, { ...niets, groepen: [{ kaarten: ["a", "b", "c"], vermoeden: "wekelijks", reden: "" }] }, "2026-12-16", sleutel)).toHaveLength(1);
    // De AI voegt een anders verwoorde kaart toe: enkel de grotere groep blijft.
    const groter = [...zelfde, keer("d", "Finn gaat zwemmen", "2026-12-22")];
    const voorstellen = herkenRitmes(groter, { ...niets, groepen: [{ kaarten: ["a", "b", "c", "d"], vermoeden: "wekelijks", reden: "" }] }, "2026-12-16", sleutel);
    expect(voorstellen).toHaveLength(1);
    expect(voorstellen[0].kaarten).toEqual(["a", "b", "c", "d"]);
    // Nee op "zwemmen finn" maakt ook de grotere groep stil: dat is de helft van haar onderwerpen.
    expect(herkenRitmes(groter, { ...niets, stil: (naam) => naam === "zwemmen finn", groepen: [{ kaarten: ["a", "b", "c", "d"], vermoeden: "wekelijks", reden: "" }] }, "2026-12-16", sleutel)).toEqual([]);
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
