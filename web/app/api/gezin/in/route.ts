import { noem } from "@/lib/gezin/assistent";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { NextResponse, after } from "next/server";

import { MAX_BIJLAGEN } from "@/lib/gezin/bijlagen";
import { bewaarFotoVanBuiten } from "@/lib/gezin/bijlagen-opslag";
import { MAX_FOTO_IN, gedeeldeTekst, sleutelUit } from "@/lib/gezin/delen";
import { bewaarBericht } from "@/lib/gezin/gesprek-opslag";
import { persoonMetSleutel } from "@/lib/gezin/ingangen-opslag";
import { verwerkBron } from "@/lib/gezin/verwerken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Het begrijpen loopt na het antwoord, in dezelfde functie.
export const maxDuration = 300;

/** Het antwoord aan de Opdracht, met de naam die het gezin de assistent gaf. */
const antwoord = async (status: number, melding: string, ok = false) => NextResponse.json({ ok, melding: noem(melding, await leesHub()) }, { status });

/**
 * De ingang voor een Opdracht op iPhone of iPad: tekst, een link of foto's
 * naar de hub sturen zonder de app te openen. Geen aanmelding, wel een
 * persoonlijke sleutel in de hoofding Authorization.
 *
 * Wat binnenkomt, gaat de chat van die persoon in als een gewoon bericht: het
 * is inhoud, geen opdracht aan de hub. Aanvaardt een formulier (tekst, titel,
 * url, prive, foto) of JSON met dezelfde namen zonder foto.
 */
export async function POST(request: Request) {
  const sleutel = sleutelUit(request.headers.get("authorization"));
  if (!sleutel) return antwoord(401, "Geen geldige sleutel.");
  let toegang;
  try {
    toegang = await persoonMetSleutel(sleutel);
  } catch {
    return antwoord(503, "De hub is even niet bereikbaar. Probeer het straks opnieuw.");
  }
  if (toegang.soort === "onbekend") return antwoord(401, "Geen geldige sleutel.");
  if (toegang.soort === "te-veel") return antwoord(429, "Deze sleutel stuurde vandaag al te veel. Morgen kan het weer.");
  const persoon = toegang.persoon;

  let velden: { titel?: unknown; tekst?: unknown; url?: unknown };
  let prive = false;
  let bestanden: File[] = [];
  try {
    if ((request.headers.get("content-type") ?? "").includes("application/json")) {
      const json = (await request.json()) as Record<string, unknown>;
      velden = { titel: json.titel, tekst: json.tekst, url: json.url };
      prive = json.prive === true || json.prive === "ja";
    } else {
      const formulier = await request.formData();
      velden = { titel: formulier.get("titel"), tekst: formulier.get("tekst"), url: formulier.get("url") };
      prive = formulier.get("prive") === "ja";
      bestanden = formulier.getAll("foto").filter((deel): deel is File => deel instanceof File && deel.size > 0);
    }
  } catch {
    return antwoord(400, "De hub kon niet lezen wat er gestuurd werd.");
  }

  const tekst = gedeeldeTekst(velden);
  if (!tekst && bestanden.length === 0) return antwoord(400, "Er zat niets in: geen tekst en geen foto.");
  if (bestanden.length > MAX_BIJLAGEN) return antwoord(400, `Hoogstens ${MAX_BIJLAGEN} foto's per keer.`);
  if (bestanden.some((bestand) => bestand.size > MAX_FOTO_IN)) return antwoord(413, "Een foto is te groot. Verklein ze eerst in de Opdracht.");

  const bijlagen: string[] = [];
  const mislukt: string[] = [];
  for (const bestand of bestanden) {
    try {
      bijlagen.push(await bewaarFotoVanBuiten(persoon.id, new Uint8Array(await bestand.arrayBuffer())));
    } catch (fout) {
      mislukt.push(fout instanceof Error ? fout.message : "een foto bewaren mislukt");
    }
  }
  if (!tekst && bijlagen.length === 0) return antwoord(400, mislukt[0] ?? "Er kwam niets bruikbaars aan.");

  try {
    const { bronId } = await bewaarBericht(persoon.id, { tekst, prive, bijlagen });
    after(() => verwerkBron(bronId));
  } catch (fout) {
    console.error("Gezin: een gedeeld bericht bewaren mislukt:", fout instanceof Error ? fout.message : fout);
    return antwoord(500, "Bewaren mislukte. Probeer het straks opnieuw.");
  }
  return antwoord(200, mislukt.length > 0 ? `Bewaard, maar niet elke foto: ${mislukt[0]}` : "Bewaard. De hub leest het nu; het antwoord staat in de chat.", true);
}
