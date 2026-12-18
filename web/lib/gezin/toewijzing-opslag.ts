import "server-only";

import { magWeigeren, veldenVan } from "./aanpassen";
import { vandaag, type Persoon } from "./afspraak";
import { leesKaartformulier, type Kaart } from "./geheugen";
import { dingenVanKaart, verbeterKaart, zoekNieuwsteKaart } from "./geheugen-opslag";
import { bewaarGegevens, bewaarHubregel, zoekHubregel } from "./gezinschat-opslag";
import { metHubwerk, type Hubwerk } from "./hubwerk";
import { meldMeteen } from "./meteen-opslag";
import { meldtekst, type Toewijskeuze } from "./meteen";
import { lijstPersonen, lijstTaken } from "./opslag";
import { zetSignalenKlaar } from "./signalen-opslag";

/**
 * Schrijft een nieuwe versie van een kaart waarin enkel deze velden anders
 * zijn. Al de rest blijft zoals het was. Geeft de nieuwe kaart terug.
 */
export async function pasKaartAan(persoon: Persoon, kaart: Kaart, wijziging: Record<string, string>, reden: string, hubwerk?: Hubwerk): Promise<string> {
  const [personen, taken, dingen] = await Promise.all([lijstPersonen(), lijstTaken(), dingenVanKaart(persoon.id, kaart.id)]);
  const velden = { ...veldenVan(kaart, dingen.map((ding) => ding.naam), personen), ...wijziging };
  const gelezen = leesKaartformulier((naam) => velden[naam] ?? "", personen, taken);
  if (typeof gelezen === "string") throw new Error(gelezen);
  // Geeft iemand de kaart aan de assistent, dan reist mee wat hij ermee moet doen.
  const gegevens = hubwerk ? { ...gelezen.gegevens, kenmerken: metHubwerk(gelezen.gegevens.kenmerken ?? kaart.kenmerken, hubwerk) } : gelezen.gegevens;
  const id = await verbeterKaart(persoon.id, kaart.id, { zin: reden, gegevens, dingen: gelezen.dingen });
  await zetSignalenKlaar();
  return id;
}

/**
 * Antwoorden op iets dat op jou gezet is, vanop het scherm of vanop de
 * melding.
 *
 * - "Ok, ik neem het": het blijft staan zoals het stond, en wie het toewees
 *   hoort dat het genomen is.
 * - "Dat gaat niet voor mij": niemand draagt het dan nog, en in het gesprek
 *   staat de vraag wie het neemt.
 *
 * Geeft de zin terug die het scherm toont. Gooit een fout met een leesbare
 * zin als het niet (meer) kan.
 */
export async function beantwoordToewijzing(persoon: Persoon, regelId: string, keuze: Toewijskeuze): Promise<string> {
  const regel = await zoekHubregel(regelId);
  const toewijzing = regel?.toewijzing;
  if (!regel || !toewijzing) throw new Error("Dat bericht bestaat niet meer.");
  if (!magWeigeren(toewijzing, persoon.id)) throw new Error("Dit is al beantwoord, of het was niet aan jou.");
  const kaart = await zoekNieuwsteKaart(persoon.id, toewijzing.kaart_id);
  if (!kaart) throw new Error("Die kaart bestaat niet meer.");
  const nogVanMij = kaart.draagt_soort === "samen" || (kaart.draagt_soort === "persoon" && kaart.draagt_persoon_id === persoon.id);

  if (keuze === "aanvaard") {
    // Staat het intussen op iemand anders, dan valt er niets meer te nemen.
    if (!nogVanMij) throw new Error("Dit staat intussen op iemand anders.");
    await bewaarGegevens(regel.id, { toewijzing: { ...toewijzing, staat: "aanvaard", aanvaard_door: persoon.id } });
    await meldMeteen(toewijzing.door, "antwoord", meldtekst.aanvaard(persoon.naam, kaart.titel), { id: regel.id });
    return toewijzing.aan === "samen" ? "Genoteerd: jullie dragen dit samen." : "Genoteerd: jij neemt dit.";
  }

  let nieuw = kaart.id;
  if (nogVanMij) nieuw = await pasKaartAan(persoon, kaart, { draagt: "" }, `${persoon.naam} kan dit niet nemen.`);
  await bewaarGegevens(regel.id, { toewijzing: { ...toewijzing, staat: "geweigerd", geweigerd_door: persoon.id } });
  if (nogVanMij) {
    await bewaarHubregel({
      soort: "antwoord",
      tekst: `${persoon.naam} kan “${kaart.titel}” niet nemen. Wie neemt het, of verzetten jullie het?`,
      gegevens: { punten: [{ kaart_id: nieuw, dag: kaart.wanneer ?? vandaag(), soort: "niemand", titel: kaart.titel }] },
      bronId: null,
    });
  }
  await meldMeteen(toewijzing.door, "antwoord", meldtekst.geweigerd(persoon.naam, kaart.titel), { id: regel.id });
  return "Genoteerd. Niemand draagt dit nu; in het gesprek staat de vraag wie het neemt.";
}
