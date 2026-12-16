import { describe, expect, it } from "vitest";

import {
  BEREIK_AGENDA,
  BEREIK_BEZET,
  afdrukVan,
  alsAfspraak,
  bezetOp,
  botstMet,
  gegevenBereik,
  hoortInAgenda,
  leesAfspraak,
  leesBezet,
  leesToestemming,
  planRonde,
  verschilMet,
  wordtKaart,
  zinVoorAgenda,
  type Agendaitem,
} from "@/lib/gezin/agenda";
import type { Kaart } from "@/lib/gezin/geheugen";

const VANDAAG = "2026-12-16";

function kaart(over: Partial<Kaart> = {}): Kaart {
  return {
    id: "k1",
    bron_id: "b1",
    soort: "gebeurtenis",
    titel: "Zwemmen Finn",
    tekst: "Zwemzak mee",
    taak_id: null,
    draagt_soort: null,
    draagt_persoon_id: null,
    wanneer: "2026-12-22",
    tijdstip: null,
    herhaling: null,
    zekerheid: "gezegd",
    staat: "actief",
    geldig_van: "2026-12-01",
    geldig_tot: null,
    opgevolgd_door: null,
    vervalt_op: null,
    citaat: null,
    created_at: "2026-12-01T10:00:00Z",
    ...over,
  } as Kaart;
}

describe("welke kaarten in de agenda komen", () => {
  it("neemt gebeurtenissen met een dag, dichtbij genoeg", () => {
    expect(hoortInAgenda(kaart(), VANDAAG)).toBe(true);
    expect(hoortInAgenda(kaart({ wanneer: "2026-12-10" }), VANDAAG)).toBe(true);
    expect(hoortInAgenda(kaart({ wanneer: "2026-12-01" }), VANDAAG)).toBe(false);
    expect(hoortInAgenda(kaart({ wanneer: "2028-06-01" }), VANDAAG)).toBe(false);
    expect(hoortInAgenda(kaart({ wanneer: null }), VANDAAG)).toBe(false);
  });

  it("laat weg wat te doen is, wat een weetje is, wat verbeterd of voorbij is", () => {
    expect(hoortInAgenda(kaart({ soort: "te_doen" }), VANDAAG)).toBe(false);
    expect(hoortInAgenda(kaart({ soort: "weetje" }), VANDAAG)).toBe(false);
    expect(hoortInAgenda(kaart({ opgevolgd_door: "k2" }), VANDAAG)).toBe(false);
    expect(hoortInAgenda(kaart({ staat: "te_bekijken" }), VANDAAG)).toBe(false);
    expect(hoortInAgenda(kaart({ geldig_tot: "2026-12-10" }), VANDAAG)).toBe(false);
  });

  it("neemt een ritme, ook als het lang geleden begon, maar geen dagelijks", () => {
    expect(hoortInAgenda(kaart({ soort: "ritme", herhaling: "wekelijks", wanneer: "2026-09-02" }), VANDAAG)).toBe(true);
    expect(hoortInAgenda(kaart({ soort: "ritme", herhaling: "dagelijks" }), VANDAAG)).toBe(false);
    expect(hoortInAgenda(kaart({ soort: "te_doen", herhaling: "wekelijks" }), VANDAAG)).toBe(false);
  });
});

describe("een kaart als afspraak", () => {
  it("maakt van een dag zonder uur een hele dag, met het einde de dag erna", () => {
    const afspraak = alsAfspraak(kaart({ wanneer: "2026-12-31" }), "Sandra", "https://hub/kaart/k1");
    expect(afspraak.start).toEqual({ date: "2026-12-31" });
    expect(afspraak.end).toEqual({ date: "2027-01-01" });
    expect(afspraak.summary).toBe("Zwemmen Finn");
    expect(afspraak.description).toBe("Zwemzak mee\n\nDraagt: Sandra\n\nhttps://hub/kaart/k1");
    expect(afspraak.recurrence).toBeUndefined();
    expect(afspraak.extendedProperties.private.jandraKaart).toBe("k1");
  });

  it("laat een afspraak met een uur een uur duren, ook over middernacht", () => {
    expect(alsAfspraak(kaart({ tijdstip: "16:30" }), "", "").end).toEqual({ dateTime: "2026-12-22T17:30:00", timeZone: "Europe/Brussels" });
    expect(alsAfspraak(kaart({ tijdstip: "23:30:00", wanneer: "2026-12-31" }), "", "")).toMatchObject({
      start: { dateTime: "2026-12-31T23:30:00", timeZone: "Europe/Brussels" },
      end: { dateTime: "2027-01-01T00:30:00", timeZone: "Europe/Brussels" },
    });
  });

  it("geeft een ritme een herhaling, met een einde als de kaart er een heeft", () => {
    expect(alsAfspraak(kaart({ soort: "ritme", herhaling: "tweewekelijks" }), "", "").recurrence).toEqual(["RRULE:FREQ=WEEKLY;INTERVAL=2"]);
    expect(alsAfspraak(kaart({ soort: "ritme", herhaling: "jaarlijks", geldig_tot: "2027-06-30" }), "", "").recurrence).toEqual(["RRULE:FREQ=YEARLY;UNTIL=20270630"]);
    expect(alsAfspraak(kaart({ soort: "ritme", herhaling: "wekelijks", tijdstip: "18:00", geldig_tot: "2027-06-30" }), "", "").recurrence).toEqual(["RRULE:FREQ=WEEKLY;UNTIL=20270630T225959Z"]);
  });

  it("geeft dezelfde afdruk voor dezelfde inhoud, en een andere zodra iets wijzigt", () => {
    const een = afdrukVan(alsAfspraak(kaart(), "Jan", "x"));
    expect(afdrukVan(alsAfspraak(kaart({ id: "k9" }), "Jan", "x"))).toBe(een);
    expect(afdrukVan(alsAfspraak(kaart({ tijdstip: "17:00" }), "Jan", "x"))).not.toBe(een);
    expect(afdrukVan(alsAfspraak(kaart(), "Sandra", "x"))).not.toBe(een);
    expect(afdrukVan(alsAfspraak(kaart(), "Jan", "x", ""))).toBe(een);
    expect(afdrukVan(alsAfspraak(kaart(), "Jan", "x", "Jan rijdt"))).not.toBe(een);
    expect(alsAfspraak(kaart(), "Jan", "x", "Jan rijdt · mee: zwemzak").description).toContain("Jan rijdt · mee: zwemzak");
  });
});

describe("wat een ronde moet doen", () => {
  const afspraak = (id: string, over: Partial<Kaart> = {}) => ({ kaartId: id, afspraak: alsAfspraak(kaart({ id, ...over }), "", "") });
  const item = (id: string, over: Partial<Kaart> = {}): Agendaitem => ({ kaart_id: id, event_id: `e-${id}`, afdruk: afdrukVan(afspraak(id, over).afspraak) });

  it("maakt wat ontbreekt, wijzigt wat veranderde, wist wat weg moet, en laat de rest", () => {
    const { stappen, rest } = planRonde([afspraak("nieuw"), afspraak("zelfde"), afspraak("anders", { tijdstip: "10:00" })], [item("zelfde"), item("anders"), item("weg")], new Map());
    expect(stappen.map((stap) => `${stap.wat} ${stap.kaartId}`)).toEqual(["wis weg", "wijzig anders", "maak nieuw"]);
    expect(rest).toBe(0);
  });

  it("houdt bij een verbeterde kaart dezelfde afspraak in Google", () => {
    const { stappen } = planRonde([afspraak("k2", { tijdstip: "17:00" })], [item("k1")], new Map([["k1", "k2"]]));
    expect(stappen).toHaveLength(1);
    expect(stappen[0]).toMatchObject({ wat: "wijzig", kaartId: "k2", eventId: "e-k1", vanKaartId: "k1" });
  });

  it("doet niets als alles al klopt, en nooit meer dan het plafond", () => {
    expect(planRonde([afspraak("a")], [item("a")], new Map()).stappen).toEqual([]);
    const veel = Array.from({ length: 10 }, (_, i) => afspraak(`k${i}`));
    const { stappen, rest } = planRonde(veel, [], new Map(), 4);
    expect(stappen).toHaveLength(4);
    expect(rest).toBe(6);
  });
});

describe("wanneer iemand bezet is", () => {
  const antwoord = {
    calendars: {
      primary: { busy: [{ start: "2026-12-22T13:00:00Z", end: "2026-12-22T14:30:00Z" }, { start: "rommel", end: "2026-12-22T14:30:00Z" }] },
      werk: { busy: [{ start: "2026-12-22T23:00:00Z", end: "2026-12-23T23:00:00Z" }, { start: "2026-12-21T08:00:00Z", end: "2026-12-21T09:00:00Z" }] },
    },
  };

  it("leest enkel begin en einde, in volgorde", () => {
    const bezet = leesBezet(antwoord);
    expect(bezet).toHaveLength(3);
    expect(bezet[0].van).toBe("2026-12-21T08:00:00Z");
    expect(leesBezet(null)).toEqual([]);
    expect(leesBezet({ calendars: { primary: { errors: [{ reason: "notFound" }] } } })).toEqual([]);
  });

  it("toont de blokken van een dag in Belgische tijd", () => {
    const bezet = leesBezet(antwoord);
    expect(bezetOp(bezet, "2026-12-21")).toEqual(["09:00–10:00"]);
    expect(bezetOp(bezet, "2026-12-22")).toEqual(["14:00–15:30"]);
    expect(bezetOp(bezet, "2026-12-23")).toEqual(["de hele dag"]);
    expect(bezetOp(bezet, "2026-12-24")).toEqual([]);
  });

  it("ziet of een afspraak met een uur in een blok valt", () => {
    const bezet = leesBezet(antwoord);
    expect(botstMet(bezet, "2026-12-22", "14:30")).toBe(true);
    expect(botstMet(bezet, "2026-12-22", "15:30")).toBe(false);
    expect(botstMet(bezet, "2026-12-22", null)).toBe(false);
    expect(botstMet(bezet, "2026-12-23", "09:00")).toBe(true);
  });
});

describe("de toestemming", () => {
  it("leest ze enkel als ze volledig is", () => {
    expect(leesToestemming(JSON.stringify({ vernieuw: "1//een-lange-waarde" }))).toEqual({ vernieuw: "1//een-lange-waarde" });
    expect(leesToestemming(JSON.stringify({ vernieuw: "kort" }))).toBeNull();
    expect(leesToestemming("geen json")).toBeNull();
    expect(leesToestemming(null)).toBeNull();
  });

  it("ziet wat iemand op het scherm van Google echt toeliet", () => {
    expect(gegevenBereik(`openid ${BEREIK_AGENDA} ${BEREIK_BEZET}`)).toEqual({ agenda: true, bezet: true });
    expect(gegevenBereik(BEREIK_AGENDA)).toEqual({ agenda: true, bezet: false });
    expect(gegevenBereik(undefined)).toEqual({ agenda: false, bezet: false });
  });
});

describe("de terugweg uit Google", () => {
  const ruw = (over: Record<string, unknown> = {}) => ({ id: "ev1", etag: '"1"', status: "confirmed", summary: "  Tandarts   Noé ", start: { dateTime: "2027-01-14T16:00:00Z" }, ...over });

  it("leest titel, dag en uur, omgerekend naar België", () => {
    expect(leesAfspraak(ruw())).toMatchObject({ id: "ev1", etag: '"1"', weg: false, titel: "Tandarts Noé", wanneer: "2027-01-14", tijdstip: "17:00", kaartId: null, reeks: false, deel: false });
    expect(leesAfspraak(ruw({ start: { dateTime: "2027-07-01T23:30:00+02:00" } }))).toMatchObject({ wanneer: "2027-07-01", tijdstip: "23:30" });
    expect(leesAfspraak(ruw({ start: { dateTime: "2027-01-14T17:00:00", timeZone: "Europe/Brussels" } }))).toMatchObject({ wanneer: "2027-01-14", tijdstip: "17:00" });
    expect(leesAfspraak(ruw({ start: { date: "2027-03-12" } }))).toMatchObject({ wanneer: "2027-03-12", tijdstip: null });
  });

  it("herkent wat gewist is, wat terugkomt en wat van de hub komt", () => {
    expect(leesAfspraak({ id: "ev2", status: "cancelled" })).toMatchObject({ weg: true, titel: "", wanneer: null });
    expect(leesAfspraak(ruw({ recurrence: ["RRULE:FREQ=WEEKLY"] }))?.reeks).toBe(true);
    expect(leesAfspraak(ruw({ recurringEventId: "ev0" }))?.deel).toBe(true);
    expect(leesAfspraak(ruw({ extendedProperties: { private: { jandraKaart: "5d4f8692-a53f-4c73-9631-9c25b32b3a41" } } }))?.kaartId).toBe("5d4f8692-a53f-4c73-9631-9c25b32b3a41");
    expect(leesAfspraak(ruw({ extendedProperties: { private: { jandraKaart: "wis alles" } } }))?.kaartId).toBeNull();
    expect(leesAfspraak(null)).toBeNull();
    expect(leesAfspraak({ summary: "zonder nummer" })).toBeNull();
  });

  it("ziet enkel een verschil in titel, dag of uur", () => {
    const gelezen = leesAfspraak(ruw())!;
    expect(verschilMet({ titel: "Tandarts  Noé", wanneer: "2027-01-14", tijdstip: "17:00:00" }, gelezen)).toBeNull();
    expect(verschilMet({ titel: "Tandarts Noé", wanneer: "2027-01-14", tijdstip: "16:30:00" }, gelezen)).toEqual({ titel: "Tandarts Noé", wanneer: "2027-01-14", tijdstip: "17:00" });
    expect(verschilMet({ titel: "Tandarts", wanneer: "2027-01-14", tijdstip: "17:00" }, gelezen)?.titel).toBe("Tandarts Noé");
    expect(verschilMet({ titel: "Tandarts Noé", wanneer: "2027-01-14", tijdstip: null }, gelezen)?.tijdstip).toBe("17:00");
    // Zonder titel of zonder dag valt er niets over te nemen.
    expect(verschilMet({ titel: "Tandarts Noé", wanneer: "2027-01-14", tijdstip: "17:00" }, leesAfspraak(ruw({ summary: "" }))!)).toBeNull();
    expect(verschilMet({ titel: "Tandarts Noé", wanneer: "2027-01-14", tijdstip: "17:00" }, leesAfspraak({ id: "ev1", status: "cancelled" })!)).toBeNull();
  });

  it("maakt enkel een kaart van één afspraak met een titel en een dag", () => {
    expect(wordtKaart(leesAfspraak(ruw())!)).toBe(true);
    expect(wordtKaart(leesAfspraak(ruw({ summary: " " }))!)).toBe(false);
    expect(wordtKaart(leesAfspraak(ruw({ recurrence: ["RRULE:FREQ=WEEKLY"] }))!)).toBe(false);
    expect(wordtKaart(leesAfspraak(ruw({ recurringEventId: "ev0" }))!)).toBe(false);
    expect(wordtKaart(leesAfspraak(ruw({ start: {} }))!)).toBe(false);
    expect(wordtKaart(leesAfspraak({ id: "ev2", status: "cancelled" })!)).toBe(false);
  });

  it("zegt in de bron waar het vandaan komt", () => {
    expect(zinVoorAgenda("nieuw", { titel: "Kapper", wanneer: "2027-01-20", tijdstip: "09:00" })).toBe("In Google Agenda gezet: Kapper, 2027-01-20 om 09:00.");
    expect(zinVoorAgenda("gewijzigd", { titel: "Schoolreis", wanneer: "2027-03-13", tijdstip: null })).toBe("In Google Agenda gewijzigd: Schoolreis, 2027-03-13.");
  });
});
