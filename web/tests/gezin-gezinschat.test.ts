import { describe, expect, it } from "vitest";

import type { Persoon } from "@/lib/gezin/afspraak";
import type { Kaart } from "@/lib/gezin/geheugen";
import { aangesproken, beginpunten, begintekst, gesprekstekst, leesBeginpunten, leesVraagAan, vraagstand, vraagzin, type Vraag } from "@/lib/gezin/gezinschat";
import { extraRegels, stelMeldingOp } from "@/lib/gezin/meldingen";
import { weekbeeld } from "@/lib/gezin/week";

const PERSONEN: Persoon[] = [
  { id: "jan", naam: "Jan", soort: "volwassene", kleur: "jan", volgorde: 1, gebruiker_id: "g1" },
  { id: "sandra", naam: "Sandra", soort: "volwassene", kleur: "sandra", volgorde: 2, gebruiker_id: "g2" },
  { id: "finn", naam: "Finn", soort: "kind", kleur: null, volgorde: 3, gebruiker_id: null },
];
const kaart = (velden: Partial<Kaart>): Kaart => ({
  id: "k", bron_id: "b", soort: "gebeurtenis", titel: "Iets", tekst: "", taak_id: null, draagt_soort: null, draagt_persoon_id: null, wanneer: null, tijdstip: null,
  herhaling: null, zekerheid: "gezegd", staat: "actief", geldig_van: "2026-12-01", geldig_tot: null, opgevolgd_door: null, vervalt_op: null, citaat: null, created_at: "2026-12-01T08:00:00Z", ...velden,
});
const vraag = (velden: Partial<Vraag>): Vraag => ({
  id: "v", van_persoon_id: "jan", aan_persoon_id: "sandra", tekst: "of je dinsdag Finn brengt", antwoord: null, beantwoord_op: null, later_tot: null, gezien_op: null, gemeld_op: null, created_at: "2026-12-14T09:00:00Z", ...velden,
});

describe("de gezinschat", () => {
  it("weet wanneer de hub aangesproken is", () => {
    for (const zin of ["hub, wanneer is het zwemmen?", "Hub wat denk jij", "wat staat er morgen, hub?", "@hub help eens"]) expect(aangesproken(zin, "hub")).toBe(true);
    for (const zin of ["ik breng Finn", "de hubcap is stuk", "in de clubhub", "Hubert komt eten"]) expect(aangesproken(zin, "hub")).toBe(false);
  });

  it("maakt van het gesprek één tekst, met bij elke regel wie het zei", () => {
    expect(
      gesprekstekst(
        [
          { persoon_id: "jan", tekst: "Ik breng Finn dinsdag " },
          { persoon_id: "sandra", tekst: "Goed, dan doe ik woensdag" },
          { persoon_id: "sandra", tekst: "  " },
        ],
        PERSONEN,
      ),
    ).toBe("Jan: Ik breng Finn dinsdag\nSandra: Goed, dan doe ik woensdag");
  });

  it("begint over wat niemand draagt en over wat botst, de dichtste dag eerst", () => {
    const dagen = weekbeeld(
      [
        kaart({ id: "zwemzak", soort: "te_doen", titel: "Zwemzak klaarzetten", wanneer: "2026-12-16" }),
        kaart({ id: "tandarts", titel: "Tandarts Finn", wanneer: "2026-12-17", tijdstip: "16:00", draagt_soort: "persoon", draagt_persoon_id: "jan" }),
        kaart({ id: "overleg", titel: "Oudercontact", wanneer: "2026-12-17", tijdstip: "16:30", draagt_soort: "persoon", draagt_persoon_id: "jan" }),
        kaart({ id: "voetbal", titel: "Voetbal", wanneer: "2026-12-17", tijdstip: "18:30", draagt_soort: "persoon", draagt_persoon_id: "jan" }),
        kaart({ id: "samen", titel: "Etentje", wanneer: "2026-12-17", tijdstip: "16:15", draagt_soort: "samen" }),
      ],
      "2026-12-15",
      [],
      PERSONEN,
    );
    const punten = beginpunten(dagen, new Set());
    expect(punten.map((punt) => [punt.soort, punt.kaart_id, punt.met_id])).toEqual([
      ["niemand", "zwemzak", null],
      ["botst", "tandarts", "overleg"],
    ]);
    expect(begintekst(punten, "2026-12-15")).toBe(
      "Wie neemt “Zwemzak klaarzetten” (morgen)? Dat draagt nog niemand.\n“Tandarts Finn” en “Oudercontact” vallen donderdag vlak na elkaar, allebei bij Jan. Lukt dat, of neemt iemand er één over?",
    );
  });

  it("vraagt hetzelfde geen twee keer, en hoogstens drie punten per keer", () => {
    const kaarten = ["a", "b", "c", "d"].map((id) => kaart({ id, titel: id, soort: "te_doen", wanneer: "2026-12-16" }));
    const dagen = weekbeeld(kaarten, "2026-12-15", [], PERSONEN);
    expect(beginpunten(dagen, new Set())).toHaveLength(3);
    expect(beginpunten(dagen, new Set(["a:2026-12-16", "b:2026-12-16", "c:2026-12-16"])).map((punt) => punt.kaart_id)).toEqual(["d"]);
    expect(beginpunten(dagen, new Set(kaarten.map((rij) => `${rij.id}:2026-12-16`)))).toEqual([]);
  });

  it("leest uit een eerdere regel van de hub enkel geldige punten", () => {
    expect(leesBeginpunten({ punten: [{ kaart_id: "a", dag: "2026-12-16", soort: "niemand" }, { kaart_id: 3 }, "x"] })).toHaveLength(1);
    expect(leesBeginpunten({ kaarten: [] })).toEqual([]);
    expect(leesBeginpunten(null)).toEqual([]);
  });
});

describe("een vraag aan de ander", () => {
  it("herkent “vraag Sandra of ze…” en niets anders", () => {
    expect(leesVraagAan("Vraag Sandra of ze dinsdag Finn naar het zwemmen brengt", PERSONEN, "jan")).toEqual({ aan: PERSONEN[1], tekst: "of je dinsdag Finn naar het zwemmen brengt" });
    expect(leesVraagAan("hub, vraag eens aan sandra wanneer de keuring is", PERSONEN, "jan")?.tekst).toBe("wanneer de keuring is");
    expect(leesVraagAan("vraag Sandra wanneer zij thuis is", PERSONEN, "jan")?.tekst).toBe("wanneer je thuis is");
    // Niet aan jezelf, niet aan een kind, niet aan een onbekende, en niet midden in een zin.
    expect(leesVraagAan("vraag Jan of hij komt", PERSONEN, "jan")).toBeNull();
    expect(leesVraagAan("vraag Finn of hij zijn zwemzak heeft", PERSONEN, "jan")).toBeNull();
    expect(leesVraagAan("vraag oma of ze komt", PERSONEN, "jan")).toBeNull();
    expect(leesVraagAan("Ik had een vraag: Sandra of ik?", PERSONEN, "jan")).toBeNull();
    expect(leesVraagAan("de school vraagt Sandra of ze komt helpen", PERSONEN, "jan")).toBeNull();
  });

  it("toont de vraag aan wie ze kreeg tot er een antwoord is, en “later” tot morgen", () => {
    expect(vraagstand(vraag({}), "sandra", "2026-12-14")).toBe("open");
    expect(vraagstand(vraag({ later_tot: "2026-12-15" }), "sandra", "2026-12-14")).toBe("later");
    expect(vraagstand(vraag({ later_tot: "2026-12-15" }), "sandra", "2026-12-15")).toBe("open");
    expect(vraagstand(vraag({ antwoord: "ja", beantwoord_op: "2026-12-14T10:00:00Z" }), "sandra", "2026-12-14")).toBe("weg");
  });

  it("geeft de vrager na twee dagen een seintje, en het antwoord tot hij het zag", () => {
    expect(vraagstand(vraag({}), "jan", "2026-12-15")).toBe("wacht");
    expect(vraagstand(vraag({}), "jan", "2026-12-16")).toBe("seintje");
    expect(vraagstand(vraag({ antwoord: "nee", beantwoord_op: "2026-12-14T10:00:00Z" }), "jan", "2026-12-20")).toBe("beantwoord");
    expect(vraagstand(vraag({ antwoord: "nee", beantwoord_op: "2026-12-14T10:00:00Z", gezien_op: "2026-12-14T11:00:00Z" }), "jan", "2026-12-20")).toBe("weg");
    expect(vraagstand(vraag({}), "finn", "2026-12-20")).toBe("weg");
  });

  it("gaat mee in de gebundelde melding, 's ochtends en 's avonds", () => {
    const zin = vraagzin(vraag({}), "Jan");
    expect(zin).toBe("Jan vraagt: of je dinsdag Finn brengt");
    expect(stelMeldingOp("ochtend", extraRegels([zin], 0, "2026-12-15"), "2026-12-15")?.titel).toBe(`Vandaag: ${zin}`);
    const avond = stelMeldingOp("avond", extraRegels([zin], 2, "2026-12-16"), "2026-12-15");
    expect(avond?.aantal).toBe(2);
    expect(avond?.tekst).toContain("2 nieuwe berichten in de gezinschat");
    expect(extraRegels([], 0, "2026-12-15")).toEqual([]);
  });
});
