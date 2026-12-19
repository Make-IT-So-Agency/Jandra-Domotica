import { describe, expect, it } from "vitest";

import { ALLES_METEEN, gesprekOpen, isStil, leesMeldantwoord, magMeteen, meldmerk, meldtekst, type Meteenstand } from "@/lib/gezin/meteen";

const stand = (anders: Partial<Meteenstand> = {}): Meteenstand => ({ keuzes: ALLES_METEEN, uur: 14, open: false, alGemeld: false, ...anders });
const ID = "3f2b1c9e-1111-4222-8333-444455556666";

describe("stille uren", () => {
  it("is stil van 22 tot 7 uur", () => {
    expect([22, 23, 0, 3, 6].every(isStil)).toBe(true);
    expect([7, 8, 12, 21].some(isStil)).toBe(false);
  });
});

describe("magMeteen", () => {
  it("laat een apenstaartje altijd door, ook 's nachts en met alles uit", () => {
    expect(magMeteen("genoemd", stand({ uur: 2, keuzes: { vraag: false, toewijzing: false, antwoord: false, assistent: false, reactie: false, bericht: false } }))).toBe(true);
  });

  it("zwijgt 's nachts over al de rest", () => {
    for (const soort of ["vraag", "toewijzing", "antwoord", "assistent", "eigen", "bericht"] as const) expect(magMeteen(soort, stand({ uur: 23 }))).toBe(false);
  });

  it("volgt per soort wat iemand koos", () => {
    expect(magMeteen("vraag", stand())).toBe(true);
    expect(magMeteen("vraag", stand({ keuzes: { ...ALLES_METEEN, vraag: false } }))).toBe(false);
    expect(magMeteen("toewijzing", stand({ keuzes: { ...ALLES_METEEN, toewijzing: false } }))).toBe(false);
    expect(magMeteen("antwoord", stand({ keuzes: { ...ALLES_METEEN, antwoord: false } }))).toBe(false);
    expect(magMeteen("assistent", stand({ keuzes: { ...ALLES_METEEN, assistent: false } }))).toBe(false);
  });

  it("meldt een vraag of een toewijzing ook als het gesprek open staat", () => {
    expect(magMeteen("vraag", stand({ open: true }))).toBe(true);
    expect(magMeteen("toewijzing", stand({ open: true }))).toBe(true);
  });

  it("meldt een antwoord op je eigen bericht enkel als je het gesprek sloot", () => {
    expect(magMeteen("eigen", stand())).toBe(true);
    expect(magMeteen("eigen", stand({ open: true }))).toBe(false);
    expect(magMeteen("eigen", stand({ keuzes: { ...ALLES_METEEN, assistent: false } }))).toBe(false);
  });

  it("meldt een gewoon bericht één keer, en dan niet meer tot je kwam kijken", () => {
    expect(magMeteen("bericht", stand())).toBe(true);
    expect(magMeteen("bericht", stand({ alGemeld: true }))).toBe(false);
    expect(magMeteen("bericht", stand({ open: true }))).toBe(false);
    expect(magMeteen("bericht", stand({ keuzes: { ...ALLES_METEEN, bericht: false } }))).toBe(false);
  });
});

describe("gesprekOpen", () => {
  const nu = new Date("2027-01-05T10:00:00Z");
  it("telt als open kort na de laatste verversing", () => {
    expect(gesprekOpen("2027-01-05T09:59:50Z", nu)).toBe(true);
    expect(gesprekOpen("2027-01-05T09:58:00Z", nu)).toBe(false);
  });
  it("is dicht voor wie nooit keek, of bij onzin", () => {
    expect(gesprekOpen(null, nu)).toBe(false);
    expect(gesprekOpen("geen datum", nu)).toBe(false);
  });
});

describe("leesMeldantwoord", () => {
  it("leest ja en nee op een vraag, en nemen of weigeren van een toewijzing", () => {
    expect(leesMeldantwoord({ soort: "vraag", id: ID, keuze: "ja" })).toEqual({ soort: "vraag", id: ID, keuze: "ja" });
    expect(leesMeldantwoord({ soort: "toewijzing", id: ID, keuze: "weiger" })).toEqual({ soort: "toewijzing", id: ID, keuze: "weiger" });
  });
  it("weigert al de rest", () => {
    expect(leesMeldantwoord(null)).toBeNull();
    expect(leesMeldantwoord({ soort: "vraag", id: ID, keuze: "aanvaard" })).toBeNull();
    expect(leesMeldantwoord({ soort: "toewijzing", id: ID, keuze: "ja" })).toBeNull();
    expect(leesMeldantwoord({ soort: "vraag", id: "1 or 1=1", keuze: "ja" })).toBeNull();
    expect(leesMeldantwoord({ soort: "iets", id: ID, keuze: "ja" })).toBeNull();
  });
});

describe("de melding zelf", () => {
  it("geeft elk onderwerp een eigen merk", () => {
    expect(meldmerk("vraag", ID)).toBe(`vraag-${ID}`);
    expect(meldmerk("bericht")).toBe("bericht");
    expect(meldmerk("vraag", "<script>")).toBe("vraag");
  });
  it("kort lange tekst in", () => {
    const { tekst } = meldtekst.bericht("Sandra", "a".repeat(300));
    expect(tekst.length).toBe(140);
    expect(tekst.endsWith("…")).toBe(true);
  });
  it("zegt bij samen dat het op jullie samen staat", () => {
    expect(meldtekst.toewijzing("Jan", "Vuilnis buiten", true).titel).toBe("Jan zette iets op jullie samen");
    expect(meldtekst.toewijzing("Jan", "Vuilnis buiten", false).titel).toBe("Jan zette iets op jou");
  });
});
