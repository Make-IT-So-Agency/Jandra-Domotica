import { describe, expect, it } from "vitest";

import { leesWeergave, themaVan } from "@/lib/weergave";

describe("de weergave", () => {
  it("neemt enkel licht of donker aan; al de rest volgt het toestel", () => {
    expect(leesWeergave("licht")).toBe("licht");
    expect(leesWeergave("donker")).toBe("donker");
    expect(leesWeergave("toestel")).toBe("toestel");
    expect(leesWeergave(undefined)).toBe("toestel");
    expect(leesWeergave("dark\" onload=\"x")).toBe("toestel");
  });

  it("zet enkel bij een eigen keuze iets op de pagina", () => {
    expect(themaVan("licht")).toBe("light");
    expect(themaVan("donker")).toBe("dark");
    expect(themaVan("toestel")).toBeUndefined();
  });
});
