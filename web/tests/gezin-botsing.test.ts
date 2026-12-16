import { describe, expect, it } from "vitest";

import { vindBotsingen } from "@/lib/gezin/botsing";
import type { Kaart } from "@/lib/gezin/geheugen";

const kaart = (over: Partial<Kaart> = {}): Kaart =>
  ({
    id: "k1",
    bron_id: "b1",
    soort: "gebeurtenis",
    titel: "Tandarts Noé",
    tekst: "",
    taak_id: null,
    draagt_soort: null,
    draagt_persoon_id: null,
    wanneer: "2027-01-14",
    tijdstip: "17:00:00",
    herhaling: null,
    zekerheid: "gezegd",
    staat: "actief",
    geldig_van: "2026-12-01",
    geldig_tot: null,
    opgevolgd_door: null,
    vervalt_op: null,
    citaat: null,
    created_at: "2026-12-16T10:00:00Z",
    ...over,
  }) as Kaart;

const dragers: Record<string, string> = { jan: "Jan", sandra: "Sandra" };
const voorWie = (rij: Kaart) => dragers[rij.draagt_persoon_id ?? ""] ?? "";
const geen = new Map();
const vandaag = "2026-12-16";

describe("een botsing meteen horen", () => {
  it("meldt twee afspraken van dezelfde persoon binnen het uur", () => {
    const nieuw = kaart({ draagt_soort: "persoon", draagt_persoon_id: "jan" });
    const ander = kaart({ id: "k2", titel: "Oudercontact", tijdstip: "17:30:00", draagt_soort: "persoon", draagt_persoon_id: "jan" });
    expect(vindBotsingen([nieuw], [nieuw, ander], voorWie, "", geen, vandaag)).toEqual(["“Tandarts Noé” (do 14/01 om 17:00) botst met “Oudercontact” om 17:30: allebei voor Jan."]);
  });

  it("zwijgt als een ander het draagt, als het een uur verder ligt, of op een andere dag", () => {
    const nieuw = kaart({ draagt_soort: "persoon", draagt_persoon_id: "jan" });
    const anderen = [
      kaart({ id: "k2", tijdstip: "17:30:00", draagt_soort: "persoon", draagt_persoon_id: "sandra" }),
      kaart({ id: "k3", tijdstip: "18:00:00", draagt_soort: "persoon", draagt_persoon_id: "jan" }),
      kaart({ id: "k4", wanneer: "2027-01-15", draagt_soort: "persoon", draagt_persoon_id: "jan" }),
      kaart({ id: "k5", tijdstip: null, draagt_soort: "persoon", draagt_persoon_id: "jan" }),
      kaart({ id: "k6", opgevolgd_door: "k7", draagt_soort: "persoon", draagt_persoon_id: "jan" }),
    ];
    expect(vindBotsingen([nieuw], [nieuw, ...anderen], voorWie, "", geen, vandaag)).toEqual([]);
  });

  it("ziet ook een ritme dat op die dag valt", () => {
    const nieuw = kaart({ draagt_soort: "persoon", draagt_persoon_id: "jan" });
    const ritme = kaart({ id: "k2", soort: "ritme", titel: "Voetbal Finn", wanneer: "2026-12-03", herhaling: "wekelijks", tijdstip: "16:30:00", draagt_soort: "persoon", draagt_persoon_id: "jan" });
    expect(vindBotsingen([nieuw], [nieuw, ritme], voorWie, "", geen, vandaag)).toHaveLength(1);
    expect(vindBotsingen([nieuw], [nieuw, { ...ritme, geldig_tot: "2027-01-01" }], voorWie, "", geen, vandaag)).toEqual([]);
  });

  it("telt wie het zei als drager van wat nog niemand draagt", () => {
    const nieuw = kaart();
    const ander = kaart({ id: "k2", titel: "Oudercontact", tijdstip: "17:30:00", draagt_soort: "persoon", draagt_persoon_id: "jan" });
    expect(vindBotsingen([nieuw], [nieuw, ander], voorWie, "Jan", geen, vandaag)).toHaveLength(1);
    expect(vindBotsingen([nieuw], [nieuw, ander], voorWie, "", geen, vandaag)).toEqual([]);
  });

  it("meldt een bezet blok uit de eigen agenda, met het blok erbij", () => {
    const nieuw = kaart({ draagt_soort: "persoon", draagt_persoon_id: "jan" });
    const bezet = new Map([["Jan", [{ van: "2027-01-14T16:30:00+01:00", tot: "2027-01-14T18:00:00+01:00" }]]]);
    expect(vindBotsingen([nieuw], [nieuw], voorWie, "", bezet, vandaag)).toEqual(["“Tandarts Noé” (do 14/01 om 17:00): Jan is dan bezet volgens de eigen agenda (16:30–18:00)."]);
    expect(vindBotsingen([kaart({ draagt_soort: "persoon", draagt_persoon_id: "sandra" })], [], voorWie, "", bezet, vandaag)).toEqual([]);
  });

  it("zegt twee nieuwe kaarten die botsen één keer, en nooit meer dan het plafond", () => {
    const a = kaart({ id: "a", draagt_soort: "persoon", draagt_persoon_id: "jan" });
    const b = kaart({ id: "b", titel: "Kapper", tijdstip: "17:15:00", draagt_soort: "persoon", draagt_persoon_id: "jan" });
    expect(vindBotsingen([a, b], [a, b], voorWie, "", geen, vandaag)).toHaveLength(1);
    const veel = Array.from({ length: 6 }, (_, i) => kaart({ id: `z${i}`, titel: `Iets ${i}`, draagt_soort: "persoon", draagt_persoon_id: "jan" }));
    expect(vindBotsingen([a], [a, ...veel], voorWie, "", geen, vandaag)).toHaveLength(3);
  });

  it("kijkt niet naar wat voorbij is, geen uur heeft of geen gebeurtenis is", () => {
    const ander = kaart({ id: "k2", tijdstip: "17:30:00", draagt_soort: "persoon", draagt_persoon_id: "jan" });
    const basis = { draagt_soort: "persoon" as const, draagt_persoon_id: "jan" };
    expect(vindBotsingen([kaart({ ...basis, wanneer: "2026-12-01" })], [{ ...ander, wanneer: "2026-12-01" }], voorWie, "", geen, vandaag)).toEqual([]);
    expect(vindBotsingen([kaart({ ...basis, tijdstip: null })], [ander], voorWie, "", geen, vandaag)).toEqual([]);
    expect(vindBotsingen([kaart({ ...basis, soort: "te_doen" })], [ander], voorWie, "", geen, vandaag)).toEqual([]);
  });
});
