import { describe, expect, it } from "vitest";

import type { Kaart } from "@/lib/gezin/geheugen";
import { PLANDAGEN, isTeLaat, planbeeld, plandag, teLaatTekst } from "@/lib/gezin/planning";
import { afvinksoort, isDagVanKaart, vinksleutel, type Signaal } from "@/lib/gezin/signalen";
import type { Weekdag } from "@/lib/gezin/week";

const VANDAAG = "2026-12-18";
const kaart = (velden: Partial<Kaart>): Kaart => ({
  id: "k", bron_id: "b", soort: "gebeurtenis", titel: "Iets", tekst: "", taak_id: null, draagt_soort: null, draagt_persoon_id: null, wanneer: null, tijdstip: null,
  herhaling: null, zekerheid: "gezegd", staat: "actief", geldig_van: "2026-12-01", geldig_tot: null, opgevolgd_door: null, vervalt_op: null, citaat: null, created_at: "2026-12-01T08:00:00Z", ...velden,
});
const signaal = (velden: Partial<Signaal>): Signaal => ({ id: "s", kaart_id: "k", voor_persoon_id: "jan", soort: "te_doen", dag: VANDAAG, tonen_vanaf: VANDAAG, tekst: "Iets", reactie: null, later_tot: null, created_at: "2026-12-18T06:00:00Z", ...velden });
const week = (items: [string, Kaart, string, boolean][]): Weekdag[] => {
  const dagen = new Map<string, Weekdag>();
  for (const [dag, k, drager, samen] of items) {
    const rij = dagen.get(dag) ?? { dag, items: [] };
    rij.items.push({ kaart: k, drager, samen });
    dagen.set(dag, rij);
  }
  return [...dagen.values()];
};

describe("de planning", () => {
  it("toont twee weken, vanaf vandaag", () => {
    const beeld = planbeeld([], [], VANDAAG, "Jan");
    expect(beeld.dagen).toHaveLength(PLANDAGEN);
    expect(beeld.dagen[0].dag).toBe(VANDAAG);
    expect(beeld.dagen[13].dag).toBe("2026-12-31");
    expect(beeld.teLaat).toEqual([]);
  });

  it("zet iets te doen waarvan de dag voorbij is apart, en al de rest op zijn dag of bij vandaag", () => {
    const laat = { signaal: signaal({ id: "s1", dag: "2026-12-15" }), kaart: kaart({ id: "a", soort: "te_doen", wanneer: "2026-12-15" }) };
    const zonderDag = { signaal: signaal({ id: "s2", dag: "2026-12-10" }), kaart: kaart({ id: "b", soort: "te_doen" }) };
    const morgen = { signaal: signaal({ id: "s3", soort: "gebeurtenis", dag: "2026-12-19" }), kaart: kaart({ id: "c", wanneer: "2026-12-19" }) };
    const vervalt = { signaal: signaal({ id: "s4", soort: "vervalt", dag: "2027-01-15" }), kaart: kaart({ id: "d", soort: "te_doen", vervalt_op: "2027-01-15" }) };
    const bericht = { signaal: signaal({ id: "s5", soort: "afspraak", kaart_id: null, tekst: "Jan wijzigde de afspraak" }), kaart: null };
    expect(isTeLaat(laat, VANDAAG)).toBe(true);
    expect(isTeLaat(zonderDag, VANDAAG)).toBe(false);
    expect(plandag(morgen, VANDAAG)).toBe("2026-12-19");
    expect(plandag(vervalt, VANDAAG)).toBe(VANDAAG);

    const beeld = planbeeld([laat, zonderDag, morgen, vervalt, bericht], [], VANDAAG, "Jan");
    expect(beeld.teLaat.map((rij) => rij.sleutel)).toEqual(["s1"]);
    expect(beeld.dagen[0].rijen.map((rij) => rij.sleutel)).toEqual(["s2", "s4", "s5"]);
    expect(beeld.dagen[0].rijen[2].titel).toBe("Jan wijzigde de afspraak");
    expect(beeld.dagen[1].rijen.map((rij) => rij.sleutel)).toEqual(["s3"]);
  });

  it("toont een kaart per dag één keer: het signaal van wie kijkt gaat voor op de week", () => {
    const zwemmen = kaart({ id: "z", titel: "Zwemmen", wanneer: "2026-12-19", tijdstip: "10:00" });
    const markt = kaart({ id: "m", titel: "Kerstmarkt", wanneer: "2026-12-19" });
    const beeld = planbeeld(
      [{ signaal: signaal({ id: "s1", kaart_id: "z", soort: "gebeurtenis", dag: "2026-12-19" }), kaart: zwemmen }],
      week([
        ["2026-12-19", zwemmen, "Jan", false],
        ["2026-12-19", markt, "", false],
      ]),
      VANDAAG,
      "Jan",
    );
    const zaterdag = beeld.dagen[1].rijen;
    expect(zaterdag.map((rij) => rij.titel)).toEqual(["Zwemmen", "Kerstmarkt"]);
    expect(zaterdag[0]).toMatchObject({ signalen: ["s1"], drager: "Jan", vanMij: true });
    expect(zaterdag[1]).toMatchObject({ signalen: [], drager: "", vanMij: false });
  });

  it("voegt twee signalen over dezelfde kaart samen, met 'te doen' als soort", () => {
    const factuur = kaart({ id: "f", soort: "te_doen", titel: "Factuur" });
    const beeld = planbeeld(
      [
        { signaal: signaal({ id: "s1", kaart_id: "f", soort: "vervalt", dag: "2027-01-15" }), kaart: factuur },
        { signaal: signaal({ id: "s2", kaart_id: "f", soort: "te_doen", dag: VANDAAG }), kaart: factuur },
      ],
      [],
      VANDAAG,
      "Jan",
    );
    expect(beeld.dagen[0].rijen).toHaveLength(1);
    expect(beeld.dagen[0].rijen[0]).toMatchObject({ signalen: ["s1", "s2"], soort: "te_doen" });
  });

  it("weet wat van wie kijkt is: wat die draagt of wat samen is", () => {
    const beeld = planbeeld(
      [],
      week([
        [VANDAAG, kaart({ id: "a", titel: "Van Sandra" }), "Sandra", false],
        [VANDAAG, kaart({ id: "b", titel: "Samen" }), "Samen", true],
        [VANDAAG, kaart({ id: "c", titel: "Van Jan" }), "Jan", false],
      ]),
      VANDAAG,
      "Jan",
    );
    expect(beeld.dagen[0].rijen.filter((rij) => rij.vanMij).map((rij) => rij.titel)).toEqual(["Samen", "Van Jan"]);
  });

  it("zet wat vandaag al afgevinkt is onderaan de dag, en enkel vandaag", () => {
    const vuilnis = kaart({ id: "v", titel: "Vuilnis", tijdstip: "07:00" });
    const beeld = planbeeld(
      [],
      week([
        [VANDAAG, vuilnis, "Jan", false],
        [VANDAAG, kaart({ id: "o", titel: "Oudercontact", tijdstip: "20:00" }), "Jan", false],
        ["2026-12-25", vuilnis, "Jan", false],
      ]),
      VANDAAG,
      "Jan",
      new Set(["v"]),
    );
    expect(beeld.dagen[0].rijen.map((rij) => [rij.titel, rij.klaar])).toEqual([["Oudercontact", false], ["Vuilnis", true]]);
    expect(beeld.dagen[7].rijen[0].klaar).toBe(false);
  });

  it("zegt hoe lang iets te laat is", () => {
    expect(teLaatTekst("2026-12-17", VANDAAG)).toBe("sinds gisteren");
    expect(teLaatTekst("2026-12-15", VANDAAG)).toBe("3 dagen te laat");
  });
});

describe("afvinken voor de ander", () => {
  it("laat enkel iets te doen of een keer van een ritme afvinken", () => {
    expect(afvinksoort(kaart({ soort: "te_doen", wanneer: "2026-12-20" }))).toBe("te_doen");
    expect(afvinksoort(kaart({ soort: "gebeurtenis", wanneer: "2026-12-20", herhaling: "wekelijks" }))).toBe("ritme");
    expect(afvinksoort(kaart({ soort: "gebeurtenis", wanneer: "2026-12-20" }))).toBeNull();
    expect(afvinksoort(kaart({ soort: "weetje" }))).toBeNull();
  });

  it("weet welke dagen bij een kaart horen", () => {
    expect(isDagVanKaart(kaart({ wanneer: "2026-12-20" }), "2026-12-20")).toBe(true);
    expect(isDagVanKaart(kaart({ wanneer: "2026-12-20" }), "2026-12-21")).toBe(false);
    expect(isDagVanKaart(kaart({ wanneer: "2026-12-15", herhaling: "wekelijks" }), "2026-12-22")).toBe(true);
    expect(isDagVanKaart(kaart({ wanneer: "2026-12-15", herhaling: "wekelijks" }), "2026-12-23")).toBe(false);
    expect(isDagVanKaart(kaart({ wanneer: null }), "2026-12-20")).toBe(false);
  });

  it("toont doorstreept wat voor een latere dag al afgevinkt is, door wie ook", () => {
    const morgen = "2026-12-19";
    const week: Weekdag[] = [{ dag: morgen, items: [{ kaart: kaart({ id: "k1", soort: "te_doen", wanneer: morgen }), drager: "Sandra", samen: false }] }];
    expect(planbeeld([], week, VANDAAG, "Jan").dagen[1].rijen[0].klaar).toBe(false);
    expect(planbeeld([], week, VANDAAG, "Jan", new Set([vinksleutel("k1", morgen)])).dagen[1].rijen[0].klaar).toBe(true);
    // Enkel vandaag telt het kale nummer van de kaart: een ritme van volgende week is daarmee niet gedaan.
    expect(planbeeld([], week, VANDAAG, "Jan", new Set(["k1"])).dagen[1].rijen[0].klaar).toBe(false);
  });
});
