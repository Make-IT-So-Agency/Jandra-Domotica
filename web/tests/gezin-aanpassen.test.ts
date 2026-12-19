import { describe, expect, it } from "vitest";

import type { Persoon } from "@/lib/gezin/afspraak";
import { heeftDrager, leesToewijzing, magWeigeren, redenVoor, treftAnder, veldenVan, veldenVoor, verschil } from "@/lib/gezin/aanpassen";
import type { Kaart } from "@/lib/gezin/geheugen";

const PERSONEN = [{ id: "j", naam: "Jan", soort: "volwassene" }, { id: "s", naam: "Sandra", soort: "volwassene" }] as Persoon[];
const kaart = (over: Partial<Kaart> = {}): Kaart =>
  ({ id: "k", soort: "te_doen", titel: "Zwemzak klaarzetten", tekst: "", wanneer: "2026-12-22", tijdstip: null, herhaling: null, vervalt_op: null, taak_id: null, draagt_soort: "persoon", draagt_persoon_id: "j", kenmerken: {}, ...over }) as Kaart;

describe("een kaart aanpassen", () => {
  it("toont enkel de velden die bij de soort kaart horen", () => {
    expect(veldenVoor("weetje")).toEqual(["titel", "tekst", "links"]);
    expect(veldenVoor("te_doen")).not.toContain("rijdt");
    expect(veldenVoor("gebeurtenis")).toContain("rijdt");
    expect(heeftDrager("voorkeur")).toBe(false);
    expect(heeftDrager("te_doen")).toBe(true);
  });

  it("neemt elk veld van de kaart over, zodat één veld wijzigen de rest laat staan", () => {
    const velden = veldenVan(kaart({ tijdstip: "08:30:00", kenmerken: { rijdt: "s", mee: ["zwemzak"] } }), ["Finn"], PERSONEN);
    expect(velden).toMatchObject({ soort: "te_doen", titel: "Zwemzak klaarzetten", wanneer: "2026-12-22", tijdstip: "08:30", draagt: "j", rijdt: "s", mee: "zwemzak", dingen: "Finn" });
    expect(veldenVan(kaart({ draagt_soort: "samen", draagt_persoon_id: null }), [], PERSONEN).draagt).toBe("samen");
    expect(veldenVan(kaart({ draagt_soort: null, draagt_persoon_id: null }), [], PERSONEN).draagt).toBe("");
  });

  it("schrijft zelf de zin die zegt wat er wijzigde", () => {
    expect(redenVoor("draagt", "Jan", { draagt: "s" }, PERSONEN)).toBe("Jan zette dit op Sandra.");
    expect(redenVoor("draagt", "Jan", { draagt: "samen" }, PERSONEN)).toBe("Jan zette dit op jullie samen.");
    expect(redenVoor("draagt", "Jan", { draagt: "" }, PERSONEN)).toBe("Jan haalde weg wie dit draagt.");
    expect(redenVoor("wanneer", "Sandra", { wanneer: "2026-12-23", tijdstip: "10:00" }, PERSONEN)).toBe("Sandra zette dit op woensdag 23 december 2026 om 10:00.");
    expect(redenVoor("titel", "Jan", {}, PERSONEN)).toBe("Jan paste de titel aan.");
  });

  it("zegt in gewone woorden wat er tussen twee versies verschilt", () => {
    expect(verschil(kaart(), kaart({ wanneer: "2026-12-23", draagt_persoon_id: "s" }), PERSONEN)).toEqual(["de dag werd woensdag 23 december 2026", "Sandra draagt het"]);
    expect(verschil(kaart(), kaart(), PERSONEN)).toEqual([]);
  });
});

describe("iemand aanduiden", () => {
  it("geeft enkel een bericht als het iemand anders treft", () => {
    expect(treftAnder("s", "j")).toBe(true);
    expect(treftAnder("samen", "j")).toBe(true);
    expect(treftAnder("j", "j")).toBe(false);
    expect(treftAnder("", "j")).toBe(false);
  });

  it("laat enkel wie het kreeg zeggen dat het niet gaat, en enkel zolang het open staat", () => {
    const open = leesToewijzing({ toewijzing: { kaart_id: "k", titel: "Zwemzak", door: "j", aan: "s", staat: "open" } })!;
    expect(magWeigeren(open, "s")).toBe(true);
    expect(magWeigeren(open, "j")).toBe(false);
    expect(magWeigeren({ ...open, aan: "samen" }, "s")).toBe(true);
    expect(magWeigeren({ ...open, aan: "samen" }, "j")).toBe(false);
    expect(magWeigeren({ ...open, staat: "geweigerd" }, "s")).toBe(false);
  });

  it("leest enkel een volledige toewijzing", () => {
    expect(leesToewijzing({})).toBeNull();
    expect(leesToewijzing({ toewijzing: { kaart_id: "k" } })).toBeNull();
  });
});
