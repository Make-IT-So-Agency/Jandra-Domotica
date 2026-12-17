import { describe, expect, it } from "vitest";

import { leesLinks, leesVooraf, metVooraf, type Kaart } from "@/lib/gezin/geheugen";
import {
  REEKS_VOOR_VRAAG,
  REGELS,
  beginstand,
  isRegel,
  isZeker,
  kiesVragen,
  metavraag,
  naAntwoord,
  naMetavraag,
  naTerugdraaien,
  zoekVoorstellen,
  type Keer,
  type Regelnaam,
} from "@/lib/gezin/onderhoud";
import { planSignalen, type Signaalkaart } from "@/lib/gezin/signalen";

const VANDAAG = "2026-12-17";
const kaart = (over: Partial<Kaart> = {}): Kaart =>
  ({ id: "k1", bron_id: "b1", soort: "gebeurtenis", titel: "Schoolreis", tekst: "", taak_id: null, draagt_soort: null, draagt_persoon_id: null, wanneer: "2027-03-12", tijdstip: null, herhaling: null, zekerheid: "gezegd", staat: "actief", geldig_van: "2026-12-01", geldig_tot: null, opgevolgd_door: null, vervalt_op: null, citaat: null, created_at: "2026-12-01T10:00:00Z", ...over }) as Kaart;
const rij = (over: Partial<Kaart> = {}, bron: Partial<Signaalkaart> = {}): Signaalkaart => ({ kaart: kaart(over), eigenaar: "jan", prive: false, ...bron });
const regels = (kaarten: Signaalkaart[], historie: Keer[] = []) => zoekVoorstellen(kaarten, historie, VANDAAG);

describe("dubbels vinden", () => {
  it("ziet dezelfde titel op dezelfde dag, en houdt de kaart die het meest zegt", () => {
    const voorstellen = regels([rij({ id: "a" }), rij({ id: "b", titel: "schoolreis", tekst: "18 euro te betalen", created_at: "2026-12-02T10:00:00Z" })]);
    expect(voorstellen).toHaveLength(1);
    expect(voorstellen[0]).toMatchObject({ regel: "dubbel:titel-dag", kaart_id: "a", ander_kaart_id: "b", sleutel: "dubbel:titel-dag:a:b", ingreep: { wat: "samenvoegen", houd: "b" } });
    expect(voorstellen[0].reden).toBe("“schoolreis” staat twee keer op 12/03/2027.");
  });

  it("houdt bij gelijke kaarten de oudste", () => {
    const [voorstel] = regels([rij({ id: "a", created_at: "2026-12-05T10:00:00Z" }), rij({ id: "b" })]);
    expect(voorstel).toMatchObject({ kaart_id: "a", ander_kaart_id: "b" });
  });

  it("ziet dezelfde titel zonder dag", () => {
    const [voorstel] = regels([rij({ id: "a", soort: "weetje", titel: "Schoenmaat Finn", wanneer: null }), rij({ id: "b", soort: "weetje", titel: "Schoenmaat Finn", wanneer: null })]);
    expect(voorstel.regel).toBe("dubbel:titel");
  });

  it("vraagt het als twee afspraken op hetzelfde uur bij dezelfde taak vallen, en is daar niet zeker van", () => {
    const [voorstel] = regels([rij({ id: "a", titel: "Tandarts Noé", tijdstip: "17:00:00", taak_id: "t1" }), rij({ id: "b", titel: "Controle tandarts", tijdstip: "17:00", taak_id: "t1" })]);
    expect(voorstel.regel).toBe("dubbel:dag-uur");
    expect(isZeker(voorstel.regel)).toBe(false);
    expect(REGELS[voorstel.regel].magVanzelf).toBe(false);
  });

  it("zwijgt bij een ander uur, een andere soort, een andere kring, of wat niet meer geldt", () => {
    expect(regels([rij({ id: "a", tijdstip: "09:00" }), rij({ id: "b", tijdstip: "14:00" })])).toEqual([]);
    expect(regels([rij({ id: "a" }), rij({ id: "b", soort: "te_doen" })])).toEqual([]);
    // Eén van het gezin, één "enkel voor mij": de hub mag het bestaan van de privékaart niet verraden.
    expect(regels([rij({ id: "a" }), rij({ id: "b" }, { prive: true })])).toEqual([]);
    expect(regels([rij({ id: "a" }, { prive: true, eigenaar: "jan" }), rij({ id: "b" }, { prive: true, eigenaar: "sandra" })])).toEqual([]);
    expect(regels([rij({ id: "a" }, { prive: true, eigenaar: "jan" }), rij({ id: "b" }, { prive: true, eigenaar: "jan" })])).toHaveLength(1);
    expect(regels([rij({ id: "a" }), rij({ id: "b", opgevolgd_door: "c" })])).toEqual([]);
    expect(regels([rij({ id: "a" }), rij({ id: "b", geldig_tot: "2026-12-10" })])).toEqual([]);
  });

  it("merkt wat over iets privé gaat, zodat de hub dat nooit vanzelf doet", () => {
    expect(regels([rij({ id: "a" }), rij({ id: "b" })])[0].prive).toBe(false);
    expect(regels([rij({ id: "a" }, { prive: true }), rij({ id: "b" }, { prive: true })])[0].prive).toBe(true);
    expect(regels([rij({ id: "a", soort: "te_doen", wanneer: "2026-10-01" }, { prive: true })])[0].prive).toBe(true);
  });

  it("stelt bij drie dezelfde één samenvoeging tegelijk voor", () => {
    expect(regels([rij({ id: "a" }), rij({ id: "b" }), rij({ id: "c" })])).toHaveLength(1);
  });
});

describe("wat wellicht niet meer nodig is", () => {
  it("vraagt naar iets te doen dat al een maand voorbij is", () => {
    const [voorstel] = regels([rij({ id: "a", soort: "te_doen", titel: "Formulier invullen", wanneer: "2026-11-10" })]);
    expect(voorstel).toMatchObject({ regel: "vervagen:te-doen-oud", kaart_id: "a", ander_kaart_id: null, ingreep: { wat: "vervagen" } });
    expect(regels([rij({ id: "a", soort: "te_doen", wanneer: "2026-12-01" })])).toEqual([]);
  });

  it("vraagt naar iets te doen zonder dag na twee maanden, en naar iets te bekijken na één", () => {
    expect(regels([rij({ id: "a", soort: "te_doen", wanneer: null, geldig_van: "2026-10-01" })])[0].regel).toBe("vervagen:te-doen-zonder-dag");
    expect(regels([rij({ id: "a", soort: "te_doen", wanneer: null, geldig_van: "2026-11-20" })])).toEqual([]);
    expect(regels([rij({ id: "a", soort: "weetje", wanneer: null, staat: "te_bekijken", geldig_van: "2026-11-01" })])[0].regel).toBe("vervagen:te-bekijken");
  });

  it("laat gebeurtenissen, weetjes en ritmes met rust", () => {
    expect(regels([rij({ id: "a", wanneer: "2026-01-01" }), rij({ id: "b", soort: "weetje", wanneer: null, geldig_van: "2020-01-01" }), rij({ id: "c", soort: "ritme", herhaling: "jaarlijks", wanneer: "2020-01-01" })])).toEqual([]);
  });
});

describe("ritmes die te vroeg, te laat of voor niets komen", () => {
  const ritme = (over: Partial<Kaart> = {}) => rij({ id: "r", soort: "ritme", titel: "Vuilnis buiten", herhaling: "wekelijks", wanneer: "2026-10-01", ...over });
  const keer = (dag: string, over: Partial<Keer> = {}): Keer => ({ kaart_id: "r", dag, later: false, gedaan_op: dag, gereageerd: true, ...over });

  it("stelt voor het pas op de dag zelf te tonen na twee keer later", () => {
    const [voorstel] = regels([ritme()], [keer("2026-12-03", { later: true }), keer("2026-12-10", { later: true })]);
    expect(voorstel).toMatchObject({ regel: "tempo:later", ingreep: { wat: "vooraf", dagen: 0 }, sleutel: "tempo:later:r:2026-12-10" });
    expect(regels([ritme()], [keer("2026-12-03", { later: true }), keer("2026-12-10")])).toEqual([]);
    // Staat het al op de dag zelf, dan valt er niets te verschuiven.
    expect(regels([ritme({ kenmerken: { vooraf: 0 } })], [keer("2026-12-03", { later: true }), keer("2026-12-10", { later: true })])).toEqual([]);
  });

  it("stelt voor het vroeger te tonen als het twee keer te laat afgevinkt werd, met de reden erbij", () => {
    const laat = [keer("2026-12-03", { gedaan_op: "2026-12-05" }), keer("2026-12-10", { gedaan_op: "2026-12-11" })];
    const [voorstel] = regels([ritme()], laat);
    expect(voorstel).toMatchObject({ regel: "tempo:vroeger", ingreep: { wat: "vooraf", dagen: 3 } });
    expect(voorstel.reden).toContain("pas af na de dag zelf");
    expect(regels([ritme({ kenmerken: { vooraf: 3 } })], laat)[0].ingreep).toEqual({ wat: "vooraf", dagen: 7 });
    expect(regels([ritme({ kenmerken: { vooraf: 7 } })], laat)).toEqual([]);
  });

  it("vraagt of het nog nodig is als het drie keer bleef liggen, en doet dat nooit zelf", () => {
    const liggen = ["2026-11-19", "2026-11-26", "2026-12-03"].map((dag) => keer(dag, { gereageerd: false, gedaan_op: null }));
    const [voorstel] = regels([ritme()], liggen);
    expect(voorstel).toMatchObject({ regel: "tempo:genegeerd", ingreep: { wat: "stoppen" } });
    expect(REGELS["tempo:genegeerd"].magVanzelf).toBe(false);
    // De keer van deze week telt nog niet: daar is nog tijd voor.
    expect(regels([ritme()], [...liggen.slice(1), keer("2026-12-15", { gereageerd: false, gedaan_op: null })])).toEqual([]);
  });
});

describe("leren uit de antwoorden", () => {
  const regel: Regelnaam = "dubbel:titel-dag";
  const keerJa = (n: number, van = beginstand(regel)) => Array.from({ length: n }).reduce<ReturnType<typeof beginstand>>((g) => naAntwoord(g, "ja"), van);

  it("vraagt na drie keer ja op rij of de hub het zelf mag doen", () => {
    expect(metavraag(keerJa(REEKS_VOOR_VRAAG - 1))).toBeNull();
    expect(metavraag(keerJa(REEKS_VOOR_VRAAG))).toBe("vanzelf");
    // Een nee tussendoor breekt de reeks.
    expect(metavraag(naAntwoord(naAntwoord(keerJa(2), "nee"), "ja"))).toBeNull();
  });

  it("vraagt na drie keer nee op rij of de hub erover moet zwijgen", () => {
    let geheugen = beginstand(regel);
    for (let i = 0; i < 3; i += 1) geheugen = naAntwoord(geheugen, "nee");
    expect(geheugen).toMatchObject({ ja: 0, nee: 3, reeks: -3 });
    expect(metavraag(geheugen)).toBe("nooit");
  });

  it("biedt nooit aan zelf te doen waar de hub niet zeker van is", () => {
    let geheugen = beginstand("dubbel:dag-uur");
    for (let i = 0; i < 6; i += 1) geheugen = naAntwoord(geheugen, "ja");
    expect(metavraag(geheugen)).toBeNull();
    expect(naMetavraag(geheugen, "vanzelf").stand).toBe("vragen");
  });

  it("laat het gezin met rust na 'blijf vragen', en vraagt het later opnieuw", () => {
    let geheugen = naMetavraag(keerJa(3), "vragen");
    expect(geheugen.stand).toBe("vragen");
    for (let i = 0; i < 4; i += 1) {
      geheugen = naAntwoord(geheugen, "ja");
      expect(metavraag(geheugen)).toBeNull();
    }
    expect(metavraag(naAntwoord(geheugen, "ja"))).toBe("vanzelf");
  });

  it("vraagt niets meer zodra de stand gekozen is", () => {
    expect(metavraag(naAntwoord(naMetavraag(keerJa(3), "vanzelf"), "ja"))).toBeNull();
    expect(naMetavraag(keerJa(3), "nooit").stand).toBe("nooit");
  });

  it("telt terugdraaien als een nee, en gaat na twee keer weer vragen", () => {
    const zelf = naMetavraag(keerJa(3), "vanzelf");
    const eens = naTerugdraaien(zelf, true);
    expect(eens).toMatchObject({ stand: "vanzelf", teruggedraaid: 1, nee: 1, reeks: -1 });
    const twee = naTerugdraaien(eens, true);
    expect(twee).toMatchObject({ stand: "vragen", teruggedraaid: 0, nee: 2 });
    expect(metavraag(twee)).toBeNull();
    // Een ja dat teruggedraaid wordt, was achteraf geen ja.
    expect(naTerugdraaien(keerJa(2), false)).toMatchObject({ ja: 1, nee: 1, reeks: -1, stand: "vragen" });
  });
});

describe("welke vragen de hub toont", () => {
  it("toont hoogstens vijf, de zekerste eerst", () => {
    const open = [
      { regel: "dubbel:dag-uur" as const, created_at: "2026-12-01" },
      ...Array.from({ length: 6 }, (_, i) => ({ regel: "dubbel:titel-dag" as const, created_at: `2026-12-0${i + 2}` })),
      { regel: "vervagen:te-doen-zonder-dag" as const, created_at: "2026-12-01" },
    ];
    const { tonen, rest } = kiesVragen(open);
    expect(tonen).toHaveLength(5);
    expect(tonen.every((rij) => rij.regel === "dubbel:titel-dag")).toBe(true);
    expect(tonen[0].created_at).toBe("2026-12-02");
    expect(rest).toBe(3);
  });

  it("kent enkel de eigen regels", () => {
    expect(isRegel("tempo:later")).toBe(true);
    expect(isRegel("wis:alles")).toBe(false);
    expect(isRegel("toString")).toBe(false);
    for (const [naam, regel] of Object.entries(REGELS)) {
      expect(naam).toMatch(/^[a-z]+:[a-z-]+$/);
      // Wat de hub zelf mag doen, moet ze zeker genoeg weten.
      if (regel.magVanzelf) expect(regel.zekerheid).toBeGreaterThanOrEqual(0.6);
    }
  });
});

describe("hoeveel dagen vooraf", () => {
  it("leest enkel de vier keuzes, en anders de avond ervoor", () => {
    expect(leesVooraf({ vooraf: 0 })).toBe(0);
    expect(leesVooraf({ vooraf: 3 })).toBe(3);
    expect(leesVooraf({ vooraf: 7 })).toBe(7);
    expect(leesVooraf({ vooraf: 2 })).toBe(1);
    expect(leesVooraf({ vooraf: "3" })).toBe(1);
    expect(leesVooraf(null)).toBe(1);
  });

  it("blijft staan bij een verbetering die er niets over zegt", () => {
    expect(metVooraf({ rijdt: "p1" }, { vooraf: 3, mee: ["zwemzak"] })).toEqual({ rijdt: "p1", vooraf: 3 });
    expect(metVooraf({}, { vooraf: 0 })).toEqual({ vooraf: 0 });
    expect(metVooraf({ rijdt: "p1" }, {})).toEqual({ rijdt: "p1" });
    expect(metVooraf({ vooraf: 7 }, { vooraf: 3 })).toEqual({ vooraf: 7 });
  });

  it("neemt ook de links en de afzender van een melding mee, en leest enkel veilige links", () => {
    const oud = { melding: "gimme.test", links: [{ tekst: "Brief", url: "https://gimme.test/b/1" }] };
    expect(metVooraf({}, oud)).toEqual(oud);
    expect(metVooraf({ links: [] }, oud)).toEqual({ links: [], melding: "gimme.test" });
    expect(leesLinks({ links: [{ tekst: " Brief  1 ", url: "https://gimme.test/b/1" }, { tekst: "x", url: "http://gimme.test/b/2" }, { tekst: "y", url: "javascript:alert(1)" }, { url: "https://gimme.test/b/3" }, { tekst: "z", url: "https://jan:pw@gimme.test/" }, 7] })).toEqual([
      { tekst: "Brief 1", url: "https://gimme.test/b/1" },
      { tekst: "gimme.test", url: "https://gimme.test/b/3" },
    ]);
    expect(leesLinks(null)).toEqual([]);
  });

  it("zet een ritme vroeger of pas op de dag zelf op Vandaag", () => {
    const volwassene = { id: "jan", naam: "Jan", soort: "volwassene" as const, kleur: "jan" as const, volgorde: 1, gebruiker_id: null };
    const ritme = (kenmerken: Record<string, unknown>) => rij({ id: "r", soort: "ritme", herhaling: "wekelijks", wanneer: "2026-12-20", draagt_soort: "persoon", draagt_persoon_id: "jan", kenmerken });
    const vanaf = (kenmerken: Record<string, unknown>, dag: string) => planSignalen([ritme(kenmerken)], [], [volwassene], [], dag).map((signaal) => signaal.tonen_vanaf);
    expect(vanaf({}, "2026-12-19")).toEqual(["2026-12-19"]);
    expect(vanaf({}, "2026-12-18")).toEqual([]);
    expect(vanaf({ vooraf: 3 }, "2026-12-17")).toEqual(["2026-12-17"]);
    expect(vanaf({ vooraf: 0 }, "2026-12-19")).toEqual([]);
    expect(vanaf({ vooraf: 0 }, "2026-12-20")).toEqual(["2026-12-20"]);
  });
});
