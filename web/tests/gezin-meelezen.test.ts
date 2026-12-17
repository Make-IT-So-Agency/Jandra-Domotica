import { describe, expect, it } from "vitest";

import { OPVANG_DAGEN_VOORUIT, isMeeleesbron, planMeelezen, uitOpvang, uitWoning, type Opvangslot } from "@/lib/gezin/meelezen";

const VANDAAG = "2026-12-17";
const slot = (over: Partial<Opvangslot> = {}): Opvangslot => ({ kind: "Finn Festjens", datum: "2026-12-22", moment: "voormiddag", locatie: "", staat: "ingeschreven", ...over });

describe("opvangdagen meelezen", () => {
  it("maakt één kaart per dag, met per kind de momenten", () => {
    const [kaart, ...rest] = uitOpvang([slot(), slot({ moment: "namiddag" }), slot({ kind: "Noé Festjens", moment: "namiddag", locatie: "De Kring" })], VANDAAG);
    expect(rest).toEqual([]);
    expect(kaart).toMatchObject({ sleutel: "opvang:2026-12-22", bron: "opvang", soort: "gebeurtenis", titel: "Opvang Finn en Noé", wanneer: "2026-12-22", taak: "school", dingen: ["Finn", "Noé"] });
    expect(kaart.tekst).toBe("Finn: namiddag, voormiddag\nNoé: namiddag (De Kring)");
    expect(kaart.zin).toContain("Gelezen in Opvang op 17/12/2026: opvang op 22/12/2026.");
  });

  it("neemt enkel wat ingeschreven is of op de reservelijst staat, en zegt dat erbij", () => {
    expect(uitOpvang([slot({ staat: "vrij" }), slot({ staat: "volzet" }), slot({ staat: "gesloten" }), slot({ staat: "weg" })], VANDAAG)).toEqual([]);
    const [kaart] = uitOpvang([slot({ staat: "reservelijst" })], VANDAAG);
    expect(kaart.titel).toBe("Opvang Finn (reservelijst)");
    expect(kaart.tekst).toBe("Finn: voormiddag – reservelijst");
    expect(uitOpvang([slot(), slot({ moment: "namiddag", staat: "reservelijst" })], VANDAAG)[0].titel).toBe("Opvang Finn");
  });

  it("kijkt van vandaag tot twee maanden vooruit", () => {
    expect(uitOpvang([slot({ datum: "2026-12-16" })], VANDAAG)).toEqual([]);
    expect(uitOpvang([slot({ datum: VANDAAG })], VANDAAG)).toHaveLength(1);
    expect(uitOpvang([slot({ datum: "2027-06-01" })], VANDAAG)).toEqual([]);
    expect(OPVANG_DAGEN_VOORUIT).toBeGreaterThan(30);
  });

  it("geeft dezelfde afdruk zolang de dag hetzelfde zegt, ook op een andere dag gelezen", () => {
    const een = uitOpvang([slot(), slot({ moment: "namiddag" })], VANDAAG)[0];
    const morgen = uitOpvang([slot({ moment: "namiddag" }), slot()], "2026-12-18")[0];
    expect(morgen.afdruk).toBe(een.afdruk);
    expect(morgen.zin).not.toBe(een.zin);
    expect(uitOpvang([slot()], VANDAAG)[0].afdruk).not.toBe(een.afdruk);
    expect(uitOpvang([slot(), slot({ moment: "namiddag", staat: "reservelijst" })], VANDAAG)[0].afdruk).not.toBe(een.afdruk);
  });
});

describe("het woningdossier meelezen", () => {
  const onderhoud = { id: 12, wat: "Ketel nakijken", hoeVaak: "elk jaar", volgende: "2027-01-20", opmerking: "Firma Janssens" };
  const garantie = { id: 5, wat: "Warmtepomp", einde: "2031-06-30", opmerking: null };

  it("maakt van onderhoud iets te doen op de dag dat het weer moet", () => {
    const [kaart] = uitWoning("Ons huis", [onderhoud], [], VANDAAG);
    expect(kaart).toMatchObject({ sleutel: "woning:onderhoud:12", soort: "te_doen", titel: "Onderhoud: Ketel nakijken", wanneer: "2027-01-20", vervalt_op: null, taak: "onderhoud huis" });
    expect(kaart.tekst).toBe("elk jaar\nFirma Janssens");
    expect(kaart.zin).toBe("Gelezen in het woningdossier van Ons huis op 17/12/2026: Ketel nakijken, elk jaar, weer te doen op 20/01/2027.");
  });

  it("geeft wat nog nooit gebeurde geen dag, zodat de kaart niet elke nacht wijzigt", () => {
    const nooit = { ...onderhoud, volgende: null };
    const [kaart] = uitWoning("Ons huis", [nooit], [], VANDAAG);
    expect(kaart.wanneer).toBeNull();
    expect(kaart.tekst).toContain("Nog nooit gedaan");
    expect(uitWoning("Ons huis", [nooit], [], "2026-12-18")[0].afdruk).toBe(kaart.afdruk);
  });

  it("maakt van een garantie een weetje dat vervalt, en laat weg wat al vervallen is", () => {
    const [kaart] = uitWoning("Ons huis", [], [garantie], VANDAAG);
    expect(kaart).toMatchObject({ sleutel: "woning:garantie:5", soort: "weetje", titel: "Garantie: Warmtepomp", wanneer: null, vervalt_op: "2031-06-30" });
    expect(uitWoning("Ons huis", [], [{ ...garantie, einde: "2026-01-01" }], VANDAAG)).toEqual([]);
  });

  it("merkt een nieuwe beurt: de dag schuift op en de afdruk wijzigt", () => {
    const voor = uitWoning("Ons huis", [onderhoud], [], VANDAAG)[0];
    const na = uitWoning("Ons huis", [{ ...onderhoud, volgende: "2028-01-18" }], [], VANDAAG)[0];
    expect(na.sleutel).toBe(voor.sleutel);
    expect(na.afdruk).not.toBe(voor.afdruk);
  });
});

describe("wat een ronde van het meelezen doet", () => {
  const gewenst = uitOpvang([slot(), slot({ datum: "2026-12-23" }), slot({ datum: "2026-12-24" })], VANDAAG);

  it("maakt wat nieuw is, vernieuwt wat wijzigde, sluit af wat verdween, en laat de rest", () => {
    const plan = planMeelezen("opvang", gewenst, [
      { sleutel: "opvang:2026-12-22", kaart_id: "a", afdruk: gewenst[0].afdruk },
      { sleutel: "opvang:2026-12-23", kaart_id: "b", afdruk: "oud" },
      { sleutel: "opvang:2026-12-29", kaart_id: "c", afdruk: "x" },
      { sleutel: "woning:onderhoud:1", kaart_id: "d", afdruk: "y" },
    ]);
    expect(plan.nieuw.map((rij) => rij.sleutel)).toEqual(["opvang:2026-12-24"]);
    expect(plan.gewijzigd.map((rij) => [rij.gewenst.sleutel, rij.rij.kaart_id])).toEqual([["opvang:2026-12-23", "b"]]);
    // Wat van een andere bron is, blijft ongemoeid.
    expect(plan.weg.map((rij) => rij.sleutel)).toEqual(["opvang:2026-12-29"]);
    expect(plan.rest).toBe(0);
  });

  it("sluit alles van de bron af als ze niets meer zegt, en raakt de andere bron niet", () => {
    const plan = planMeelezen("opvang", [], [{ sleutel: "opvang:2026-12-22", kaart_id: "a", afdruk: "x" }, { sleutel: "woning:garantie:5", kaart_id: "b", afdruk: "y" }]);
    expect(plan.weg.map((rij) => rij.sleutel)).toEqual(["opvang:2026-12-22"]);
    expect(plan.nieuw).toEqual([]);
  });

  it("laat een gewiste kaart met rust zolang de bron hetzelfde zegt", () => {
    const plan = planMeelezen("opvang", [gewenst[0]], [{ sleutel: gewenst[0].sleutel, kaart_id: null, afdruk: gewenst[0].afdruk }]);
    expect(plan).toMatchObject({ nieuw: [], gewijzigd: [], weg: [] });
  });

  it("schrijft nooit meer dan het plafond per ronde", () => {
    const veel = uitOpvang(Array.from({ length: 40 }, (_, i) => slot({ datum: `2027-01-${String(i % 28 + 1).padStart(2, "0")}`, kind: `Kind${i}` })), VANDAAG);
    const plan = planMeelezen("opvang", veel, [], 10);
    expect(plan.nieuw).toHaveLength(10);
    expect(plan.rest).toBe(veel.length - 10);
  });

  it("kent enkel de eigen bronnen", () => {
    expect(isMeeleesbron("opvang")).toBe(true);
    expect(isMeeleesbron("woning")).toBe(true);
    expect(isMeeleesbron("bank")).toBe(false);
  });
});
