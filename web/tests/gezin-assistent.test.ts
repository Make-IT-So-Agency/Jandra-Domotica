import { describe, expect, it } from "vitest";

import type { Persoon } from "@/lib/gezin/afspraak";
import { genoemd, hernoem, leesAssistentnaam, maakHub, naWissel, naamfout, noem, passend, spreektAan, zoekAanzet } from "@/lib/gezin/assistent";

const PERSONEN = [{ id: "j", naam: "Jan", soort: "volwassene" }, { id: "s", naam: "Sandra", soort: "volwassene" }] as Persoon[];
const BERT = maakHub("Bert");
const HUB = maakHub(null);

describe("de naam van de assistent", () => {
  it("is één woord van letters, met een hoofdletter", () => {
    expect(leesAssistentnaam(" bert ")).toBe("Bert");
    expect(leesAssistentnaam("Jean-Luc")).toBe("Jean-Luc");
    expect(leesAssistentnaam("Bert de butler")).toBeNull();
    expect(leesAssistentnaam("B")).toBeNull();
    expect(leesAssistentnaam("R2D2")).toBeNull();
    expect(leesAssistentnaam("x".repeat(21))).toBeNull();
  });

  it("mag geen gezinslid zijn en geen woord dat de app al gebruikt", () => {
    expect(naamfout("sandra", PERSONEN)).toContain("al iemand van het gezin");
    expect(naamfout("Hub", PERSONEN)).not.toBeNull();
    expect(naamfout("Samen", PERSONEN)).not.toBeNull();
    expect(naamfout("Bert", PERSONEN)).toBeNull();
  });

  it("heet zonder naam de hub, met een naam zonder lidwoord", () => {
    expect(HUB).toMatchObject({ de: "de hub", De: "De hub", roep: "hub" });
    expect(BERT).toMatchObject({ de: "Bert", De: "Bert", roep: "Bert" });
  });
});

describe("een zin die de hub zegt", () => {
  it("krijgt de gekozen naam, aan het begin en midden in de zin", () => {
    expect(noem("De hub leest het. Wat de hub onthield, blijft.", BERT)).toBe("Bert leest het. Wat Bert onthield, blijft.");
    expect(noem("Zeg “hub, …” om iets te vragen.", BERT)).toBe("Zeg “Bert, …” om iets te vragen.");
  });

  it("blijft zoals hij is zonder gekozen naam, en raakt andere woorden niet", () => {
    expect(noem("De hub leest het.", HUB)).toBe("De hub leest het.");
    expect(noem("De hubkap en de gezinshub.", BERT)).toBe("De hubkap en de gezinshub.");
  });
});

describe("de assistent aanspreken", () => {
  it("werkt met de naam, met en zonder apenstaartje, hoofdletters tellen niet", () => {
    expect(spreektAan("Bert, wat eten we?", "Bert")).toBe(true);
    expect(spreektAan("wat denk je, @bert?", "Bert")).toBe(true);
    expect(spreektAan("Dat zei Berta ook", "Bert")).toBe(false);
  });

  it("werkt niet meer met hub zodra er een naam is", () => {
    expect(spreektAan("hub, wat eten we?", BERT.roep)).toBe(false);
    expect(spreektAan("hub, wat eten we?", HUB.roep)).toBe(true);
  });
});

describe("iemand noemen met een apenstaartje", () => {
  it("herkent wie genoemd is, enkel met het apenstaartje", () => {
    expect(genoemd("@Sandra kan jij dinsdag?", ["Sandra", "Jan"])).toEqual(["Sandra"]);
    expect(genoemd("Sandra kan dinsdag", ["Sandra"])).toEqual([]);
    expect(genoemd("mail naar jan@sandra.be", ["Sandra"])).toEqual([]);
  });

  it("toont de lijst na een apenstaartje aan het begin van een woord", () => {
    expect(zoekAanzet("Hallo @Sa", 9)).toEqual({ vanaf: 6, begin: "Sa" });
    expect(zoekAanzet("@", 1)).toEqual({ vanaf: 0, begin: "" });
    expect(zoekAanzet("jan@voorbeeld", 13)).toBeNull();
    expect(zoekAanzet("Hallo @Sandra dag", 17)).toBeNull();
  });

  it("kiest de namen die passen bij wat getypt is", () => {
    expect(passend(["Bert", "Sandra"], "s")).toEqual(["Sandra"]);
    expect(passend(["Bert", "Sandra"], "")).toEqual(["Bert", "Sandra"]);
  });
});

describe("een tekst van vroeger", () => {
  it("krijgt de naam van nu waar hub stond, ook als aanspreking", () => {
    expect(hernoem("hub, wanneer is het zwemmen?", BERT)).toBe("Bert, wanneer is het zwemmen?");
    expect(hernoem("Jan: Ja, hub, noteer dat\nSandra: @hub en dinsdag?", BERT)).toBe("Jan: Ja, Bert, noteer dat\nSandra: @Bert en dinsdag?");
    expect(hernoem("Dat weet de hub al.", BERT)).toBe("Dat weet Bert al.");
  });

  it("laat een ander soort hub en langere woorden met rust", () => {
    expect(hernoem("De USB-hub is stuk en Hubert komt eten.", BERT)).toBe("De USB-hub is stuk en Hubert komt eten.");
  });

  it("neemt na een tweede wissel ook de vorige naam mee, maar enkel als aanspreking", () => {
    const max = maakHub("Max", ["Bert"]);
    expect(hernoem("Bert, wat eten we?", max)).toBe("Max, wat eten we?");
    expect(hernoem("Sandra: @Bert help eens", max)).toBe("Sandra: @Max help eens");
    expect(hernoem("wat denk je, Bert?", max)).toBe("wat denk je, Max?");
    expect(hernoem("Nonkel Bert komt zaterdag en Bert brengt taart.", max)).toBe("Nonkel Bert komt zaterdag en Bert brengt taart.");
  });

  it("gaat terug naar hub als de naam weer weg is", () => {
    expect(hernoem("Bert, wat eten we?", maakHub(null, ["Bert"]))).toBe("hub, wat eten we?");
    expect(hernoem("hub, wat eten we?", maakHub(null, ["Bert"]))).toBe("hub, wat eten we?");
  });

  it("houdt bij hoe hij vroeger heette, zonder de naam van nu", () => {
    expect(naWissel([], null, "Bert")).toEqual([]);
    expect(naWissel([], "Bert", "Max")).toEqual(["Bert"]);
    expect(naWissel(["Bert"], "Max", "Bert")).toEqual(["Max"]);
    expect(maakHub("Bert", ["Bert", "Max"]).vroeger).toEqual(["Max"]);
  });
});
