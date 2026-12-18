import "server-only";

import { db } from "@/lib/supabase";

import { vandaag, type Persoon } from "./afspraak";
import { leesHub } from "./assistent-opslag";
import { GEHEUGEN, type Kaart } from "./geheugen";
import { bewaarHubregel } from "./gezinschat-opslag";
import { herinnerdag, leesHubwerk, metHubwerk, uurMinuutInBelgie, type Hubwerk } from "./hubwerk";
import { bezorg, leesInstellingen } from "./meldingen-opslag";
import { lijstPersonen } from "./opslag";

/**
 * Het werk dat de assistent zelf draagt, het deel met de databank. Hij
 * herinnert, en meldt wanneer er nieuws is over iets dat hij opvolgt.
 * Opzoeken vraagt de AI-dienst en staat daarom bij het verwerken.
 */

export interface Hubkaart {
  kaart: Kaart;
  hubwerk: Hubwerk;
  /** Enkel voor wie ze ingaf: dan komt er niets van in het gezinsgesprek. */
  prive: boolean;
  eigenaar: string | null;
}

/** De kaarten die de assistent nu draagt en nog niet afwerkte. */
export async function lijstHubkaarten(): Promise<Hubkaart[]> {
  const { data, error } = await db()
    .from("gezin_kaarten")
    .select("*, bron:gezin_bronnen!inner(van_persoon_id, zichtbaar)")
    .eq("draagt_soort", "hub")
    .eq("staat", "actief")
    .is("opgevolgd_door", null)
    .limit(500);
  if (error) throw new Error(`De kaarten van de assistent lezen mislukt: ${error.message}`);
  type Bron = { van_persoon_id: string | null; zichtbaar: string };
  const uit: Hubkaart[] = [];
  for (const { bron, ...kaart } of (data ?? []) as unknown as (Kaart & { bron: Bron | Bron[] })[]) {
    const van = Array.isArray(bron) ? bron[0] : bron;
    const hubwerk = leesHubwerk(kaart.kenmerken);
    if (hubwerk && hubwerk.staat === "open") uit.push({ kaart, hubwerk, prive: van.zichtbaar === "eigenaar", eigenaar: van.van_persoon_id });
  }
  return uit;
}

export async function zoekHubkaart(id: string): Promise<Hubkaart | null> {
  return (await lijstHubkaarten()).find((rij) => rij.kaart.id === id) ?? null;
}

/**
 * Schrijft de nieuwe stand van het werk op de kaart, maar enkel als ze nog
 * staat zoals verwacht. Zo neemt van twee rondes die tegelijk lopen maar één
 * het werk, en vertrekt er geen dubbele melding.
 */
export async function neemHubwerk(kaart: Kaart, was: Hubwerk, wordt: Hubwerk): Promise<boolean> {
  let vraag = db()
    .from("gezin_kaarten")
    .update({ kenmerken: metHubwerk(kaart.kenmerken, wordt) })
    .eq("id", kaart.id)
    .eq("draagt_soort", "hub")
    .is("opgevolgd_door", null)
    .eq("kenmerken->hub->>staat", "open");
  vraag = was.laatst ? vraag.eq("kenmerken->hub->>laatst", was.laatst) : vraag.is("kenmerken->hub->>laatst", null);
  const { data, error } = await vraag.select("id");
  if (error) throw new Error(`Het werk van de assistent bijhouden mislukt: ${error.message}`);
  return (data ?? []).length > 0;
}

const kaartpad = (id: string) => `${GEHEUGEN}/kaart/${id}`;

async function stuur(persoon: Persoon, titel: string, tekst: string, kaartId: string): Promise<void> {
  const instellingen = await leesInstellingen(persoon.id);
  await bezorg(persoon, { titel, tekst, aantal: 0, zonderTeller: true, pad: kaartpad(kaartId), merk: `hub-${kaartId}` }, instellingen.mail);
}

/**
 * De herinneringen die nu moeten vertrekken. Loopt om de vijf minuten. Wie
 * erom vroeg, krijgt ze op zijn toestel (of per mail als dat niet lukt), ook
 * tijdens de stille uren: het uur staat op de kaart en is zo gekozen. Is de
 * kaart van het gezin, dan staat de herinnering ook in het gesprek.
 */
export async function stuurHerinneringen(nu: Date = new Date()): Promise<number> {
  const kaarten = (await lijstHubkaarten()).filter((rij) => rij.hubwerk.werk === "herinneren");
  if (kaarten.length === 0) return 0;
  const dag = vandaag(nu);
  const uur = uurMinuutInBelgie(nu);
  const [personen, hub] = await Promise.all([lijstPersonen(), leesHub()]);
  let verstuurd = 0;
  for (const { kaart, hubwerk, prive } of kaarten) {
    if (!herinnerdag(kaart, hubwerk, dag, uur)) continue;
    const voor = personen.find((persoon) => persoon.id === hubwerk.voor && persoon.soort === "volwassene");
    try {
      // Eerst nemen, dan versturen: liever een herinnering die één keer te weinig komt dan elke vijf minuten opnieuw.
      const wordt: Hubwerk = kaart.herhaling ? { ...hubwerk, laatst: dag } : { ...hubwerk, staat: "klaar" };
      if (!(await neemHubwerk(kaart, hubwerk, wordt))) continue;
      if (!voor) continue;
      const door = hubwerk.door !== hubwerk.voor ? personen.find((persoon) => persoon.id === hubwerk.door)?.naam : null;
      const wanneer = kaart.tijdstip ? `Vandaag om ${kaart.tijdstip.slice(0, 5)}` : "Vandaag";
      await stuur(voor, `Herinnering: ${kaart.titel}`.slice(0, 120), `${wanneer}. ${hub.De} herinnert je hieraan${door ? `, op vraag van ${door}` : ""}.`, kaart.id).catch((fout) =>
        console.error("Gezin: een herinnering bezorgen mislukt:", fout instanceof Error ? fout.message : fout),
      );
      if (!prive) await bewaarHubregel({ soort: "antwoord", tekst: `Herinnering voor ${voor.naam}: “${kaart.titel}”${kaart.tijdstip ? `, om ${kaart.tijdstip.slice(0, 5)}` : ""}.`, gegevens: {}, bronId: null });
      verstuurd += 1;
    } catch (fout) {
      console.error("Gezin: een herinnering versturen mislukt:", fout instanceof Error ? fout.message : fout);
    }
  }
  return verstuurd;
}

/**
 * Er kwam nieuws binnen over iets dat de assistent opvolgt. Hij meldt het aan
 * wie erom vroeg en werkt de kaart af. Komt het nieuws uit iets dat enkel
 * voor één persoon is, dan hoort enkel die persoon ervan; vroeg iemand anders
 * erom, dan blijft de kaart gewoon open staan.
 */
export async function meldOpgevolgd(ids: string[], bron: { gedeeld: boolean; eigenaar: string | null; soort: "mail" | "bericht" }): Promise<void> {
  if (ids.length === 0) return;
  try {
    const [kaarten, personen, hub] = await Promise.all([lijstHubkaarten(), lijstPersonen(), leesHub()]);
    for (const { kaart, hubwerk } of kaarten.filter((rij) => ids.includes(rij.kaart.id) && rij.hubwerk.werk === "opvolgen")) {
      if (!bron.gedeeld && bron.eigenaar !== hubwerk.voor) continue;
      if (!(await neemHubwerk(kaart, hubwerk, { ...hubwerk, staat: "klaar" }))) continue;
      const waar = bron.soort === "mail" ? "in een mail die net binnenkwam" : "in wat net gezegd is";
      if (bron.gedeeld) await bewaarHubregel({ soort: "antwoord", tekst: `Er is nieuws over “${kaart.titel}”, ${waar}. Daarmee is dit opgevolgd.`, gegevens: {}, bronId: null });
      const voor = personen.find((persoon) => persoon.id === hubwerk.voor && persoon.soort === "volwassene");
      if (voor) await stuur(voor, `Nieuws over: ${kaart.titel}`.slice(0, 120), `${hub.De} volgde dit voor je op. Het staat ${waar}.`, kaart.id);
    }
  } catch (fout) {
    console.error("Gezin: melden wat opgevolgd is mislukt:", fout instanceof Error ? fout.message : fout);
  }
}
