import { describe, expect, it } from "vitest";

import type { Drager, Persoon } from "@/lib/gezin/afspraak";
import type { Kaart } from "@/lib/gezin/geheugen";
import { isVerlopen, knoppenVoor, naReactie, opPauze, pasPlafondToe, planSignalen, rondeTekst, staatOpVandaag, volgendeKeer, volgendeMaandag, voorWie, wanneerKort, type Gepland, type Signaalkaart } from "@/lib/gezin/signalen";

// Dinsdag 15 december 2026.
const DAG = "2026-12-15";
const JAN: Persoon = { id: "jan", naam: "Jan", soort: "volwassene", kleur: "jan", volgorde: 1, gebruiker_id: "g1" };
const SANDRA: Persoon = { id: "sandra", naam: "Sandra", soort: "volwassene", kleur: "sandra", volgorde: 2, gebruiker_id: "g2" };
const FINN: Persoon = { id: "finn", naam: "Finn", soort: "kind", kleur: null, volgorde: 3, gebruiker_id: null };
const PERSONEN = [JAN, SANDRA, FINN];
const DRAGERS: Drager[] = [
  { id: "d1", taak_id: "school", fase: 1, soort: "persoon", persoon_id: "sandra", geldig_van: "2026-01-01", geldig_tot: null, gewijzigd_door: null },
  { id: "d2", taak_id: "was", fase: 1, soort: "samen", persoon_id: null, geldig_van: "2026-01-01", geldig_tot: null, gewijzigd_door: null },
  { id: "d3", taak_id: "tuin", fase: 1, soort: "nvt", persoon_id: null, geldig_van: "2026-01-01", geldig_tot: null, gewijzigd_door: null },
];

function rij(velden: Partial<Kaart> = {}, bron: Partial<Omit<Signaalkaart, "kaart">> = {}): Signaalkaart {
  return {
    kaart: {
      id: "k1", bron_id: "b1", soort: "te_doen", titel: "Zwemzak", tekst: "", taak_id: null, draagt_soort: null, draagt_persoon_id: null,
      wanneer: null, tijdstip: null, herhaling: null, zekerheid: "gezegd", staat: "actief", geldig_van: DAG, geldig_tot: null,
      opgevolgd_door: null, vervalt_op: null, citaat: null, created_at: "2026-12-15T08:00:00Z", ...velden,
    },
    eigenaar: "jan",
    prive: false,
    ...bron,
  };
}

const plan = (kaarten: Signaalkaart[], dag = DAG, pauzes = [] as Parameters<typeof planSignalen>[3]) => planSignalen(kaarten, DRAGERS, PERSONEN, pauzes, dag);
const kort = (lijst: Gepland[]) => lijst.map((s) => `${s.soort} ${s.voor_persoon_id} ${s.dag} vanaf ${s.tonen_vanaf}`);

describe("bij wie een kaart komt", () => {
  it("volgt wie de kaart draagt, dan fase 1 van de taak, dan wie het ingaf", () => {
    expect(voorWie(rij({ draagt_soort: "persoon", draagt_persoon_id: "sandra", taak_id: "was" }), DAG, DRAGERS, PERSONEN)).toEqual(["sandra"]);
    expect(voorWie(rij({ draagt_soort: "samen" }), DAG, DRAGERS, PERSONEN)).toEqual(["jan", "sandra"]);
    // Wat de assistent draagt, komt bij niemand op de lijst, ook niet bij wie het ingaf.
    expect(voorWie(rij({ draagt_soort: "hub", taak_id: "school" }, { eigenaar: "jan" }), DAG, DRAGERS, PERSONEN)).toEqual([]);
    expect(voorWie(rij({ taak_id: "school" }), DAG, DRAGERS, PERSONEN)).toEqual(["sandra"]);
    expect(voorWie(rij({ taak_id: "was" }), DAG, DRAGERS, PERSONEN)).toEqual(["jan", "sandra"]);
    expect(voorWie(rij({ taak_id: "tuin" }), DAG, DRAGERS, PERSONEN)).toEqual(["jan"]);
    expect(voorWie(rij(), DAG, DRAGERS, PERSONEN)).toEqual(["jan"]);
    expect(voorWie(rij({}, { eigenaar: null }), DAG, DRAGERS, PERSONEN)).toEqual(["jan", "sandra"]);
  });

  it("stuurt iets “enkel voor mij” enkel naar de eigenaar, wat de kaart ook zegt", () => {
    expect(voorWie(rij({ draagt_soort: "samen", taak_id: "school" }, { prive: true, eigenaar: "jan" }), DAG, DRAGERS, PERSONEN)).toEqual(["jan"]);
    expect(voorWie(rij({ draagt_soort: "persoon", draagt_persoon_id: "sandra" }, { prive: true, eigenaar: "jan" }), DAG, DRAGERS, PERSONEN)).toEqual(["jan"]);
  });

  it("stuurt nooit iets naar een kind", () => {
    expect(voorWie(rij({ draagt_soort: "persoon", draagt_persoon_id: "finn" }), DAG, DRAGERS, PERSONEN)).toEqual(["jan"]);
  });
});

describe("signalen plannen", () => {
  it("zet iets te doen de avond ervoor klaar, en zonder dag meteen", () => {
    expect(kort(plan([rij({ wanneer: "2026-12-16" })]))).toEqual(["te_doen jan 2026-12-16 vanaf 2026-12-15"]);
    expect(plan([rij({ wanneer: "2026-12-17" })])).toEqual([]);
    expect(kort(plan([rij()]))).toEqual(["te_doen jan 2026-12-15 vanaf 2026-12-15"]);
  });

  it("blijft iets te doen tonen dat te laat is", () => {
    expect(kort(plan([rij({ wanneer: "2026-12-10" })]))).toEqual(["te_doen jan 2026-12-10 vanaf 2026-12-09"]);
  });

  it("meldt een gebeurtenis de avond ervoor, en niet meer als ze voorbij is", () => {
    expect(kort(plan([rij({ soort: "gebeurtenis", wanneer: "2026-12-16", taak_id: "school" })]))).toEqual(["gebeurtenis sandra 2026-12-16 vanaf 2026-12-15"]);
    expect(plan([rij({ soort: "gebeurtenis", wanneer: "2026-12-14" })])).toEqual([]);
  });

  it("meldt wat vervalt dertig dagen vooraf", () => {
    expect(kort(plan([rij({ soort: "weetje", vervalt_op: "2027-01-14" })]))).toEqual(["vervalt jan 2027-01-14 vanaf 2026-12-15"]);
    expect(plan([rij({ soort: "weetje", vervalt_op: "2027-01-15" })])).toEqual([]);
    expect(plan([rij({ soort: "weetje", vervalt_op: "2026-12-01" })])).toEqual([]);
  });

  it("meldt een ritme de avond voor elke keer, maar geen dagelijks of voorgesteld ritme", () => {
    const ritme = { soort: "ritme" as const, wanneer: "2026-12-02", herhaling: "wekelijks" as const };
    expect(kort(plan([rij(ritme)]))).toEqual(["ritme jan 2026-12-16 vanaf 2026-12-15"]);
    expect(plan([rij(ritme)], "2026-12-16").map((s) => s.dag)).toEqual(["2026-12-16"]);
    expect(plan([rij(ritme)], "2026-12-17")).toEqual([]);
    expect(plan([rij({ ...ritme, herhaling: "dagelijks" })])).toEqual([]);
    expect(plan([rij({ ...ritme, staat: "voorgesteld" })])).toEqual([]);
  });

  it("legt wat de hub niet kon lezen meteen voor aan wie het ingaf", () => {
    expect(kort(plan([rij({ staat: "te_bekijken", soort: "weetje", taak_id: "school" }, { eigenaar: "jan" })]))).toEqual(["te_bekijken jan 2026-12-15 vanaf 2026-12-15"]);
  });

  it("zet wat samen gedragen wordt bij allebei", () => {
    expect(plan([rij({ taak_id: "was" })]).map((s) => s.voor_persoon_id)).toEqual(["jan", "sandra"]);
  });

  it("geeft niets voor een kaart die verbeterd of afgesloten is", () => {
    expect(plan([rij({ opgevolgd_door: "k2" }), rij({ geldig_tot: "2026-12-14" })])).toEqual([]);
  });

  it("geeft niets nieuws voor een taak op pauze, of als het hele gezin op pauze staat", () => {
    const kaarten = [rij({ taak_id: "school" }), rij({ id: "k2", taak_id: "was" })];
    expect(plan(kaarten, DAG, [{ id: "p", taak_id: "school", van: "2026-12-01", tot: null }]).map((s) => s.kaart_id)).toEqual(["k2", "k2"]);
    expect(plan(kaarten, DAG, [{ id: "p", taak_id: null, van: "2026-12-15", tot: "2026-12-15" }])).toEqual([]);
    expect(plan(kaarten, DAG, [{ id: "p", taak_id: null, van: "2026-12-16", tot: null }])).toHaveLength(3);
    expect(opPauze([{ id: "p", taak_id: "was", van: "2026-12-01", tot: "2026-12-14" }], "was", DAG)).toBe(false);
  });
});

describe("een ritme", () => {
  it("vindt de eerstvolgende keer", () => {
    expect(volgendeKeer("2026-12-02", "wekelijks", DAG)).toBe("2026-12-16");
    expect(volgendeKeer("2026-12-01", "wekelijks", DAG)).toBe(DAG);
    expect(volgendeKeer("2026-12-02", "tweewekelijks", DAG)).toBe("2026-12-16");
    expect(volgendeKeer("2026-12-09", "tweewekelijks", DAG)).toBe("2026-12-23");
    expect(volgendeKeer("2026-10-20", "maandelijks", DAG)).toBe("2026-12-20");
    expect(volgendeKeer("2026-10-10", "maandelijks", DAG)).toBe("2027-01-10");
    expect(volgendeKeer("2026-01-31", "maandelijks", "2027-02-01")).toBe("2027-02-28");
    expect(volgendeKeer("2020-03-12", "jaarlijks", DAG)).toBe("2027-03-12");
    expect(volgendeKeer("2020-12-24", "jaarlijks", DAG)).toBe("2026-12-24");
    expect(volgendeKeer("2027-02-01", "wekelijks", DAG)).toBe("2027-02-01");
    expect(volgendeKeer("2026-12-02", "dagelijks", DAG)).toBeNull();
  });
});

describe("het plafond", () => {
  const nieuw = (aantal: number, persoon: string): Gepland[] =>
    Array.from({ length: aantal }, (_, i) => ({ kaart_id: `k${i}`, voor_persoon_id: persoon, soort: "te_doen" as const, dag: `2026-12-${String(30 - i).padStart(2, "0")}`, tonen_vanaf: DAG }));

  it("laat per persoon hoogstens acht nieuwe signalen per dag door, het dringendste eerst", () => {
    const { door, uitgesteld } = pasPlafondToe([...nieuw(10, "jan"), ...nieuw(3, "sandra")], new Map());
    expect(door.filter((s) => s.voor_persoon_id === "jan")).toHaveLength(8);
    expect(door.filter((s) => s.voor_persoon_id === "sandra")).toHaveLength(3);
    expect(uitgesteld).toBe(2);
    expect(door.filter((s) => s.voor_persoon_id === "jan").map((s) => s.dag)).not.toContain("2026-12-30");
  });

  it("laat wat een dag heeft voorgaan op wat er geen heeft", () => {
    const zonderDag: Gepland[] = Array.from({ length: 8 }, (_, i) => ({ kaart_id: `z${i}`, voor_persoon_id: "jan", soort: "te_doen" as const, dag: DAG, tonen_vanaf: DAG }));
    const morgen: Gepland = { kaart_id: "m", voor_persoon_id: "jan", soort: "gebeurtenis", dag: "2026-12-16", tonen_vanaf: DAG };
    expect(pasPlafondToe([...zonderDag, morgen], new Map()).door.map((s) => s.kaart_id)).toContain("m");
  });

  it("telt mee wat iemand vandaag al kreeg", () => {
    expect(pasPlafondToe(nieuw(3, "jan"), new Map([["jan", 7]]))).toMatchObject({ uitgesteld: 2 });
  });
});

describe("reageren", () => {
  it("sluit af bij gedaan en niet nodig, en stelt uit bij later en kan niet", () => {
    expect(naReactie("gedaan", DAG)).toEqual({ later_tot: null, klaar: true });
    expect(naReactie("niet_nodig", DAG)).toEqual({ later_tot: null, klaar: true });
    expect(naReactie("later", DAG)).toEqual({ later_tot: "2026-12-16", klaar: false });
    expect(naReactie("kan_niet", DAG)).toEqual({ later_tot: "2026-12-21", klaar: false });
  });

  it("rekent de volgende maandag, ook vanaf een maandag of een zondag", () => {
    expect(volgendeMaandag("2026-12-14")).toBe("2026-12-21");
    expect(volgendeMaandag("2026-12-20")).toBe("2026-12-21");
  });

  it("toont een signaal pas vanaf zijn dag, en opnieuw na het uitstel", () => {
    expect(staatOpVandaag({ tonen_vanaf: "2026-12-16", reactie: null, later_tot: null }, DAG)).toBe(false);
    expect(staatOpVandaag({ tonen_vanaf: DAG, reactie: null, later_tot: null }, DAG)).toBe(true);
    expect(staatOpVandaag({ tonen_vanaf: DAG, reactie: "gedaan", later_tot: null }, DAG)).toBe(false);
    expect(staatOpVandaag({ tonen_vanaf: DAG, reactie: "later", later_tot: "2026-12-16" }, DAG)).toBe(false);
    expect(staatOpVandaag({ tonen_vanaf: DAG, reactie: "later", later_tot: "2026-12-16" }, "2026-12-16")).toBe(true);
  });

  it("laat een gebeurtenis of ritme van gisteren vallen, maar niet wat nog te doen is", () => {
    expect(isVerlopen({ soort: "gebeurtenis", dag: "2026-12-14" }, DAG)).toBe(true);
    expect(isVerlopen({ soort: "ritme", dag: DAG }, DAG)).toBe(false);
    expect(isVerlopen({ soort: "te_doen", dag: "2026-12-01" }, DAG)).toBe(false);
  });

  it("geeft bij een bericht over de afspraak enkel “Gezien”", () => {
    expect(knoppenVoor("afspraak")).toEqual([{ reactie: "gedaan", naam: "Gezien" }]);
    expect(knoppenVoor("te_doen").map((knop) => knop.reactie)).toEqual(["gedaan", "later", "niet_nodig", "kan_niet"]);
  });

  it("zegt in een woord wanneer het is", () => {
    expect([wanneerKort(DAG, DAG), wanneerKort("2026-12-16", DAG), wanneerKort("2026-12-10", DAG), wanneerKort("2026-12-25", DAG)]).toEqual(["vandaag", "morgen", "te laat", ""]);
  });
});

describe("de zin over de laatste ronde", () => {
  const tijd = () => "15 december om 03:40";
  it("zegt wat er klaargezet is, wat wacht, of wat misliep", () => {
    expect(rondeTekst(null, tijd)).toContain("nog geen");
    expect(rondeTekst({ gelopen_op: "x", nieuw: 0, uitgesteld: 0, fout: null }, tijd)).toBe("Laatst nagekeken op 15 december om 03:40: niets nieuws.");
    expect(rondeTekst({ gelopen_op: "x", nieuw: 3, uitgesteld: 2, fout: null }, tijd)).toContain("3 nieuwe signalen, 2 wachten tot morgen");
    expect(rondeTekst({ gelopen_op: "x", nieuw: 0, uitgesteld: 0, fout: "de databank antwoordde niet" }, tijd)).toContain("mislukte");
  });
});
