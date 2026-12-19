import { describe, expect, it } from "vitest";

import type { Drager, Persoon, Taak } from "@/lib/gezin/afspraak";
import {
  LEESVORM,
  dragerVoor,
  geheugenblok,
  haalJson,
  kaartenTekst,
  leesBewijs,
  leesKeuze,
  leesUitkomst,
  rekenDag,
  verwerking,
  zoekTaak,
  type Context,
} from "@/lib/gezin/begrijpen";
import type { Kaart } from "@/lib/gezin/geheugen";

// Dinsdag 15 december 2026.
const VANDAAG = "2026-12-15";

const JAN: Persoon = { id: "p-jan", naam: "Jan", soort: "volwassene", kleur: "jan", volgorde: 1, gebruiker_id: "g1" };
const SANDRA: Persoon = { id: "p-sandra", naam: "Sandra", soort: "volwassene", kleur: "sandra", volgorde: 2, gebruiker_id: "g2" };
const FINN: Persoon = { id: "p-finn", naam: "Finn", soort: "kind", kleur: null, volgorde: 3, gebruiker_id: null };
const SCHOOL: Taak = { id: "t-school", naam: "School, opvang", domein: "Zorg en gezin", volgorde: 10, af_is: null, actief: true };
const WAS: Taak = { id: "t-was", naam: "Was", domein: "Huishouden", volgorde: 20, af_is: null, actief: true };

function drager(taak: string, fase: number, soort: Drager["soort"], persoon: string | null, van = "2026-01-01", tot: string | null = null): Drager {
  return { id: `${taak}-${fase}-${van}`, taak_id: taak, fase: fase as Drager["fase"], soort, persoon_id: persoon, geldig_van: van, geldig_tot: tot, gewijzigd_door: null };
}

const DRAGERS: Drager[] = [
  ...[1, 2, 3, 4, 5].map((fase) => drager(SCHOOL.id, fase, "persoon", SANDRA.id)),
  ...[1, 2, 3, 4].map((fase) => drager(WAS.id, fase, "persoon", SANDRA.id)),
  drager(WAS.id, 5, "samen", null),
];

function kaart(id: string, velden: Partial<Kaart> = {}): Kaart {
  return {
    id,
    bron_id: `b-${id}`,
    soort: "gebeurtenis",
    titel: "Zwemmen Finn",
    tekst: "",
    taak_id: null,
    draagt_soort: null,
    draagt_persoon_id: null,
    wanneer: "2026-12-22",
    tijdstip: null,
    herhaling: null,
    zekerheid: "gezegd",
    staat: "actief",
    geldig_van: VANDAAG,
    geldig_tot: null,
    opgevolgd_door: null,
    vervalt_op: null,
    citaat: null,
    created_at: "2026-12-15T08:00:00Z",
    ...velden,
  };
}

function context(velden: Partial<Context> = {}): Context {
  return {
    vandaag: VANDAAG,
    kijker: JAN,
    personen: [JAN, SANDRA, FINN],
    taken: [SCHOOL, WAS],
    dragers: DRAGERS,
    dingen: [{ naam: "Finn", soort: "kind", bijnamen: ["Finneke"] }, { naam: "zwemles", soort: null, bijnamen: [] }],
    kaarten: [{ kaart: kaart("k1"), dingen: ["Finn", "zwemles"] }, { kaart: kaart("k2", { titel: "Tandarts Noé", tijdstip: "16:30:00" }), dingen: [] }],
    heeftTekst: true,
    fotos: 0,
    ...velden,
  };
}

const GEEN = { soort: "geen", dag: 0, maand: 0, jaar: 0, weekdag: "", week: "eerstvolgende", dagen: 0 };
const weekdag = (naam: string, week = "eerstvolgende") => ({ ...GEEN, soort: "weekdag", weekdag: naam, week });
const datum = (dag: number, maand: number, jaar = 0) => ({ ...GEEN, soort: "datum", dag, maand, jaar });
const over = (dagen: number) => ({ ...GEEN, soort: "over_dagen", dagen });

function item(velden: Record<string, unknown> = {}) {
  return {
    soort: "gebeurtenis",
    titel: "Zwemmen Finn",
    tekst: "",
    citaat: "Finn heeft dinsdag zwemmen",
    wanneer: weekdag("dinsdag"),
    tijdstip: "",
    herhaling: "",
    vervalt: GEEN,
    taak: "",
    draagt: "",
    dingen: ["Finn"],
    zekerheid: "gezegd",
    onleesbaar: false,
    verhouding: "nieuw",
    bestaand: "",
    ...velden,
  };
}

const antwoord = (velden: Record<string, unknown> = {}) => ({ enkel_voor_mij: false, items: [], afspraak: [], vergeten: [], vraag: false, ...velden });

function gelezen(ruw: unknown, ctx = context()) {
  const uitkomst = leesUitkomst(ruw, ctx);
  if (typeof uitkomst === "string") throw new Error(uitkomst);
  return uitkomst;
}

describe("een dag uitrekenen", () => {
  it("maakt van een weekdag de eerstvolgende, nooit vandaag zelf", () => {
    expect(rekenDag({ soort: "weekdag", weekdag: "woensdag", week: "eerstvolgende" }, VANDAAG)).toBe("2026-12-16");
    expect(rekenDag({ soort: "weekdag", weekdag: "maandag", week: "eerstvolgende" }, VANDAAG)).toBe("2026-12-21");
    expect(rekenDag({ soort: "weekdag", weekdag: "dinsdag", week: "eerstvolgende" }, VANDAAG)).toBe("2026-12-22");
  });

  it("rekent deze en volgende week van maandag tot zondag", () => {
    expect(rekenDag({ soort: "weekdag", weekdag: "maandag", week: "deze" }, VANDAAG)).toBe("2026-12-14");
    expect(rekenDag({ soort: "weekdag", weekdag: "zondag", week: "deze" }, VANDAAG)).toBe("2026-12-20");
    expect(rekenDag({ soort: "weekdag", weekdag: "dinsdag", week: "volgende" }, VANDAAG)).toBe("2026-12-22");
    expect(rekenDag({ soort: "weekdag", weekdag: "zondag", week: "volgende" }, VANDAAG)).toBe("2026-12-27");
    // Op een zondag is "deze week" de week die net eindigt.
    expect(rekenDag({ soort: "weekdag", weekdag: "maandag", week: "deze" }, "2026-12-20")).toBe("2026-12-14");
    expect(rekenDag({ soort: "weekdag", weekdag: "maandag", week: "volgende" }, "2026-12-20")).toBe("2026-12-21");
  });

  it("kiest voor een datum zonder jaar de eerstvolgende keer", () => {
    expect(rekenDag({ soort: "datum", dag: 12, maand: 3, jaar: null }, VANDAAG)).toBe("2027-03-12");
    expect(rekenDag({ soort: "datum", dag: 24, maand: 12, jaar: null }, VANDAAG)).toBe("2026-12-24");
    expect(rekenDag({ soort: "datum", dag: 15, maand: 12, jaar: null }, VANDAAG)).toBe("2026-12-15");
    expect(rekenDag({ soort: "datum", dag: 29, maand: 2, jaar: null }, VANDAAG)).toBe("2028-02-29");
  });

  it("neemt een datum met jaar zoals hij is, ook in het verleden", () => {
    expect(rekenDag({ soort: "datum", dag: 1, maand: 9, jaar: 2025 }, VANDAAG)).toBe("2025-09-01");
  });

  it("weigert een dag die niet bestaat", () => {
    expect(rekenDag({ soort: "datum", dag: 30, maand: 2, jaar: null }, VANDAAG)).toBeNull();
    expect(rekenDag({ soort: "datum", dag: 31, maand: 4, jaar: 2027 }, VANDAAG)).toBeNull();
    expect(rekenDag({ soort: "datum", dag: 1, maand: 13, jaar: null }, VANDAAG)).toBeNull();
    expect(rekenDag({ soort: "over", dagen: 1.5 }, VANDAAG)).toBeNull();
    expect(rekenDag({ soort: "over", dagen: 99999 }, VANDAAG)).toBeNull();
  });

  it("telt dagen over een jaarwissel", () => {
    expect(rekenDag({ soort: "over", dagen: 0 }, VANDAAG)).toBe(VANDAAG);
    expect(rekenDag({ soort: "over", dagen: 1 }, VANDAAG)).toBe("2026-12-16");
    expect(rekenDag({ soort: "over", dagen: 17 }, VANDAAG)).toBe("2027-01-01");
    expect(rekenDag({ soort: "over", dagen: -1 }, VANDAAG)).toBe("2026-12-14");
  });
});

describe("JSON uit een antwoord halen", () => {
  it("leest zuivere JSON, en JSON met tekst of een codeblok errond", () => {
    expect(haalJson('{"a":1}')).toEqual({ a: 1 });
    expect(haalJson('Hier is het:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it("geeft null als er geen JSON in zit", () => {
    expect(haalJson("Dat weet ik niet.")).toBeNull();
    expect(haalJson('{"a":')).toBeNull();
  });
});

describe("het antwoord van de AI nalezen", () => {
  it("maakt van “dinsdag” de juiste datum en zoekt de drager in de afspraak", () => {
    const uitkomst = gelezen(
      antwoord({
        items: [
          item(),
          item({ soort: "te_doen", titel: "Zwemzak klaarzetten", wanneer: weekdag("maandag"), taak: "school, opvang" }),
        ],
      }),
    );
    expect(uitkomst.items).toHaveLength(2);
    expect(uitkomst.items[0].gegevens).toMatchObject({ soort: "gebeurtenis", wanneer: "2026-12-22", draagt_soort: null });
    expect(uitkomst.items[1].gegevens).toMatchObject({ soort: "te_doen", wanneer: "2026-12-21", taak_id: SCHOOL.id, draagt_soort: "persoon", draagt_persoon_id: SANDRA.id });
    expect(uitkomst.items[0].staat).toBe("actief");
    expect(uitkomst.vraag).toBe(false);
  });

  it("laat wat het bericht zelf zegt voorgaan op de afspraak", () => {
    const uitkomst = gelezen(antwoord({ items: [item({ soort: "te_doen", titel: "Zwemzak", taak: "School, opvang", draagt: "jan" })] }));
    expect(uitkomst.items[0].gegevens).toMatchObject({ draagt_soort: "persoon", draagt_persoon_id: JAN.id });
  });

  it("wijst nooit een kind of een onbekende aan als drager", () => {
    const uitkomst = gelezen(antwoord({ items: [item({ soort: "te_doen", titel: "Kamer opruimen", draagt: "Finn" }), item({ soort: "te_doen", titel: "Iets", draagt: "oma" })] }));
    expect(uitkomst.items.map((rij) => rij.gegevens.draagt_soort)).toEqual([null, null]);
  });

  it("neemt de drager van de dag zelf, niet die van vandaag", () => {
    const dragers = [...DRAGERS.filter((rij) => !(rij.taak_id === WAS.id && rij.fase === 5)), drager(WAS.id, 5, "samen", null, "2026-01-01", "2026-12-31"), drager(WAS.id, 5, "persoon", JAN.id, "2027-01-01")];
    expect(dragerVoor("", "te_doen", WAS, "2026-12-20", { personen: [JAN, SANDRA], dragers })).toEqual({ draagt_soort: "samen", draagt_persoon_id: null });
    expect(dragerVoor("", "te_doen", WAS, "2027-01-04", { personen: [JAN, SANDRA], dragers })).toEqual({ draagt_soort: "persoon", draagt_persoon_id: JAN.id });
    expect(dragerVoor("", "weetje", WAS, "2027-01-04", { personen: [JAN, SANDRA], dragers })).toEqual({ draagt_soort: null, draagt_persoon_id: null });
  });

  it("gokt geen dag: wat niet te plaatsen valt, wordt iets om te bekijken", () => {
    const uitkomst = gelezen(
      antwoord({
        items: [
          item({ titel: "Feest", wanneer: datum(30, 2) }),
          item({ titel: "Brief onleesbaar", onleesbaar: true, wanneer: GEEN, soort: "weetje" }),
          item({ titel: "Turnen", soort: "ritme", wanneer: GEEN }),
        ],
      }),
    );
    expect(uitkomst.items.map((rij) => [rij.gegevens.soort, rij.gegevens.wanneer, rij.staat, rij.zekerheid])).toEqual([
      ["weetje", null, "te_bekijken", "gegokt"],
      ["weetje", null, "te_bekijken", "gegokt"],
      ["weetje", null, "te_bekijken", "gegokt"],
    ]);
  });

  it("houdt een uur enkel als er een dag bij is en het bestaat", () => {
    const uitkomst = gelezen(antwoord({ items: [item({ tijdstip: "16:30" }), item({ titel: "B", tijdstip: "25:00" }), item({ titel: "C", soort: "weetje", wanneer: GEEN, tijdstip: "09:00" })] }));
    expect(uitkomst.items.map((rij) => rij.gegevens.tijdstip)).toEqual(["16:30", null, null]);
  });

  it("vindt een taak ook op het begin van haar naam, maar enkel als er maar één past", () => {
    const lang: Taak = { ...WAS, naam: "Was (sorteren, wassen, vouwen)" };
    const taken = [lang, SCHOOL, { ...SCHOOL, id: "t-school2", naam: "Schoolfeest" }];
    expect(zoekTaak(taken, "was")?.id).toBe(WAS.id);
    expect(zoekTaak(taken, "Was (sorteren, wassen, vouwen)")?.id).toBe(WAS.id);
    expect(zoekTaak(taken, "School, opvang")?.id).toBe(SCHOOL.id);
    expect(zoekTaak(taken, "school")).toBeNull();
    expect(zoekTaak(taken, "wa")).toBeNull();
  });

  it("laat een onbekende taak weg in plaats van er een te verzinnen", () => {
    expect(gelezen(antwoord({ items: [item({ taak: "Tuin" })] })).items[0].gegevens.taak_id).toBeNull();
  });

  it("herkent een dubbel en maakt er geen tweede kaart van", () => {
    const uitkomst = gelezen(antwoord({ items: [item({ verhouding: "dubbel", bestaand: "K1" })] }));
    expect(uitkomst.items).toEqual([]);
    expect(uitkomst.dubbels).toEqual(["k1"]);
    expect(uitkomst.vraag).toBe(false);
  });

  it("vervangt enkel een kaart die meeging, en elke kaart hoogstens één keer", () => {
    const uitkomst = gelezen(
      antwoord({
        items: [
          item({ verhouding: "vervangt", bestaand: "K2", titel: "Tandarts Noé", tijdstip: "17:00" }),
          item({ verhouding: "vervangt", bestaand: "K2", titel: "Nog eens" }),
          item({ verhouding: "vervangt", bestaand: "K99", titel: "Bestaat niet" }),
          item({ verhouding: "dubbel", bestaand: "3fa85f64-5717-4562-b3fc-2c963f66afa6", titel: "Verzonnen nummer" }),
        ],
      }),
    );
    expect(uitkomst.items.map((rij) => rij.vervangt)).toEqual(["k2", null, null, null]);
    expect(uitkomst.dubbels).toEqual([]);
  });

  it("maakt van een voorkeur op een foto zonder eigen woorden een weetje", () => {
    const ruw = antwoord({ items: [item({ soort: "voorkeur", titel: "Geen noten", wanneer: GEEN })] });
    expect(gelezen(ruw, context({ heeftTekst: false, fotos: 1 })).items[0].gegevens.soort).toBe("weetje");
    expect(gelezen(ruw, context({ heeftTekst: true, fotos: 1 })).items[0].gegevens.soort).toBe("voorkeur");
  });

  it("geeft een voorstel voor de afspraak met wat het nu is, zonder wat al zo is", () => {
    const uitkomst = gelezen(antwoord({ afspraak: [{ taak: "Was", fasen: [1, 2, 3, 4, 5, 5, 9], naar: "Sandra", vanaf: datum(1, 1) }] }));
    expect(uitkomst.items).toEqual([]);
    expect(uitkomst.voorstel).toEqual({
      vanaf: "2027-01-01",
      regels: [{ taak_id: WAS.id, fase: 5, van: { soort: "samen", persoon_id: null }, naar: { soort: "persoon", persoon_id: SANDRA.id } }],
    });
  });

  it("laat de afspraak nooit in het verleden ingaan, en nooit door een foto alleen", () => {
    const ruw = antwoord({ afspraak: [{ taak: "Was", fasen: [5], naar: "Jan", vanaf: over(-10) }] });
    expect(gelezen(ruw).voorstel?.vanaf).toBe(VANDAAG);
    expect(gelezen(ruw, context({ heeftTekst: false, fotos: 1 })).voorstel).toBeNull();
  });

  it("doet geen voorstel voor een taak of drager die niet bestaat", () => {
    expect(gelezen(antwoord({ afspraak: [{ taak: "Tuin", fasen: [1], naar: "Jan", vanaf: GEEN }, { taak: "Was", fasen: [1], naar: "Finn", vanaf: GEEN }] })).voorstel).toBeNull();
  });

  it("geeft wat vergeten mag door als verwijzing, zonder zelf te wissen", () => {
    expect(gelezen(antwoord({ vergeten: ["K2", "K2", "K7", "weg ermee"] })).vergeten).toEqual(["k2"]);
  });

  it("vraagt een antwoord als er niets te onthouden was", () => {
    expect(gelezen(antwoord()).vraag).toBe(true);
    expect(gelezen(antwoord({ vraag: true, items: [item()] })).vraag).toBe(true);
  });

  it("neemt “enkel voor mij” over uit het bericht", () => {
    expect(gelezen(antwoord({ enkel_voor_mij: true, items: [item()] })).enkelVoorMij).toBe(true);
  });

  it("weigert een antwoord zonder de afgesproken vorm", () => {
    expect(typeof leesUitkomst(null, context())).toBe("string");
    expect(typeof leesUitkomst({ items: "veel" }, context())).toBe("string");
    expect(typeof leesUitkomst(antwoord({ items: [{ titel: "" }, 7] }), context())).toBe("string");
  });

  it("houdt het bij twaalf items", () => {
    const veel = Array.from({ length: 30 }, (_, index) => item({ titel: `Item ${index}` }));
    expect(gelezen(antwoord({ items: veel })).items).toHaveLength(12);
  });
});

describe("wat de AI te zien krijgt", () => {
  it("zet de dag voluit, de afspraak, de dingen en de kaarten met hun verwijzing", () => {
    const blok = geheugenblok(context());
    expect(blok).toContain("Vandaag is dinsdag 15 december 2026.");
    expect(blok).toContain("Het bericht komt van Jan.");
    expect(blok).toContain("- Was (Huishouden): 1 Sandra, 2 Sandra, 3 Sandra, 4 Sandra, 5 samen");
    expect(blok).toContain("- Finn (kind), ook: Finneke");
    expect(blok).toContain("K1 | gebeurtenis | Zwemmen Finn | dinsdag 22 december 2026 | over: Finn, zwemles");
    expect(blok).toContain("K2 | gebeurtenis | Tandarts Noé | dinsdag 22 december 2026 om 16:30");
  });

  it("toont nooit het echte nummer van een kaart", () => {
    expect(geheugenblok(context())).not.toMatch(/\bk1\b|b-k1/);
  });

  it("vraagt een vorm waarin elk veld verplicht is en niets extra mag", () => {
    const loop = (schema: Record<string, unknown>): void => {
      if (schema.type === "object") {
        const eigenschappen = schema.properties as Record<string, Record<string, unknown>>;
        expect(schema.additionalProperties).toBe(false);
        expect([...(schema.required as string[])].sort()).toEqual(Object.keys(eigenschappen).sort());
        Object.values(eigenschappen).forEach(loop);
      }
      if (schema.type === "array") loop(schema.items as Record<string, unknown>);
    };
    loop(LEESVORM as unknown as Record<string, unknown>);
  });

  it("houdt uit de keuze van de AI enkel dingen over die bestaan", () => {
    const dingen = context().dingen;
    expect(leesKeuze({ dingen: ["finneke", "Zwemles", "de maan"], zoekwoorden: ["tandarts", "tandarts", ""] }, dingen)).toEqual({ dingen: ["Finn", "zwemles"], zoekwoorden: ["tandarts"] });
    expect(leesKeuze("niets", dingen)).toEqual({ dingen: [], zoekwoorden: [] });
  });
});

describe("het gesprek", () => {
  it("leest een bewijs terug en laat vallen wat er niet uitziet zoals verwacht", () => {
    const bewijs = leesBewijs({
      kaarten: [{ id: "a", wat: "bijgewerkt" }, { id: "b" }, { wat: "nieuw" }, "c"],
      dubbels: ["d", 4],
      vergeten: null,
      voorstel: { vanaf: "2027-01-01", staat: "bevestigd", regels: [{ taak_id: "t", fase: 5, van: null, naar: { soort: "samen", persoon_id: null } }, { taak_id: "t", fase: 8, naar: {} }] },
    });
    expect(bewijs.kaarten).toEqual([{ id: "a", wat: "bijgewerkt" }, { id: "b", wat: "nieuw" }]);
    expect(bewijs.dubbels).toEqual(["d"]);
    expect(bewijs.vergeten).toEqual([]);
    expect(bewijs.voorstel?.staat).toBe("bevestigd");
    expect(bewijs.voorstel?.regels).toHaveLength(1);
    expect(leesBewijs({ voorstel: { vanaf: "geen dag", regels: [] } }).voorstel).toBeNull();
    expect(leesBewijs(null).kaarten).toEqual([]);
  });

  it("zegt waar een bericht staat", () => {
    const nu = Date.parse("2026-12-15T10:00:00Z");
    const bron = (velden: Record<string, unknown>) => ({ staat: "te_verwerken", pogingen: 0, gestart_op: null, created_at: "2026-12-15T09:59:30Z", ...velden }) as Parameters<typeof verwerking>[0];
    expect(verwerking(bron({ staat: "verwerkt" }), true, nu)).toBe("klaar");
    expect(verwerking(bron({ staat: "mislukt" }), false, nu)).toBe("mislukt");
    expect(verwerking(bron({}), false, nu)).toBe("geen_sleutel");
    expect(verwerking(bron({}), true, nu)).toBe("bezig");
    expect(verwerking(bron({ pogingen: 1, gestart_op: "2026-12-15T09:59:40Z" }), true, nu)).toBe("bezig");
    expect(verwerking(bron({ pogingen: 1 }), true, nu)).toBe("wacht");
    expect(verwerking(bron({ pogingen: 1, gestart_op: "2026-12-15T09:40:00Z" }), true, nu)).toBe("wacht");
    // Nooit begonnen en al een tijd oud: de poging na het antwoord is verloren gegaan.
    expect(verwerking(bron({ created_at: "2026-12-15T09:50:00Z" }), true, nu)).toBe("wacht");
  });
});

describe("wie rijdt en wat mee moet", () => {
  const eerste = (ruw: unknown, ctx = context()) => gelezen(ruw, ctx).items[0].gegevens;

  it("neemt een volwassene als chauffeur en een propere lijst van wat mee moet", () => {
    const gegevens = eerste(antwoord({ items: [item({ rijdt: "sandra", mee: [" zwemzak ", "Zwemzak", "handdoek", "", 7] })] }));
    expect(gegevens.kenmerken).toEqual({ rijdt: SANDRA.id, mee: ["zwemzak", "handdoek"] });
  });

  it("laat weg wie geen volwassene van het gezin is, en alles bij wat geen gebeurtenis op een dag is", () => {
    expect(eerste(antwoord({ items: [item({ rijdt: "Finn", mee: [] })] })).kenmerken).toEqual({});
    expect(eerste(antwoord({ items: [item({ rijdt: "de buurvrouw" })] })).kenmerken).toEqual({});
    expect(eerste(antwoord({ items: [item({ soort: "te_doen", rijdt: "Jan", mee: ["zwemzak"] })] })).kenmerken).toEqual({});
    expect(eerste(antwoord({ items: [item({ wanneer: GEEN, rijdt: "Jan", mee: ["zwemzak"] })] })).kenmerken).toEqual({});
  });

  it("werkt ook als de AI de velden niet meegeeft", () => {
    expect(eerste(antwoord({ items: [item()] })).kenmerken).toEqual({});
  });

  it("houdt bij een verbetering wat de kaart had, tenzij het bericht iets anders zegt", () => {
    const ctx = context({ kaarten: [{ kaart: kaart("k1", { kenmerken: { rijdt: JAN.id, mee: ["zwemzak"] } }), dingen: [] }] });
    const zelfde = eerste(antwoord({ items: [item({ verhouding: "vervangt", bestaand: "K1", tijdstip: "15:00" })] }), ctx);
    expect(zelfde.kenmerken).toEqual({ rijdt: JAN.id, mee: ["zwemzak"] });
    const anders = eerste(antwoord({ items: [item({ verhouding: "vervangt", bestaand: "K1", rijdt: "Sandra", mee: ["duikbril"] })] }), ctx);
    expect(anders.kenmerken).toEqual({ rijdt: SANDRA.id, mee: ["duikbril"] });
  });

  it("toont aan de AI wat de kaart al zegt", () => {
    const ctx = context({ kaarten: [{ kaart: kaart("k1", { kenmerken: { rijdt: JAN.id, mee: ["zwemzak"] } }), dingen: [] }] });
    expect(kaartenTekst(ctx)).toContain("Jan rijdt · mee: zwemzak");
  });
});

describe("de assistent draagt zelf iets", () => {
  const hubitem = (velden: Record<string, unknown> = {}) => item({ soort: "te_doen", titel: "Sandra herinneren aan het formulier", wanneer: weekdag("donderdag"), draagt: "hub", hubwerk: "herinneren", hubvoor: "Sandra", ...velden });

  it("neemt een herinnering aan voor wie genoemd is", () => {
    const [eerste] = gelezen(antwoord({ items: [hubitem()] })).items;
    expect(eerste.gegevens.draagt_soort).toBe("hub");
    expect(eerste.gegevens.draagt_persoon_id).toBeNull();
    expect(eerste.gegevens.kenmerken?.hub).toEqual({ werk: "herinneren", voor: SANDRA.id, door: JAN.id, staat: "open" });
  });

  it("herinnert wie schrijft als er niemand genoemd is", () => {
    const [eerste] = gelezen(antwoord({ items: [hubitem({ hubvoor: "" })] })).items;
    expect((eerste.gegevens.kenmerken?.hub as { voor: string }).voor).toBe(JAN.id);
  });

  it("neemt geen herinnering aan zonder dag", () => {
    const [eerste] = gelezen(antwoord({ items: [hubitem({ wanneer: GEEN })] })).items;
    expect(eerste.gegevens.draagt_soort).toBeNull();
    expect(eerste.gegevens.kenmerken?.hub).toBeUndefined();
  });

  it("neemt niets aan op vraag van een mail of van een foto zonder eigen woorden", () => {
    const uitMail = gelezen(antwoord({ items: [hubitem()] }), context({ mail: { van: "school@voorbeeld.be", door: null } })).items[0];
    expect(uitMail.gegevens.draagt_soort).toBeNull();
    const uitFoto = gelezen(antwoord({ items: [hubitem()] }), context({ heeftTekst: false, fotos: 1 })).items[0];
    expect(uitFoto.gegevens.draagt_soort).toBeNull();
  });

  it("weigert werk dat niet bestaat", () => {
    const [eerste] = gelezen(antwoord({ items: [hubitem({ hubwerk: "kinderen ophalen" })] })).items;
    expect(eerste.gegevens.draagt_soort).toBeNull();
  });

  const opvolg = kaart("k9", { soort: "te_doen", titel: "Antwoord van de school over de schoolreis", draagt_soort: "hub", kenmerken: { hub: { werk: "opvolgen", voor: JAN.id, door: JAN.id, staat: "open" } } });

  it("zegt de AI welke kaarten de assistent opvolgt", () => {
    expect(kaartenTekst(context({ kaarten: [{ kaart: opvolg, dingen: [] }] }))).toContain("de hub volgt dit op voor Jan");
  });

  it("herkent nieuws over iets dat de assistent opvolgt, en enkel dat", () => {
    const ctx = context({ kaarten: [{ kaart: opvolg, dingen: [] }, { kaart: kaart("k2"), dingen: [] }] });
    expect(gelezen(antwoord({ opgevolgd: ["K1", "K2", "K7"] }), ctx).opgevolgd).toEqual(["k9"]);
  });

  it("laat een verbetering die niets over de drager zegt de kaart bij de assistent", () => {
    const ctx = context({ kaarten: [{ kaart: opvolg, dingen: [] }] });
    const [eerste] = gelezen(antwoord({ items: [item({ soort: "te_doen", titel: "Antwoord van de school", wanneer: GEEN, verhouding: "vervangt", bestaand: "K1" })] }), ctx).items;
    expect(eerste.gegevens.draagt_soort).toBe("hub");
    expect((eerste.gegevens.kenmerken?.hub as { werk: string }).werk).toBe("opvolgen");
  });

  it("haalt het werk van de assistent weg als iemand anders de kaart neemt", () => {
    const ctx = context({ kaarten: [{ kaart: opvolg, dingen: [] }] });
    const [eerste] = gelezen(antwoord({ items: [item({ soort: "te_doen", titel: "Antwoord van de school", wanneer: GEEN, draagt: "Sandra", verhouding: "vervangt", bestaand: "K1" })] }), ctx).items;
    expect(eerste.gegevens.draagt_soort).toBe("persoon");
    expect(eerste.gegevens.kenmerken?.hub).toBeUndefined();
  });

  it("vraagt de AI het werk en voor wie", () => {
    expect(LEESVORM.properties.items.items.required).toContain("hubwerk");
    expect(LEESVORM.required).toContain("opgevolgd");
  });
});
