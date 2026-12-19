import { describe, expect, it } from "vitest";

import type { Persoon } from "@/lib/gezin/afspraak";
import { verschilKort } from "@/lib/gezin/aanpassen";
import { leesUitkomst, type Context } from "@/lib/gezin/begrijpen";
import { dagblok, dagKort, kortOnder, leesKaartformulier, leesLinkveld, leesLinks, linkregels, linksVan, metVooraf, onderNaastBlok, vindLinks, zonderLinks } from "@/lib/gezin/geheugen";

const BOL = "https://www.bol.com/be/nl/p/auto-organizer-met-uitklapbare-tafel-pu-leer-rugleuning/9300000123456789/";
const KORT = "https://www.bol.com/be/nl/p/auto-organizer-met-uitklapbare-tafel-pu-leer-ru";

describe("webadressen in tekst", () => {
  it("vindt elk adres één keer, zonder het leesteken erachter", () => {
    expect(vindLinks(`Kijk hier: ${BOL}. En ook (https://voorbeeld.be/a), en nog eens ${BOL}`)).toEqual([BOL, "https://voorbeeld.be/a"]);
  });

  it("neemt enkel https, zonder naam of wachtwoord", () => {
    expect(vindLinks("http://onveilig.be/x en https://jan:geheim@voorbeeld.be en https://localhost/x")).toEqual([]);
  });

  it("haalt het adres en het woordje ervoor uit de uitleg", () => {
    expect(zonderLinks(`Liefst dit weekend nog. Zwart PU-leer, 64x45 cm. Link: ${KORT}`)).toBe("Liefst dit weekend nog. Zwart PU-leer, 64x45 cm.");
    expect(zonderLinks(`Zie ${BOL} voor de maten.`)).toBe("Zie voor de maten.".replace("Zie voor", "Zie voor"));
    expect(zonderLinks("Geen adres hier.")).toBe("Geen adres hier.");
  });
});

describe("het veld Links", () => {
  it("leest één link per regel, met of zonder naam", () => {
    expect(leesLinkveld(`${BOL} Organizer bij bol\n\nhttps://voorbeeld.be/a\n${BOL}`)).toEqual([
      { url: BOL, tekst: "Organizer bij bol" },
      { url: "https://voorbeeld.be/a", tekst: "voorbeeld.be" },
    ]);
    expect(leesLinkveld("")).toEqual([]);
  });

  it("weigert wat geen link is, met een zin", () => {
    expect(leesLinkveld("bol.com/organizer")).toMatch(/geen link/);
    expect(leesLinkveld("http://voorbeeld.be")).toMatch(/https/);
    expect(leesLinkveld(Array.from({ length: 9 }, (_, i) => `https://voorbeeld.be/${i}`).join("\n"))).toMatch(/Hoogstens 8/);
  });

  it("schrijft de links terug zoals ze ingegeven zijn", () => {
    const links = leesLinkveld(`${BOL} Organizer bij bol\nhttps://www.voorbeeld.be/a`);
    expect(linkregels(links as never)).toBe(`${BOL} Organizer bij bol\nhttps://www.voorbeeld.be/a`);
  });

  it("komt in de kenmerken van de kaart, en leeg maken haalt ze weg", () => {
    const velden: Record<string, string> = { soort: "te_doen", titel: "Organizer bestellen", links: BOL };
    const gelezen = leesKaartformulier((naam) => velden[naam] ?? "", [], []);
    if (typeof gelezen === "string") throw new Error(gelezen);
    expect(leesLinks(gelezen.gegevens.kenmerken)).toEqual([{ url: BOL, tekst: "bol.com" }]);
    const leeg = leesKaartformulier((naam) => ({ ...velden, links: "" })[naam] ?? "", [], []);
    if (typeof leeg === "string") throw new Error(leeg);
    expect(leesLinks(metVooraf(leeg.gegevens.kenmerken ?? {}, gelezen.gegevens.kenmerken))).toEqual([]);
  });

  it("zegt het als een regel geen link is", () => {
    expect(leesKaartformulier((naam) => ({ soort: "weetje", titel: "x", links: "geen link" })[naam] ?? "", [], [])).toMatch(/geen link/);
  });
});

describe("alle links van een kaart", () => {
  it("toont die van het veld en die uit de uitleg, elk één keer", () => {
    expect(linksVan({ tekst: `Zie ${BOL} en https://voorbeeld.be/a`, kenmerken: { links: [{ url: BOL, tekst: "Organizer" }] } })).toEqual([
      { url: BOL, tekst: "Organizer" },
      { url: "https://voorbeeld.be/a", tekst: "voorbeeld.be" },
    ]);
  });

  it("telt een afgekapt adres niet nog eens als het voluit in het veld staat", () => {
    expect(linksVan({ tekst: `Link: ${KORT}`, kenmerken: { links: [{ url: BOL, tekst: "bol.com" }] } })).toHaveLength(1);
  });
});

describe("wat de AI teruggeeft", () => {
  const JAN: Persoon = { id: "p-jan", naam: "Jan", soort: "volwassene", kleur: "jan", volgorde: 1, gebruiker_id: "g1" };
  const GEEN = { soort: "geen", dag: 0, maand: 0, jaar: 0, weekdag: "", week: "eerstvolgende", dagen: 0 };
  const context = (anders: Partial<Context> = {}): Context => ({ vandaag: "2026-12-19", kijker: JAN, personen: [JAN], taken: [], dragers: [], dingen: [], kaarten: [], heeftTekst: true, fotos: 0, ...anders });
  const item = (anders: Record<string, unknown> = {}) => ({ soort: "te_doen", titel: "Auto-organizer bestellen", tekst: "", citaat: "", wanneer: GEEN, tijdstip: "", herhaling: "", vervalt: GEEN, taak: "", draagt: "", hubwerk: "", hubvoor: "", rijdt: "", mee: [], dingen: [], zekerheid: "gezegd", onleesbaar: false, verhouding: "nieuw", bestaand: "", ...anders });
  const lees = (items: unknown[], ctx: Context) => {
    const uit = leesUitkomst({ enkel_voor_mij: false, items, afspraak: [], vergeten: [], opgevolgd: [], vraag: false }, ctx);
    if (typeof uit === "string") throw new Error(uit);
    return uit.items;
  };

  it("zet een adres uit de uitleg in het veld Links, voluit zoals het in het bericht stond", () => {
    const [kaart] = lees([item({ tekst: `Liefst dit weekend nog. Zwart PU-leer. Link: ${KORT}` })], context({ brontekst: `Bestel dit even ${BOL} liefst dit weekend` }));
    expect(leesLinks(kaart.gegevens.kenmerken)).toEqual([{ url: BOL, tekst: "bol.com" }]);
    expect(kaart.gegevens.tekst).toBe("Liefst dit weekend nog. Zwart PU-leer.");
  });

  it("verliest geen adres dat de AI niet overnam", () => {
    const [eerste, tweede] = lees([item(), item({ titel: "Iets anders" })], context({ brontekst: `Bestel dit ${BOL} en kijk ook op https://voorbeeld.be/a` }));
    expect(leesLinks(eerste.gegevens.kenmerken).map((link) => link.url)).toEqual([BOL, "https://voorbeeld.be/a"]);
    expect(leesLinks(tweede.gegevens.kenmerken)).toEqual([]);
  });

  it("hangt de vele adressen uit een mail niet zomaar aan een kaart", () => {
    const [kaart] = lees([item()], context({ mail: { van: "winkel@voorbeeld.be", door: null }, brontekst: `Uitschrijven: https://voorbeeld.be/uit ${BOL}` }));
    expect(leesLinks(kaart.gegevens.kenmerken)).toEqual([]);
  });
});

describe("de korte regel onder een titel", () => {
  const kaart = (anders: Record<string, unknown> = {}) => ({ soort: "te_doen", titel: "x", tekst: "", wanneer: "2026-12-20", tijdstip: null, herhaling: null, vervalt_op: null, zekerheid: "afgeleid", staat: "actief", draagt_soort: "persoon", draagt_persoon_id: "p", kenmerken: {}, ...anders }) as never;

  it("schrijft een dag kort", () => {
    expect(dagKort("2026-12-19", "2026-12-19")).toBe("vandaag");
    expect(dagKort("2026-12-20", "2026-12-19")).toBe("morgen");
    expect(dagKort("2026-12-27", "2026-12-19")).toBe("zo 27 dec");
    expect(dagKort("2027-01-07", "2026-12-19")).toBe("do 7 jan 2027");
  });

  it("zegt enkel wat nodig is om de kaart te plaatsen", () => {
    expect(kortOnder(kaart(), [], "2026-12-19")).toBe("morgen");
    expect(kortOnder(kaart({ wanneer: "2026-12-27", tijdstip: "14:00:00" }), [], "2026-12-19")).toBe("zo 27 dec 14:00");
    expect(kortOnder(kaart({ soort: "weetje", wanneer: null }), [], "2026-12-19")).toBe("weetje");
    expect(kortOnder(kaart({ soort: "ritme", herhaling: "wekelijks", wanneer: "2026-12-22" }), [], "2026-12-19")).toBe("ritme · elke week · vanaf di 22 dec");
  });

  it("meldt enkel twijfel die ertoe doet", () => {
    expect(kortOnder(kaart({ zekerheid: "gegokt", staat: "te_bekijken" }), [], "2026-12-19")).toBe("morgen · onzeker · te bekijken");
    expect(kortOnder(kaart({ kenmerken: { mee: ["zwemzak"] } }), [], "2026-12-19")).toBe("morgen · mee: zwemzak");
  });
});

describe("het blokje vóór een kaart", () => {
  const kaart = (anders: Record<string, unknown> = {}) => ({ soort: "te_doen", titel: "x", tekst: "", wanneer: "2026-12-20", tijdstip: null, herhaling: null, vervalt_op: null, zekerheid: "gezegd", staat: "actief", draagt_soort: null, draagt_persoon_id: null, kenmerken: {}, ...anders }) as never;

  it("toont de dag, en de maand enkel als het een andere is", () => {
    expect(dagblok(kaart(), "2026-12-19")).toEqual({ soort: "dag", vandaag: false, weekdag: "zo", nummer: 20, maand: null });
    expect(dagblok(kaart({ wanneer: "2026-12-19" }), "2026-12-19")).toMatchObject({ soort: "dag", vandaag: true, weekdag: "za" });
    expect(dagblok(kaart({ wanneer: "2027-01-07" }), "2026-12-19")).toMatchObject({ weekdag: "do", nummer: 7, maand: "jan" });
  });

  it("zegt wat voor kaart het is als er geen dag is", () => {
    expect(dagblok(kaart({ wanneer: null }), "2026-12-19")).toEqual({ soort: "doen" });
    expect(dagblok(kaart({ soort: "weetje", wanneer: null }), "2026-12-19")).toEqual({ soort: "weetje" });
    expect(dagblok(kaart({ soort: "voorkeur", wanneer: null }), "2026-12-19")).toEqual({ soort: "voorkeur" });
    expect(dagblok(kaart({ herhaling: "wekelijks" }), "2026-12-19")).toEqual({ soort: "ritme" });
  });

  it("zet onder de titel enkel wat het blokje niet zegt", () => {
    expect(onderNaastBlok(kaart(), [], "2026-12-19")).toBe("");
    expect(onderNaastBlok(kaart({ tijdstip: "13:30:00", kenmerken: { mee: ["zwemzak"] } }), [], "2026-12-19")).toBe("13:30 · mee: zwemzak");
    expect(onderNaastBlok(kaart({ herhaling: "wekelijks", wanneer: "2026-12-22" }), [], "2026-12-19")).toBe("elke week, vanaf di 22 dec");
  });

  it("zegt kort wat er veranderde", () => {
    const sandra = { id: "p-s", naam: "Sandra", soort: "volwassene", kleur: "sandra", volgorde: 2, gebruiker_id: "g2" } as Persoon;
    const oud = kaart({ wanneer: "2026-12-19" });
    expect(verschilKort(oud, kaart({ draagt_soort: "persoon", draagt_persoon_id: "p-s" }), [sandra], "2026-12-18")).toEqual(["dag: was morgen", "nu op Sandra"]);
    expect(verschilKort(kaart({ tijdstip: "14:00:00" }), kaart({ tijdstip: "16:00:00", tekst: "anders" }), [], "2026-12-18")).toEqual(["uur: was 14:00", "uitleg"]);
    expect(verschilKort(oud, oud, [], "2026-12-18")).toEqual([]);
  });
});
