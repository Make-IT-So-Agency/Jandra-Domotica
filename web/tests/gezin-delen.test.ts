import { describe, expect, it } from "vitest";

import { MAX_PER_DAG, gedeeldeTekst, isSleutel, maakSleutel, sleutelUit, telMee } from "@/lib/gezin/delen";

describe("een sleutel", () => {
  const sleutel = maakSleutel(new Uint8Array(32).fill(7));

  it("heeft een vaste vorm", () => {
    expect(sleutel).toMatch(/^jg_[A-Za-z0-9_-]{43}$/);
    expect(isSleutel(sleutel)).toBe(true);
    expect(isSleutel("jg_kort")).toBe(false);
    expect(() => maakSleutel(new Uint8Array(8))).toThrow();
  });

  it("komt uit de hoofding, en enkel als ze klopt", () => {
    expect(sleutelUit(`Bearer ${sleutel}`)).toBe(sleutel);
    expect(sleutelUit(`bearer  ${sleutel} `)).toBe(sleutel);
    expect(sleutelUit(sleutel)).toBeNull();
    expect(sleutelUit("Bearer iets-anders")).toBeNull();
    expect(sleutelUit(null)).toBeNull();
  });
});

describe("wat een app deelt", () => {
  it("wordt één bericht, zonder dubbels", () => {
    expect(gedeeldeTekst({ titel: "Schoolfeest", tekst: "Zaterdag om 14 uur", url: "https://school.test/feest" })).toBe("Schoolfeest\nZaterdag om 14 uur\nhttps://school.test/feest");
    expect(gedeeldeTekst({ tekst: "Kijk: https://school.test/feest", url: "https://school.test/feest" })).toBe("Kijk: https://school.test/feest");
    expect(gedeeldeTekst({ titel: 5, tekst: null })).toBe("");
  });

  it("wordt ingekort tot wat een bericht mag zijn", () => {
    expect(gedeeldeTekst({ tekst: "x".repeat(9000) }).length).toBe(4000);
  });
});

describe("de teller per dag", () => {
  it("begint elke dag opnieuw en stopt aan de grens", () => {
    expect(telMee({ teldag: null, telling: 0 }, "2026-12-15")).toEqual({ mag: true, teldag: "2026-12-15", telling: 1 });
    expect(telMee({ teldag: "2026-12-14", telling: MAX_PER_DAG }, "2026-12-15")).toMatchObject({ mag: true, telling: 1 });
    expect(telMee({ teldag: "2026-12-15", telling: MAX_PER_DAG }, "2026-12-15")).toMatchObject({ mag: false });
  });
});
