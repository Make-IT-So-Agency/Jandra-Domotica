import "server-only";

import type { Persoon } from "./afspraak";
import { beantwoordVraag, leesstand, neemBerichtmelding, zoekVraag } from "./gezinschat-opslag";
import { uurInBelgie, type Bericht } from "./meldingen";
import { leesInstellingen, stuurNaarToestellen } from "./meldingen-opslag";
import { VRAAGKNOPPEN, gesprekOpen, magMeteen, meldmerk, meldtekst, type Meteensoort } from "./meteen";
import { lijstPersonen } from "./opslag";
import { STROOM } from "./stroom";

/**
 * Meldingen die meteen vertrekken, het deel met de databank. Een melding die
 * niet lukt, houdt nooit tegen wat iemand net deed: fouten komen in het
 * logboek en nergens anders.
 */

type Extra = Pick<Bericht, "knoppen" | "antwoord"> & { id?: string; pad?: string };

/**
 * Stuurt één melding naar één persoon, als de regels dat toelaten: wat die
 * persoon koos, de stille uren, of het gesprek open staat. Enkel naar de
 * toestellen; hiervoor vertrekt nooit een mail. Geeft terug of ze vertrok.
 */
export async function meldMeteen(aan: string, soort: Meteensoort, zinnen: { titel: string; tekst: string }, extra: Extra = {}, nu: Date = new Date()): Promise<boolean> {
  try {
    const [keuzes, stand] = await Promise.all([leesInstellingen(aan), leesstand(aan)]);
    if (!magMeteen(soort, { keuzes, uur: uurInBelgie(nu), open: gesprekOpen(stand.tot, nu), alGemeld: stand.alGemeld })) return false;
    // Van een gewoon bericht komt er maar één melding tot je kwam kijken; twee berichten tegelijk geven er ook maar één.
    if (soort === "bericht" && !(await neemBerichtmelding(aan))) return false;
    const gelukt = await stuurNaarToestellen(aan, {
      ...zinnen,
      aantal: 0,
      zonderTeller: true,
      pad: extra.pad ?? STROOM,
      merk: meldmerk(soort, extra.id),
      ...(extra.knoppen && extra.antwoord ? { knoppen: extra.knoppen, antwoord: extra.antwoord } : {}),
    });
    return gelukt > 0;
  } catch (fout) {
    console.error(`Gezin: een melding (${soort}) versturen mislukt:`, fout instanceof Error ? fout.message : fout);
    return false;
  }
}

/** De volwassenen met een aanmelding, behalve deze: wie een melding over het gesprek kan krijgen. */
export function anderen(personen: Persoon[], behalve: string[]): Persoon[] {
  return personen.filter((persoon) => persoon.soort === "volwassene" && persoon.gebruiker_id && !behalve.includes(persoon.id));
}

/** Een vraag aan de ander, met ja en nee op de melding. */
export function meldVraag(van: Persoon, aan: string, vraagId: string, tekst: string): Promise<boolean> {
  return meldMeteen(aan, "vraag", meldtekst.vraag(van.naam, tekst), { id: vraagId, knoppen: VRAAGKNOPPEN, antwoord: { soort: "vraag", id: vraagId } });
}

/**
 * Ja of nee zeggen op een vraag, vanop het scherm of vanop de melding. Wie de
 * vraag stelde, krijgt het antwoord meteen. Geeft false terug als de vraag al
 * beantwoord of ingetrokken is.
 */
export async function antwoordOpVraag(persoon: Persoon, id: string, keuze: "ja" | "nee"): Promise<boolean> {
  if (!(await beantwoordVraag(persoon.id, id, keuze))) return false;
  const vraag = await zoekVraag(id).catch(() => null);
  if (vraag) await meldMeteen(vraag.van_persoon_id, "antwoord", meldtekst.antwoordOpVraag(persoon.naam, keuze, vraag.tekst), { id });
  return true;
}

/** Een gewoon bericht in het gesprek: de anderen krijgen er één melding van, tot ze kwamen kijken. */
export async function meldBericht(van: Persoon, tekst: string, behalve: string[] = []): Promise<void> {
  for (const ander of anderen(await lijstPersonen(), [van.id, ...behalve])) await meldMeteen(ander.id, "bericht", meldtekst.bericht(van.naam, tekst));
}

/**
 * De assistent zei iets in het gezinsgesprek. Wie zelf schreef, hoort het
 * enkel als hij het gesprek sloot. De anderen horen meteen wat botst of wat
 * de afspraak zou wijzigen; een gewoon antwoord telt voor hen als een bericht.
 * Wat de assistent enkel onthield, geeft geen melding.
 */
export async function meldHubInGesprek(hub: string, schrijvers: string[], wat: { antwoord: string; botsingen: string[]; voorstel: boolean; id?: string }): Promise<void> {
  if (!wat.antwoord && wat.botsingen.length === 0 && !wat.voorstel) return;
  const zinnen = wat.botsingen.length > 0 ? meldtekst.botsing(hub, wat.botsingen[0]) : wat.voorstel ? meldtekst.voorstel(hub) : null;
  for (const persoon of anderen(await lijstPersonen(), [])) {
    if (schrijvers.includes(persoon.id)) await meldMeteen(persoon.id, "eigen", zinnen ?? meldtekst.eigen(hub, wat.antwoord), { id: wat.id });
    else if (zinnen) await meldMeteen(persoon.id, "assistent", zinnen, { id: wat.id });
    else await meldMeteen(persoon.id, "bericht", meldtekst.bericht(hub, wat.antwoord));
  }
}

/** De assistent antwoordde op een bericht dat enkel voor de schrijver was: enkel die hoort het, en enkel als het gesprek dicht is. */
export async function meldHubAanSchrijver(hub: string, schrijver: string, wat: { antwoord: string; botsingen: string[]; voorstel: boolean }): Promise<void> {
  if (!wat.antwoord && wat.botsingen.length === 0 && !wat.voorstel) return;
  const zinnen = wat.botsingen.length > 0 ? meldtekst.botsing(hub, wat.botsingen[0]) : wat.voorstel ? meldtekst.voorstel(hub) : meldtekst.eigen(hub, wat.antwoord);
  await meldMeteen(schrijver, "eigen", zinnen);
}
