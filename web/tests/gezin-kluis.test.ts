import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ontsleutel, versleutel } from "@/lib/bouw/geheim";
import { bronVanSleutel, leesMeldsleutels, leesSleutelinvoer, staart } from "@/lib/gezin/kluisregels";

const SLEUTEL = "sk-ant-api03-voorbeeld-voorbeeld-voorbeeld-1234";

describe("de kluis van Gezin", () => {
  it("aanvaardt een geplakte sleutel, ook met witruimte errond", () => {
    expect(leesSleutelinvoer(`  ${SLEUTEL}\n`)).toEqual({ sleutel: SLEUTEL });
  });

  it("weigert wat geen sleutel kan zijn, zonder de invoer te herhalen", () => {
    for (const invoer of ["", "   ", "te-kort", `sk-ant ${SLEUTEL}`, `sk-ant\n${SLEUTEL}`, `sk-ant-é-${SLEUTEL}`, "x".repeat(301)]) {
      const gelezen = leesSleutelinvoer(invoer);
      expect("fout" in gelezen).toBe(true);
      if ("fout" in gelezen && invoer.trim().length > 8) expect(gelezen.fout).not.toContain(invoer.trim().slice(0, 8));
    }
  });

  it("toont van een sleutel enkel de laatste vier tekens", () => {
    expect(staart(SLEUTEL)).toBe("…1234");
  });

  it("laat de app voorgaan op de omgeving, en valt terug als de kluis onleesbaar is", () => {
    expect(bronVanSleutel(true, true, true)).toBe("app");
    expect(bronVanSleutel(true, true, false)).toBe("app");
    expect(bronVanSleutel(false, false, true)).toBe("omgeving");
    expect(bronVanSleutel(true, false, true)).toBe("omgeving");
    expect(bronVanSleutel(true, false, false)).toBe("onleesbaar");
    expect(bronVanSleutel(false, false, false)).toBe("geen");
  });

  it("leest het sleutelpaar voor de meldingen enkel als het volledig is", () => {
    const publiek = "B".repeat(87);
    const geheim = "a".repeat(43);
    expect(leesMeldsleutels(JSON.stringify({ publiek, geheim }))).toEqual({ publiek, geheim });
    expect(leesMeldsleutels(JSON.stringify({ publiek }))).toBeNull();
    expect(leesMeldsleutels(JSON.stringify({ publiek, geheim: "met spatie erin en nog wat tekens" }))).toBeNull();
    expect(leesMeldsleutels("geen json")).toBeNull();
    expect(leesMeldsleutels(null)).toBeNull();
  });

  it("bewaart een sleutel zo dat hij enkel met dezelfde AUTH_SECRET en dezelfde naam te lezen is", () => {
    const oud = process.env.AUTH_SECRET;
    process.env.AUTH_SECRET = "een-geheim-voor-de-test";
    try {
      const bewaard = versleutel(SLEUTEL, "gezin-kluis:ai:claude");
      expect(bewaard.startsWith("v1:")).toBe(true);
      expect(bewaard).not.toContain(SLEUTEL);
      expect(ontsleutel(bewaard, "gezin-kluis:ai:claude")).toBe(SLEUTEL);
      expect(ontsleutel(bewaard, "gezin-kluis:vapid")).toBeNull();
      process.env.AUTH_SECRET = "een-ander-geheim";
      expect(ontsleutel(bewaard, "gezin-kluis:ai:claude")).toBeNull();
    } finally {
      process.env.AUTH_SECRET = oud;
    }
  });
});
