import { describe, expect, it } from "vitest";

import type { Persoon } from "@/lib/gezin/afspraak";
import { herinnerdag, hubkeuzes, hubwaarde, hubwaardeVan, hubwerkTekst, kanHubDragen, leesHubwaarde, leesHubwerk, metHubwerk, uurMinuutInBelgie, type Hubwerk } from "@/lib/gezin/hubwerk";
import { draagtTekst, metVooraf, ondertitel, type Kaart } from "@/lib/gezin/geheugen";
import { dragerVan, weekbeeld } from "@/lib/gezin/week";
import { treftAnder } from "@/lib/gezin/aanpassen";

const JAN: Persoon = { id: "p-jan", naam: "Jan", soort: "volwassene", kleur: "jan", volgorde: 1, gebruiker_id: "g1" };
const SANDRA: Persoon = { id: "p-sandra", naam: "Sandra", soort: "volwassene", kleur: "sandra", volgorde: 2, gebruiker_id: "g2" };
const werk = (anders: Partial<Hubwerk> = {}): Hubwerk => ({ werk: "herinneren", voor: SANDRA.id, door: JAN.id, staat: "open", ...anders });
const kaart = (anders: Record<string, unknown> = {}) => ({ wanneer: "2027-01-07", tijdstip: null, herhaling: null, geldig_tot: null, ...anders }) as Parameters<typeof herinnerdag>[0];

describe("wat de assistent draagt, op de kaart", () => {
  it("leest enkel volledig werk", () => {
    expect(leesHubwerk({ hub: werk() })).toEqual(werk());
    expect(leesHubwerk({ hub: { werk: "kopen", voor: "a", door: "b" } })).toBeNull();
    expect(leesHubwerk({ hub: { werk: "herinneren" } })).toBeNull();
    expect(leesHubwerk({})).toBeNull();
    expect(leesHubwerk(null)).toBeNull();
  });

  it("zet het werk erbij en haalt het weer weg, zonder de rest te raken", () => {
    const met = metHubwerk({ mee: ["zwemzak"] }, werk());
    expect(met).toEqual({ mee: ["zwemzak"], hub: werk() });
    expect(metHubwerk(met, null)).toEqual({ mee: ["zwemzak"] });
  });

  it("reist mee bij een verbetering", () => {
    expect(metVooraf({ mee: ["boek"] }, { hub: werk() }).hub).toEqual(werk());
  });

  it("maakt en leest de waarde van de keuzelijst", () => {
    expect(leesHubwaarde(hubwaarde("opvolgen", JAN.id))).toEqual({ werk: "opvolgen", voor: JAN.id });
    expect(leesHubwaarde("hub:kopen:p-jan")).toBeNull();
    expect(leesHubwaarde("hub:herinneren:p-jan:extra")).toBeNull();
    expect(leesHubwaarde("samen")).toBeNull();
    expect(hubwaardeVan({ draagt_soort: "hub", kenmerken: { hub: werk() } })).toBe("hub:herinneren:p-sandra");
    expect(hubwaardeVan({ draagt_soort: "persoon", kenmerken: { hub: werk() } })).toBe("");
  });

  it("biedt per volwassene een herinnering, en opvolgen en uitzoeken", () => {
    expect(hubkeuzes("De hub", [JAN, SANDRA], JAN.id).map((keuze) => keuze.naam)).toEqual(["De hub herinnert Jan", "De hub herinnert Sandra", "De hub volgt dit op", "De hub zoekt dit uit"]);
  });

  it("zegt in gewone woorden wat hij doet", () => {
    expect(hubwerkTekst(werk(), [JAN, SANDRA])).toBe("herinnert Sandra");
    expect(hubwerkTekst(werk({ werk: "opzoeken", voor: JAN.id }), [JAN, SANDRA])).toBe("zoekt dit uit voor Jan");
  });

  it("geeft geen bericht met aanvaarden of weigeren", () => {
    expect(treftAnder("hub:herinneren:p-sandra", JAN.id)).toBe(false);
    expect(treftAnder("hub", JAN.id)).toBe(false);
  });
});

describe("wat de assistent kan aannemen", () => {
  it("heeft een dag nodig om te herinneren", () => {
    expect(kanHubDragen({ soort: "te_doen", wanneer: null }, "herinneren", JAN.id, null)).toMatch(/dag/);
    expect(kanHubDragen({ soort: "te_doen", wanneer: "2027-01-07" }, "herinneren", JAN.id, null)).toBeNull();
    expect(kanHubDragen({ soort: "te_doen", wanneer: null }, "opvolgen", JAN.id, null)).toBeNull();
  });

  it("draagt van iets dat enkel voor jou is, enkel een herinnering aan jezelf", () => {
    const prive = { eigenaar: JAN.id };
    expect(kanHubDragen({ soort: "te_doen", wanneer: "2027-01-07" }, "herinneren", JAN.id, prive)).toBeNull();
    expect(kanHubDragen({ soort: "te_doen", wanneer: "2027-01-07" }, "herinneren", SANDRA.id, prive)).toMatch(/enkel voor jou/);
    expect(kanHubDragen({ soort: "te_doen", wanneer: "2027-01-07" }, "opzoeken", JAN.id, prive)).toMatch(/enkel voor jou/);
  });

  it("draagt geen weetje", () => {
    expect(kanHubDragen({ soort: "weetje", wanneer: null }, "opzoeken", JAN.id, null)).not.toBeNull();
  });
});

describe("wanneer een herinnering vertrekt", () => {
  it("op de dag zelf, vanaf 8 uur als er geen uur staat", () => {
    expect(herinnerdag(kaart(), werk(), "2027-01-06", "23:00")).toBeNull();
    expect(herinnerdag(kaart(), werk(), "2027-01-07", "07:55")).toBeNull();
    expect(herinnerdag(kaart(), werk(), "2027-01-07", "08:00")).toBe("2027-01-07");
  });

  it("vanaf het uur van de kaart", () => {
    expect(herinnerdag(kaart({ tijdstip: "17:30:00" }), werk(), "2027-01-07", "17:25")).toBeNull();
    expect(herinnerdag(kaart({ tijdstip: "17:30:00" }), werk(), "2027-01-07", "17:30")).toBe("2027-01-07");
  });

  it("haalt een gemiste dag in, en herinnert maar één keer", () => {
    expect(herinnerdag(kaart(), werk(), "2027-01-09", "06:00")).toBe("2027-01-07");
    expect(herinnerdag(kaart(), werk({ staat: "klaar" }), "2027-01-07", "12:00")).toBeNull();
  });

  it("herinnert bij iets dat terugkomt elke keer één keer", () => {
    const wekelijks = kaart({ herhaling: "wekelijks" });
    expect(herinnerdag(wekelijks, werk(), "2027-01-14", "09:00")).toBe("2027-01-14");
    expect(herinnerdag(wekelijks, werk({ laatst: "2027-01-14" }), "2027-01-14", "09:05")).toBeNull();
    expect(herinnerdag(wekelijks, werk({ laatst: "2027-01-14" }), "2027-01-15", "09:00")).toBeNull();
    expect(herinnerdag(wekelijks, werk({ laatst: "2027-01-14" }), "2027-01-21", "09:00")).toBe("2027-01-21");
    expect(herinnerdag(kaart({ herhaling: "wekelijks", geldig_tot: "2027-01-10" }), werk(), "2027-01-14", "09:00")).toBeNull();
    expect(herinnerdag(kaart({ herhaling: "dagelijks" }), werk(), "2027-01-08", "09:00")).toBe("2027-01-08");
  });

  it("doet niets voor ander werk", () => {
    expect(herinnerdag(kaart(), werk({ werk: "opvolgen" }), "2027-01-07", "12:00")).toBeNull();
  });

  it("leest het uur in België", () => {
    expect(uurMinuutInBelgie(new Date("2027-01-07T07:05:00Z"))).toBe("08:05");
    expect(uurMinuutInBelgie(new Date("2027-07-07T07:05:00Z"))).toBe("09:05");
  });
});

describe("de eigen naam van de assistent als drager", () => {
  const vanHub = { id: "k1", soort: "te_doen", titel: "Bib boeken terug", tekst: "", taak_id: null, draagt_soort: "hub", draagt_persoon_id: null, wanneer: "2027-01-07", tijdstip: null, herhaling: null, zekerheid: "gezegd", staat: "actief", geldig_van: "2027-01-01", geldig_tot: null, opgevolgd_door: null, vervalt_op: null, kenmerken: { hub: werk() } } as unknown as Kaart;

  it("heet de hub zolang niemand een naam meegeeft", () => {
    expect(draagtTekst(vanHub, [JAN, SANDRA])).toBe("De hub");
    expect(dragerVan(vanHub, "2027-01-07", [], [JAN, SANDRA]).naam).toBe("De hub");
  });

  it("draagt overal de naam die het gezin koos", () => {
    expect(draagtTekst(vanHub, [JAN, SANDRA], "Bert")).toBe("Bert");
    expect(ondertitel(vanHub, [JAN, SANDRA], "2027-01-05", "Bert")).toContain("Bert");
    expect(ondertitel(vanHub, [JAN, SANDRA], "2027-01-05", "Bert")).not.toContain("hub");
    expect(dragerVan(vanHub, "2027-01-07", [], [JAN, SANDRA], "Bert")).toEqual({ naam: "Bert", samen: false });
    expect(weekbeeld([vanHub], "2027-01-04", [], [JAN, SANDRA], "Bert")[3].items[0].drager).toBe("Bert");
  });
});
