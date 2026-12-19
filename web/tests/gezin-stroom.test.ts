import { describe, expect, it } from "vitest";

import type { Gespreksregel } from "@/lib/gezin/gesprek-opslag";
import type { Chatregel } from "@/lib/gezin/gezinschat-opslag";
import { bestemming, voegSamen } from "@/lib/gezin/stroom";

const LEEG = { kaarten: [], dubbels: [], vergeten: [], voorstel: null, botsingen: [] };
const gezin = (id: string, tijd: string, rol: "gebruiker" | "hub" = "gebruiker"): Chatregel =>
  ({ id, rol, persoon_id: rol === "hub" ? null : "p1", soort: "bericht", tekst: id, bewijs: LEEG, punten: [], toewijzing: null, bron_id: null, antwoord_op: null, staat: "klaar", pogingen: 0, created_at: tijd }) as Chatregel;
const eigen = (id: string, tijd: string, rol: "gebruiker" | "hub" = "gebruiker"): Gespreksregel =>
  ({ id, rol, tekst: "", bewijs: LEEG, created_at: tijd, antwoord_op: null, bron: { id: `b-${id}`, tekst: id, staat: "verwerkt", zichtbaar: "eigenaar", pogingen: 0, gestart_op: null, laatste_fout: null, created_at: tijd } }) as Gespreksregel;

describe("de stroom", () => {
  it("zet het gezinsgesprek en het eigen gesprek door elkaar, de oudste eerst", () => {
    const stroom = voegSamen([gezin("g1", "2026-12-18T08:00:00Z"), gezin("g2", "2026-12-18T10:00:00Z")], [eigen("e1", "2026-12-18T09:00:00Z")]);
    expect(stroom.map((rij) => `${rij.soort}:${rij.regel.id}`)).toEqual(["gezin:g1", "eigen:e1", "gezin:g2"]);
  });

  it("zet op hetzelfde ogenblik het bericht voor het antwoord van de hub", () => {
    const tijd = "2026-12-18T09:00:00Z";
    expect(voegSamen([], [eigen("antwoord", tijd, "hub"), eigen("bericht", tijd)]).map((rij) => rij.regel.id)).toEqual(["bericht", "antwoord"]);
  });

  it("vergelijkt tijden, niet hun schrijfwijze", () => {
    const stroom = voegSamen([gezin("later", "2026-12-18T09:00:00.5+00:00")], [eigen("eerder", "2026-12-18T09:00:00Z")]);
    expect(stroom.map((rij) => rij.regel.id)).toEqual(["eerder", "later"]);
  });
});

describe("waar een bericht heen gaat", () => {
  it("gaat met het slotje altijd naar het eigen gesprek, met of zonder foto", () => {
    expect(bestemming(true, 0)).toBe("prive");
    expect(bestemming(true, 2)).toBe("prive");
  });

  it("gaat zonder slotje naar het gezin, en met een foto naar de hub", () => {
    expect(bestemming(false, 0)).toBe("gezin");
    expect(bestemming(false, 1)).toBe("hub_gedeeld");
  });
});
