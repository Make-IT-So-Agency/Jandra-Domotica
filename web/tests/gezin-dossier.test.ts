import { describe, expect, it } from "vitest";

import type { Persoon } from "@/lib/gezin/afspraak";
import { MAX_KAARTEN_DOSSIER, dossierinvoer, isDossiersoort, leesDossier } from "@/lib/gezin/dossier";
import type { Kaart } from "@/lib/gezin/geheugen";

const JAN: Persoon = { id: "j", naam: "Jan", soort: "volwassene", kleur: "jan", volgorde: 1, gebruiker_id: null };
const VANDAAG = "2026-12-17";
const kaart = (over: Partial<Kaart> = {}): Kaart =>
  ({ id: "k1", bron_id: "b1", soort: "gebeurtenis", titel: "Zwemmen Finn", tekst: "", taak_id: null, draagt_soort: null, draagt_persoon_id: null, wanneer: "2026-12-22", tijdstip: null, herhaling: null, zekerheid: "gezegd", staat: "actief", geldig_van: "2026-12-01", geldig_tot: null, opgevolgd_door: null, vervalt_op: null, citaat: null, created_at: "2026-12-01T00:00:00Z", ...over }) as Kaart;
const invoer = (kaarten: Kaart[]) => dossierinvoer("Finn (kind)", kaarten, [JAN], (id) => (id === "t1" ? "Hobby's" : ""), VANDAAG);

describe("wat de AI te lezen krijgt voor een dossier", () => {
  it("zet eerst wat nu geldt en dan wat voorbij is, met wat de kaart zegt", () => {
    const { tekst, aantal } = invoer([
      kaart({ id: "a", titel: "Zwemmen  Finn", taak_id: "t1", draagt_soort: "persoon", draagt_persoon_id: "j", kenmerken: { mee: ["zwemzak"] } }),
      kaart({ id: "b", soort: "weetje", titel: "Schoenmaat 33", wanneer: null, zekerheid: "afgeleid", tekst: "gemeten in oktober" }),
      kaart({ id: "c", titel: "Schoolreis", wanneer: "2026-11-10" }),
    ]);
    expect(aantal).toBe(3);
    const [onderwerp, dag, nu, voorbij] = tekst.split("\n\n");
    expect(onderwerp).toBe("Het onderwerp: Finn (kind)");
    expect(dag).toBe("Vandaag is het 2026-12-17.");
    expect(nu.split("\n")[0]).toBe("Wat nu geldt:");
    expect(nu).toContain("- gebeurtenis | Zwemmen Finn | ");
    expect(nu).toContain("draagt: Jan | mee: zwemzak | taak: Hobby's");
    expect(nu).toContain("- weetje | Schoenmaat 33 | afgeleid | gemeten in oktober");
    expect(voorbij).toContain("Wat voorbij is:\n- gebeurtenis | Schoolreis");
  });

  it("laat verbeterde versies en voorstellen weg, en houdt het bij een plafond", () => {
    expect(invoer([kaart({ id: "a", opgevolgd_door: "b" }), kaart({ id: "c", staat: "voorgesteld" })]).aantal).toBe(0);
    const veel = Array.from({ length: MAX_KAARTEN_DOSSIER + 20 }, (_, i) => kaart({ id: `k${i}`, titel: `Iets ${i}` }));
    expect(invoer(veel).aantal).toBe(MAX_KAARTEN_DOSSIER);
  });

  it("geeft dezelfde tekst voor dezelfde kaarten, en een andere zodra er één wijzigt of wegvalt", () => {
    const kaarten = [kaart({ id: "a" }), kaart({ id: "b", titel: "Tandarts", wanneer: "2027-01-14" })];
    expect(invoer(kaarten).tekst).toBe(invoer([...kaarten].reverse()).tekst);
    expect(invoer([kaarten[0]]).tekst).not.toBe(invoer(kaarten).tekst);
    expect(invoer([kaarten[0], { ...kaarten[1], tijdstip: "17:00" }]).tekst).not.toBe(invoer(kaarten).tekst);
  });
});

describe("het antwoord van de AI als dossier", () => {
  it("maakt er alinea's van gewone tekst van", () => {
    expect(leesDossier("# Finn\n\n**Deze week** zwemt Finn.\nDe zwemzak moet mee.\n\n- elke dinsdag\n- `zwemles`\n\n\n1. Schoenmaat 33")).toEqual(["Finn", "Deze week zwemt Finn. De zwemzak moet mee.", "elke dinsdag zwemles", "Schoenmaat 33"]);
    expect(leesDossier("   \n\n  ")).toEqual([]);
    expect(leesDossier(Array.from({ length: 30 }, (_, i) => `Alinea ${i}`).join("\n\n"))).toHaveLength(12);
  });

  it("herkent enkel een ding of een taak", () => {
    expect(isDossiersoort("ding")).toBe(true);
    expect(isDossiersoort("taak")).toBe(true);
    expect(isDossiersoort("kaart")).toBe(false);
  });
});
