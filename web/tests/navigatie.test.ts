import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { deelVan, huisUitPad, huispad } from "@/lib/bouw/paden";
import {
  HUISPAGINAS,
  VASTGOEDPAGINAS,
  actieveModule,
  actievePagina,
  allePaden,
  huisVan,
  huismenu,
  menuVoor,
  paginasVan,
  wisselPad,
  type Menuhuis,
} from "@/lib/navigatie";
import type { Gebruiker } from "@/lib/rollen";

const HOOFD: Gebruiker = { id: "h", email: "jan@voorbeeld.be", naam: null, rol: "hoofdbeheerder", vennootschap_id: null, vasteBeheerder: false };
const BEHEERDER: Gebruiker = { ...HOOFD, id: "b", rol: "vennootschapsbeheerder", vennootschap_id: "v1" };
const KIJKER: Gebruiker = { ...HOOFD, id: "k", rol: "kijker", vennootschap_id: "v1" };

const HUIZEN: Menuhuis[] = [
  { id: 1, naam: "Nieuwbouw", soort: "nieuwbouw" },
  { id: 12, naam: "Testhuis", soort: "verbouwing" },
];

/** Het menu als tekst: modules met hun pagina's, om in één oogopslag te vergelijken. */
const alsTekst = (gebruiker: Gebruiker, huizen = HUIZEN) =>
  menuVoor(gebruiker, huizen).map((module) => `${module.naam}: ${paginasVan(module).map((p) => p.naam).join(", ")}`);

describe("de adressen van Vastgoed", () => {
  it("zet een huis onder zijn nummer", () => {
    expect(huispad(1)).toBe("/vastgoed/1");
    expect(huispad(12, "/geld/facturen")).toBe("/vastgoed/12/geld/facturen");
    expect(huispad(1, "#project")).toBe("/vastgoed/1#project");
  });

  it("leest het huis uit een pad, op de grens van een padstuk", () => {
    expect(huisUitPad("/vastgoed/1")).toBe(1);
    expect(huisUitPad("/vastgoed/12/geld")).toBe(12);
    expect(huisUitPad("/vastgoed/1?soort=goed")).toBe(1);
    expect(huisUitPad("/vastgoed/telegram")).toBeNull();
    expect(huisUitPad("/vastgoed")).toBeNull();
    expect(huisUitPad("/bouw/geld")).toBeNull();
  });

  it("geeft het deel na het huis, zonder vraag of anker", () => {
    expect(deelVan("/vastgoed/1")).toBe("");
    expect(deelVan("/vastgoed/1/geld/facturen?factuur=3#factuur")).toBe("/geld/facturen");
    expect(deelVan("/vastgoed/12/plannen/")).toBe("/plannen");
  });
});

describe("het menu per rol", () => {
  it("toont de hoofdbeheerder alles: Laadpalen, Vastgoed met elk huis, en Beheer", () => {
    const paginas = HUISPAGINAS.map((p) => p.naam).join(", ");
    expect(alsTekst(HOOFD)).toEqual([
      "Laadpalen: Overzicht, Rapporten, Laadpunten, Vennootschappen, Tarieven, Instellingen",
      `Vastgoed: ${paginas}, ${paginas}, Huizen, Telegram`,
      "Beheer: Gebruikers, AI-dienst, Bouwstenen",
    ]);
  });

  it("toont Huizen en Telegram ook zonder huizen", () => {
    expect(alsTekst(HOOFD, [])[1]).toBe("Vastgoed: Huizen, Telegram");
  });

  it("toont een beheerder van een vennootschap enkel het laden en de gebruikers", () => {
    expect(alsTekst(BEHEERDER)).toEqual(["Laadpalen: Overzicht, Rapporten", "Beheer: Gebruikers"]);
  });

  it("toont een kijker enkel het overzicht en de rapporten, en geen vastgoed", () => {
    expect(alsTekst(KIJKER)).toEqual(["Laadpalen: Overzicht, Rapporten"]);
    expect(allePaden(menuVoor(KIJKER, HUIZEN)).some((pad) => pad.startsWith("/vastgoed"))).toBe(false);
  });

  it("zet de huizen onder Vastgoed, elk met zijn eigen adressen", () => {
    const vastgoed = menuVoor(HOOFD, HUIZEN).find((module) => module.id === "vastgoed");
    if (!vastgoed?.huizen) throw new Error("geen Vastgoed");
    expect(vastgoed.huizen.map((huis) => huis.naam)).toEqual(["Nieuwbouw", "Testhuis"]);
    expect(vastgoed.huizen[1].paginas.slice(0, 2)).toEqual([
      { pad: "/vastgoed/12", naam: "Overzicht" },
      { pad: "/vastgoed/12/plannen", naam: "Plannen" },
    ]);
    expect(vastgoed.secties).toEqual([{ naam: "Alle huizen", paginas: VASTGOEDPAGINAS }]);
  });
});

describe("de modulebalk", () => {
  it("zet Beheer onderaan, apart van de modules", () => {
    const menu = menuVoor(HOOFD, HUIZEN);
    expect(menu.filter((module) => !module.onderaan).map((module) => module.id)).toEqual(["laadpalen", "vastgoed"]);
    expect(menu.filter((module) => module.onderaan).map((module) => module.id)).toEqual(["beheer"]);
  });

  it("geeft elke module een kort label dat in de balk past", () => {
    for (const module of menuVoor(HOOFD, HUIZEN)) expect(module.kort.length).toBeLessThanOrEqual(10);
  });

  it("stuurt Vastgoed naar het eerste huis, of naar Huizen als er geen is", () => {
    const start = (huizen: Menuhuis[]) => menuVoor(HOOFD, huizen).find((module) => module.id === "vastgoed")?.start;
    expect(start(HUIZEN)).toBe("/vastgoed/1");
    expect(start([])).toBe("/vastgoed");
  });

  it("stuurt elke module naar een pagina van zichzelf", () => {
    for (const module of menuVoor(HOOFD, HUIZEN)) {
      expect(paginasVan(module).map((pagina) => pagina.pad)).toContain(module.start);
    }
  });

  it("kiest de module van de pagina, en geen op de startpagina", () => {
    const menu = menuVoor(HOOFD, HUIZEN);
    const van = (pad: string) => actieveModule(pad, menu)?.id;
    expect(van("/laadpalen")).toBe("laadpalen");
    expect(van("/laadpalen/tarieven")).toBe("laadpalen");
    expect(van("/laadpalen/rapporten")).toBe("laadpalen");
    expect(van("/vastgoed")).toBe("vastgoed");
    expect(van("/vastgoed/telegram")).toBe("vastgoed");
    expect(van("/vastgoed/12/geld/facturen")).toBe("vastgoed");
    expect(van("/gebruikers")).toBe("beheer");
    expect(actieveModule("/", menu)).toBeNull();
    expect(actieveModule("/onbekend", menu)).toBeNull();
    expect(actieveModule("/", [])).toBeNull();
  });
});

describe("de secties van een huis", () => {
  it("deelt de pagina's van een huis in, met het overzicht bovenaan zonder kopje", () => {
    const secties = huismenu(HUIZEN[0]).secties.map((sectie) => `${sectie.naam ?? "-"}: ${sectie.paginas.map((p) => p.naam).join(", ")}`);
    expect(secties).toEqual([
      "-: Overzicht",
      "Ontwerp: Plannen, Verdiepingen, Ruimtes, Punten, Technieken, 3D",
      "Uitvoering: Keuzes, Beslissingen, Planning, Werf",
      "Administratie: Geld, Dossier, Partijen, Toegang",
    ]);
  });

  it("heeft in de secties precies de pagina's van het huis, in dezelfde volgorde", () => {
    for (const soort of ["nieuwbouw", "bestaand"] as const) {
      const huis = huismenu({ id: 3, naam: "Huis", soort });
      expect(huis.secties.flatMap((sectie) => sectie.paginas)).toEqual(huis.paginas);
    }
  });

  it("laat bij een bestaand huis Uitvoering staan met enkel Beslissingen", () => {
    const uitvoering = huismenu({ id: 3, naam: "Huidig huis", soort: "bestaand" }).secties.find((sectie) => sectie.naam === "Uitvoering");
    expect(uitvoering?.paginas.map((p) => p.naam)).toEqual(["Beslissingen"]);
  });
});

describe("het menu volgens het soort huis", () => {
  it("geeft een bestaand huis geen keuzes, planning of werf", () => {
    const bestaand = huismenu({ id: 3, naam: "Huidig huis", soort: "bestaand" });
    const namen = bestaand.paginas.map((pagina) => pagina.naam);
    expect(namen).not.toContain("Keuzes");
    expect(namen).not.toContain("Planning");
    expect(namen).not.toContain("Werf");
    expect(namen).toEqual(HUISPAGINAS.map((p) => p.naam).filter((naam) => !["Keuzes", "Planning", "Werf"].includes(naam)));
  });

  it("geeft een nieuwbouw en een verbouwing alles", () => {
    for (const soort of ["nieuwbouw", "verbouwing"] as const) {
      expect(huismenu({ id: 3, naam: "Huis", soort }).paginas).toHaveLength(HUISPAGINAS.length);
    }
  });

  it("stuurt naar het overzicht als het gekozen huis het onderdeel niet heeft", () => {
    const nieuwbouw = huismenu(HUIZEN[0]);
    const bestaand = huismenu({ id: 3, naam: "Huidig huis", soort: "bestaand" });
    expect(wisselPad("/vastgoed/1/werf/dagboek", nieuwbouw, bestaand)).toBe("/vastgoed/3");
    expect(wisselPad("/vastgoed/1/geld", nieuwbouw, bestaand)).toBe("/vastgoed/3/geld");
    expect(wisselPad("/vastgoed/3/dossier/onderhoud", bestaand, nieuwbouw)).toBe("/vastgoed/1/dossier");
  });
});

describe("welke link oplicht", () => {
  const paden = allePaden(menuVoor(HOOFD, HUIZEN));

  it("licht het overzicht van Laadpalen enkel op zijn eigen pagina op, niet op die eronder", () => {
    expect(actievePagina("/laadpalen", paden)).toBe("/laadpalen");
    expect(actievePagina("/laadpalen/rapporten", paden)).toBe("/laadpalen/rapporten");
    expect(actievePagina("/laadpalen/laadpunten", paden)).toBe("/laadpalen/laadpunten");
  });

  it("zet de startpagina in geen enkele module", () => {
    expect(paden).not.toContain("/");
    expect(actievePagina("/", paden)).toBeNull();
  });

  it("kiest de langste link die past, ook diep in een huis", () => {
    expect(actievePagina("/vastgoed/1", paden)).toBe("/vastgoed/1");
    expect(actievePagina("/vastgoed/1/plannen", paden)).toBe("/vastgoed/1/plannen");
    expect(actievePagina("/vastgoed/1/plannen/12/omzetten", paden)).toBe("/vastgoed/1/plannen");
    expect(actievePagina("/vastgoed/12/geld/facturen", paden)).toBe("/vastgoed/12/geld");
    expect(actievePagina("/vastgoed", paden)).toBe("/vastgoed");
    expect(actievePagina("/vastgoed/telegram", paden)).toBe("/vastgoed/telegram");
  });

  it("haalt huis 1 en huis 12 niet door elkaar", () => {
    expect(actievePagina("/vastgoed/12", paden)).toBe("/vastgoed/12");
    expect(actievePagina("/vastgoed/12/keuzes", paden)).toBe("/vastgoed/12/keuzes");
    expect(actievePagina("/vastgoed/1/keuzes", paden)).toBe("/vastgoed/1/keuzes");
  });

  it("past enkel op de grens van een padstuk", () => {
    expect(actievePagina("/vastgoedwerf", ["/vastgoed"])).toBeNull();
    expect(actievePagina("/onbekend", paden)).toBeNull();
  });
});

describe("het keuzemenu van het huis", () => {
  const menu = HUIZEN.map(huismenu);

  it("kiest het huis van de pagina, anders het eerste", () => {
    expect(huisVan("/vastgoed/12/geld", menu)?.id).toBe(12);
    expect(huisVan("/vastgoed/1", menu)?.id).toBe(1);
    expect(huisVan("/vastgoed/telegram", menu)?.id).toBe(1);
    expect(huisVan("/", menu)?.id).toBe(1);
    expect(huisVan("/vastgoed/1", [])).toBeNull();
  });

  it("blijft in hetzelfde onderdeel bij een ander huis, maar nooit dieper", () => {
    const [nieuwbouw, testhuis] = menu;
    expect(wisselPad("/vastgoed/1/geld/facturen", nieuwbouw, testhuis)).toBe("/vastgoed/12/geld");
    expect(wisselPad("/vastgoed/1/plannen/12/omzetten", nieuwbouw, testhuis)).toBe("/vastgoed/12/plannen");
    expect(wisselPad("/vastgoed/12/keuzes/9", testhuis, nieuwbouw)).toBe("/vastgoed/1/keuzes");
    expect(wisselPad("/vastgoed/12", testhuis, nieuwbouw)).toBe("/vastgoed/1");
  });

  it("gaat naar het overzicht van het huis als het onderdeel er niet is, of buiten een huis", () => {
    const [nieuwbouw, testhuis] = menu;
    const zonderGeld = { ...testhuis, paginas: testhuis.paginas.filter((pagina) => pagina.naam !== "Geld") };
    expect(wisselPad("/vastgoed/1/geld", nieuwbouw, zonderGeld)).toBe("/vastgoed/12");
    expect(wisselPad("/vastgoed/telegram", nieuwbouw, testhuis)).toBe("/vastgoed/12");
  });
});

describe("geen pagina raakt zoek", () => {
  const app = path.join(__dirname, "..", "app");
  const heeftPagina = (pad: string) => existsSync(path.join(app, ...pad.split("/").filter(Boolean), "page.tsx"));

  /** Elke map met een page.tsx, behalve wat niet in het menu hoort; dynamische mappen ([id]) en de tabs binnen een pagina niet meegerekend. */
  function paginamappen(map: string, pad: string, diepte: number): string[] {
    const gevonden = existsSync(path.join(map, "page.tsx")) ? [pad || "/"] : [];
    if (diepte === 0) return gevonden;
    for (const kind of readdirSync(map, { withFileTypes: true })) {
      if (!kind.isDirectory() || kind.name.startsWith("[") || kind.name.startsWith("(")) continue;
      if (["api", "login", "extern", "bouw"].includes(kind.name)) continue;
      gevonden.push(...paginamappen(path.join(map, kind.name), `${pad}/${kind.name}`, diepte - 1));
    }
    return gevonden;
  }

  it("zet elke pagina van het eerste niveau, van Vastgoed en van een huis in het menu van de hoofdbeheerder", () => {
    const paden = allePaden(menuVoor(HOOFD, [{ id: 1, naam: "Nieuwbouw", soort: "nieuwbouw" }]));
    // De startpagina (/) staat bewust niet in een module: ze toont de modules zelf.
    // Het gesprek van Gezin (/gezin) is enkel voor een gezinslid: de test hieronder kijkt het na.
    const eersteNiveau = paginamappen(app, "", 1).filter((pad) => pad !== "/" && pad !== "/gezin");
    const laadpalen = paginamappen(path.join(app, "laadpalen"), "/laadpalen", 1);
    const vastgoed = paginamappen(path.join(app, "vastgoed"), "/vastgoed", 1);
    const huis = paginamappen(path.join(app, "vastgoed", "[huis]"), "/vastgoed/1", 1);
    expect(eersteNiveau.filter((pad) => !paden.includes(pad))).toEqual([]);
    expect(laadpalen.filter((pad) => !paden.includes(pad))).toEqual([]);
    expect(vastgoed.filter((pad) => !paden.includes(pad))).toEqual([]);
    expect(huis.filter((pad) => !paden.includes(pad))).toEqual([]);
  });

  it("zet elke pagina van Gezin in het menu van een gezinslid", () => {
    const paden = allePaden(menuVoor({ ...KIJKER, gezinspersoon_id: "p" }, []));
    const gezin = paginamappen(path.join(app, "gezin"), "/gezin", 1);
    expect(gezin).toContain("/gezin");
    expect(gezin).toContain("/gezin/afspraak");
    expect(gezin.filter((pad) => !paden.includes(pad))).toEqual([]);
  });

  it("verwijst enkel naar pagina's die bestaan", () => {
    const naarMap = (pad: string) => pad.replace(/^\/vastgoed\/\d+/, "/vastgoed/[huis]");
    expect(allePaden(menuVoor({ ...HOOFD, gezinspersoon_id: "p" }, HUIZEN)).filter((pad) => !heeftPagina(naarMap(pad)))).toEqual([]);
  });
});

describe("Gezin in het menu", () => {
  const gezin = (gebruiker: Gebruiker) => menuVoor(gebruiker, HUIZEN).find((module) => module.id === "gezin");

  it("staat er enkel voor wie een gezinslid is, wat de rol ook is", () => {
    expect(gezin(HOOFD)).toBeUndefined();
    expect(gezin(KIJKER)).toBeUndefined();
    expect(gezin({ ...HOOFD, gezinspersoon_id: "p1" })?.start).toBe("/gezin");
    expect(gezin({ ...KIJKER, gezinspersoon_id: "p2" })?.start).toBe("/gezin");
  });
  it("heeft op de gsm eigen tabs, en die staan ook in het menu", () => {
    const module = gezin({ ...HOOFD, gezinspersoon_id: "p1" })!;
    const paden = module.secties.flatMap((sectie) => sectie.paginas.map((pagina) => pagina.pad));
    expect(module.tabs?.map((tab) => tab.naam)).toEqual(["Gesprek", "Vandaag", "Week", "Geheugen"]);
    expect(module.tabs?.every((tab) => paden.includes(tab.pad))).toBe(true);
  });

  it("zet wat je elke dag opent bovenaan, zonder kopje", () => {
    const secties = gezin({ ...HOOFD, gezinspersoon_id: "p1" })!.secties;
    expect(secties.map((sectie) => sectie.naam)).toEqual([null, "Nakijken", "Instellen"]);
  });


  it("staat tussen de modules, vóór Beheer", () => {
    expect(menuVoor({ ...HOOFD, gezinspersoon_id: "p1" }, HUIZEN).map((module) => module.naam)).toEqual(["Laadpalen", "Vastgoed", "Gezin", "Beheer"]);
  });

  it("licht op voor een taak onder de afspraak", () => {
    const menu = menuVoor({ ...KIJKER, gezinspersoon_id: "p2" }, []);
    expect(actieveModule("/gezin/afspraak/abc", menu)?.id).toBe("gezin");
  });
});
