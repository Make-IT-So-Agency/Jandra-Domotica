import "server-only";

import { claude } from "./claude";
import { lijstInstellingen, logVerbruik } from "./opslag";
import { AiFout, voerUit, type Dienst, type Opdracht, type Resultaat, type Werk } from "./soorten";

/**
 * De ene deur naar de AI-dienst: de rest van Gezin roept enkel `vraagAi` aan
 * en weet niet welke dienst of welk model erachter zit. Dat staat per soort
 * werk in de databank en is te kiezen op de pagina AI-dienst.
 */

const ADAPTERS: Record<string, Dienst> = { [claude.id]: claude };

export function adapterVan(dienst: string): Dienst | null {
  return ADAPTERS[dienst] ?? null;
}

/** Of de sleutel van deze dienst er is. De sleutel zelf verlaat de server nooit. */
export async function heeftSleutel(dienst: string): Promise<boolean> {
  return (await adapterVan(dienst)?.heeftSleutel()) ?? false;
}

/** Gooit een AiFout als het niet lukt; het verbruik is dan ook weggeschreven. */
export async function vraagAi(werk: Werk, opdracht: Opdracht): Promise<Resultaat> {
  const instelling = (await lijstInstellingen()).find((kandidaat) => kandidaat.werk === werk)!;
  const adapter = adapterVan(instelling.dienst);
  if (!adapter) throw new AiFout("onbekend", `De dienst “${instelling.dienst}” bestaat niet in deze versie.`);
  return voerUit(instelling, opdracht, adapter, logVerbruik);
}
