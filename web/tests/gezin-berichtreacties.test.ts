import { describe, expect, it } from "vitest";

import { EMOJI, groepeer, groepstekst, leesEmoji, nieuweReactie } from "@/lib/gezin/berichtreacties";
import { meldtekst } from "@/lib/gezin/meteen";

const naam = (id: string) => ({ jan: "Jan", sandra: "Sandra" })[id] ?? "Iemand";

describe("leesEmoji", () => {
  it("neemt enkel een emoji uit de vaste rij aan", () => {
    for (const emoji of EMOJI) expect(leesEmoji(emoji)).toBe(emoji);
    expect(leesEmoji("🔥")).toBeNull();
    expect(leesEmoji("<b>👍</b>")).toBeNull();
    expect(leesEmoji("")).toBeNull();
    expect(leesEmoji(null)).toBeNull();
  });
});

describe("nieuweReactie", () => {
  it("zet een reactie, vervangt ze door een andere, en haalt ze weg bij dezelfde", () => {
    expect(nieuweReactie(null, "👍")).toBe("👍");
    expect(nieuweReactie("👍", "❤️")).toBe("❤️");
    expect(nieuweReactie("👍", "👍")).toBeNull();
  });
});

describe("groepeer", () => {
  const reacties = [
    { bericht_id: "b", persoon_id: "sandra", emoji: "❤️" },
    { bericht_id: "b", persoon_id: "jan", emoji: "❤️" },
  ];

  it("telt per emoji en zet wie kijkt vooraan als jij", () => {
    expect(groepeer(reacties, "jan", naam)).toEqual([{ emoji: "❤️", aantal: 2, vanMij: true, wie: ["jij", "Sandra"] }]);
  });

  it("houdt de vaste volgorde aan en laat weg wat niet uit de rij komt", () => {
    const groepen = groepeer([{ bericht_id: "b", persoon_id: "sandra", emoji: "😂" }, { bericht_id: "b", persoon_id: "jan", emoji: "👍" }, { bericht_id: "b", persoon_id: "x", emoji: "🔥" }], "jan", naam);
    expect(groepen.map((groep) => groep.emoji)).toEqual(["👍", "😂"]);
    expect(groepen[1]).toMatchObject({ vanMij: false, wie: ["Sandra"] });
  });

  it("zegt in woorden wie reageerde", () => {
    expect(groepstekst(groepeer(reacties, "jan", naam)[0])).toBe("Hartje: jij en Sandra");
    expect(groepstekst({ emoji: "👍", aantal: 1, vanMij: false, wie: ["Sandra"] })).toBe("Duim omhoog: Sandra");
  });
});

describe("de melding bij een emoji", () => {
  it("toont de emoji en jouw bericht", () => {
    expect(meldtekst.emoji("Sandra", "👍", "Ik zet ze zondag al klaar.")).toEqual({ titel: "Sandra reageerde met 👍", tekst: "Jij: Ik zet ze zondag al klaar." });
  });
});
