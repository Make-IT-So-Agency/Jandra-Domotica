import { describe, expect, it } from "vitest";

import { leesAbonnement, naPoging, rondeOp, stelMeldingOp, toestelnaam, toestelstand, uurInBelgie, type Meldregel } from "@/lib/gezin/meldingen";

const DAG = "2026-12-15";
const regel = (titel: string, dag: string): Meldregel => ({ titel, soort: "te_doen", dag });

describe("wanneer een melding vertrekt", () => {
  it("rekent het uur in België, zomer en winter", () => {
    expect(uurInBelgie(new Date("2026-12-15T06:30:00Z"))).toBe(7);
    expect(uurInBelgie(new Date("2026-07-15T05:30:00Z"))).toBe(7);
    expect(uurInBelgie(new Date("2026-12-15T23:30:00Z"))).toBe(0);
  });

  it("kent een venster 's ochtends en een 's avonds, en zwijgt daarbuiten", () => {
    expect([6, 7, 9, 10].map(rondeOp)).toEqual([null, "ochtend", "ochtend", null]);
    expect([18, 19, 21, 22].map(rondeOp)).toEqual([null, "avond", "avond", null]);
    expect(rondeOp(3)).toBeNull();
  });
});

describe("wat er in een melding staat", () => {
  it("zwijgt als er niets is", () => {
    expect(stelMeldingOp("ochtend", [], DAG)).toBeNull();
    expect(stelMeldingOp("ochtend", [regel("Zwemzak", "2026-12-16")], DAG)).toBeNull();
    expect(stelMeldingOp("avond", [regel("Batterijen", DAG)], DAG)).toBeNull();
  });

  it("noemt één ding bij naam", () => {
    expect(stelMeldingOp("avond", [regel("Zwemzak klaarzetten", "2026-12-16")], DAG)).toMatchObject({ titel: "Morgen: Zwemzak klaarzetten", aantal: 1, pad: "/gezin/vandaag" });
  });

  it("bundelt: 's ochtends alles van vandaag en wat te laat is, hoogstens drie titels", () => {
    const bericht = stelMeldingOp("ochtend", [regel("A", "2026-12-10"), regel("B", DAG), regel("C", DAG), regel("D", DAG), regel("E", DAG), regel("Morgen pas", "2026-12-16")], DAG);
    expect(bericht).toMatchObject({ titel: "Vandaag: 5 dingen", tekst: "A · B · C · en nog 2", aantal: 5 });
  });

  it("kort een lange titel in", () => {
    const bericht = stelMeldingOp("ochtend", [regel("x".repeat(200), DAG), regel("B", DAG)], DAG);
    expect(bericht!.tekst.length).toBeLessThan(80);
  });
});

describe("een toestel", () => {
  it("krijgt een naam uit wat de browser zegt", () => {
    expect(toestelnaam("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1")).toBe("iPhone · Safari");
    expect(toestelnaam("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36")).toBe("Android · Chrome");
    expect(toestelnaam("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0")).toBe("Mac · Edge");
    expect(toestelnaam("")).toBe("Toestel");
  });

  it("zegt of het nog werkt", () => {
    expect(toestelstand({ laatst_gelukt: null, mislukt_op_rij: 0 })).toBe("nieuw");
    expect(toestelstand({ laatst_gelukt: "2026-12-15T07:00:00Z", mislukt_op_rij: 0 })).toBe("werkt");
    expect(toestelstand({ laatst_gelukt: "2026-12-15T07:00:00Z", mislukt_op_rij: 2 })).toBe("hapert");
  });

  it("gaat weg als de meldingsdienst zegt dat het adres dood is, of na vijf mislukkingen", () => {
    expect(naPoging(201, 3)).toBe("gelukt");
    expect(naPoging(410, 0)).toBe("weg");
    expect(naPoging(404, 0)).toBe("weg");
    expect(naPoging(500, 0)).toBe("hapert");
    expect(naPoging(null, 3)).toBe("hapert");
    expect(naPoging(null, 4)).toBe("weg");
  });

  it("neemt enkel een abonnement aan dat klopt", () => {
    const goed = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } };
    expect(leesAbonnement(goed)).toEqual({ eindpunt: goed.endpoint, p256dh: goed.keys.p256dh, auth: goed.keys.auth });
    expect(leesAbonnement({ ...goed, endpoint: "https://web.push.apple.com/abc" })).not.toBeNull();
    expect(leesAbonnement({ ...goed, endpoint: "http://fcm.googleapis.com/x" })).toBeNull();
    expect(leesAbonnement({ ...goed, endpoint: "https://intern.voorbeeld.test/x" })).toBeNull();
    expect(leesAbonnement({ ...goed, endpoint: "https://fcm.googleapis.com.kwaad.test/x" })).toBeNull();
    expect(leesAbonnement({ ...goed, keys: { p256dh: "<script>", auth: goed.keys.auth } })).toBeNull();
    expect(leesAbonnement({ endpoint: goed.endpoint })).toBeNull();
    expect(leesAbonnement("x")).toBeNull();
  });
});

describe("antwoorden op de melding zelf", () => {
  const regel = (titel: string, signaal?: string): Meldregel => ({ titel, soort: "te_doen", dag: "2026-12-18", ...(signaal ? { signaal } : {}) });

  it("geeft het signaal mee als de melding over precies één signaal gaat", () => {
    expect(stelMeldingOp("ochtend", [regel("Zwemzak", "s1")], "2026-12-18")?.signaal).toBe("s1");
  });

  it("geeft geen signaal mee bij een bundel, of bij iets dat geen signaal is", () => {
    expect(stelMeldingOp("ochtend", [regel("Zwemzak", "s1"), regel("Keuring", "s2")], "2026-12-18")?.signaal).toBeUndefined();
    expect(stelMeldingOp("ochtend", [regel("Vraag van Sandra")], "2026-12-18")?.signaal).toBeUndefined();
  });
});
