import { describe, expect, it } from "vitest";

import { antwoordregels, citaatregel, citaattekst, gemeldeSchrijver, leesAntwoordOp, spreektAanMetAntwoord } from "@/lib/gezin/citaat";
import { gesprekstekst } from "@/lib/gezin/gezinschat";
import { ALLES_METEEN, magMeteen, meldtekst } from "@/lib/gezin/meteen";

const ID = "51afd0a1-4a93-4120-8e6a-d72b7c7c8927";

describe("leesAntwoordOp", () => {
  it("neemt enkel een echt nummer aan", () => {
    expect(leesAntwoordOp(ID.toUpperCase())).toBe(ID);
    expect(leesAntwoordOp("")).toBeNull();
    expect(leesAntwoordOp(null)).toBeNull();
    expect(leesAntwoordOp(`${ID}' or 1=1`)).toBeNull();
    expect(leesAntwoordOp(12)).toBeNull();
  });
});

describe("citaattekst", () => {
  it("kort de tekst in en haalt regeleinden weg", () => {
    expect(citaattekst("Wie haalt Finn\nop?")).toBe("Wie haalt Finn op?");
    const lang = citaattekst("a".repeat(400));
    expect(lang.length).toBe(140);
    expect(lang.endsWith("…")).toBe(true);
  });

  it("toont de kaarten als er geen tekst is, en anders dat het een foto was", () => {
    expect(citaattekst("", ["Tandarts Finn", "Zwemles"])).toBe("Tandarts Finn · Zwemles");
    expect(citaattekst("  ")).toBe("Foto");
  });
});

describe("waar een antwoord heen gaat", () => {
  it("blijft in het gezinsgesprek bij een bericht uit het gezinsgesprek", () => {
    expect(antwoordregels({ soort: "gezin", prive: false })).toEqual({ naarEigen: false, moetPrive: false });
    expect(antwoordregels(null)).toEqual({ naarEigen: false, moetPrive: false });
  });

  it("blijft in het eigen gesprek bij een bericht uit het eigen gesprek", () => {
    expect(antwoordregels({ soort: "eigen", prive: false })).toEqual({ naarEigen: true, moetPrive: false });
  });

  it("is altijd privé bij een bericht dat enkel voor jou is", () => {
    expect(antwoordregels({ soort: "eigen", prive: true })).toEqual({ naarEigen: true, moetPrive: true });
  });
});

describe("antwoorden op de assistent", () => {
  it("spreekt haar aan in het gezinsgesprek", () => {
    expect(spreektAanMetAntwoord({ soort: "gezin", rol: "hub" })).toBe(true);
    expect(spreektAanMetAntwoord({ soort: "gezin", rol: "gebruiker" })).toBe(false);
    expect(spreektAanMetAntwoord(null)).toBe(false);
  });
});

describe("wie een melding krijgt van een antwoord", () => {
  it("is de schrijver van het bericht, als dat iemand anders is", () => {
    expect(gemeldeSchrijver({ soort: "gezin", rol: "gebruiker", persoon_id: "sandra" }, "jan")).toBe("sandra");
  });

  it("is niemand bij een antwoord op jezelf, op de assistent of in je eigen gesprek", () => {
    expect(gemeldeSchrijver({ soort: "gezin", rol: "gebruiker", persoon_id: "jan" }, "jan")).toBeNull();
    expect(gemeldeSchrijver({ soort: "gezin", rol: "hub", persoon_id: null }, "jan")).toBeNull();
    expect(gemeldeSchrijver({ soort: "eigen", rol: "gebruiker", persoon_id: "sandra" }, "jan")).toBeNull();
    expect(gemeldeSchrijver(null, "jan")).toBeNull();
  });
});

describe("wat de assistent leest", () => {
  const personen = [
    { id: "jan", naam: "Jan" },
    { id: "sandra", naam: "Sandra" },
  ] as Parameters<typeof gesprekstekst>[1];

  it("zet het bericht waarop geantwoord is tussen haakjes na de naam", () => {
    const citaten = new Map([["b1", citaatregel("Sandra", "Wie haalt Finn dinsdag op?")]]);
    const tekst = gesprekstekst(
      [
        { persoon_id: "jan", tekst: "Ik kan.", antwoord_op: "b1" },
        { persoon_id: "sandra", tekst: "Top!", antwoord_op: null },
      ],
      personen,
      citaten,
    );
    expect(tekst).toBe("Jan (antwoordt op Sandra: “Wie haalt Finn dinsdag op?”): Ik kan.\nSandra: Top!");
  });

  it("laat het citaat weg als het bericht niet meer bestaat", () => {
    expect(gesprekstekst([{ persoon_id: "jan", tekst: "Ik kan.", antwoord_op: "weg" }], personen)).toBe("Jan: Ik kan.");
  });
});

describe("de melding bij een antwoord", () => {
  const stand = { keuzes: ALLES_METEEN, uur: 14, open: false, alGemeld: false };

  it("komt ook als de gewone berichtmelding al vertrok", () => {
    expect(magMeteen("reactie", { ...stand, alGemeld: true })).toBe(true);
    expect(magMeteen("bericht", { ...stand, alGemeld: true })).toBe(false);
  });

  it("zwijgt 's nachts, als het gesprek open staat, en als je ze uitzette", () => {
    expect(magMeteen("reactie", { ...stand, uur: 23 })).toBe(false);
    expect(magMeteen("reactie", { ...stand, open: true })).toBe(false);
    expect(magMeteen("reactie", { ...stand, keuzes: { ...ALLES_METEEN, reactie: false } })).toBe(false);
  });

  it("toont jouw bericht en het antwoord", () => {
    expect(meldtekst.reactie("Sandra", "Top, dank je!", "Ik kan, ik ben om vier uur thuis.")).toEqual({ titel: "Sandra antwoordde op jouw bericht", tekst: "Jij: Ik kan, ik ben om vier uur thuis.\nTop, dank je!" });
  });
});
