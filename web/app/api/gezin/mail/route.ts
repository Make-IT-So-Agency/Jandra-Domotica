import { NextResponse, after } from "next/server";

import { echteVerwittiging, leesVerwittiging, regelVoor } from "@/lib/gezin/mail-in";
import { gezinsadressen, lijstAfzenders, mailgeheim, noteerMail } from "@/lib/gezin/mail-opslag";
import { verwerkMail } from "@/lib/gezin/verwerken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Het lezen loopt na het antwoord, in dezelfde functie.
export const maxDuration = 300;

const antwoord = (status: number, melding: string) => NextResponse.json({ ok: status < 300, melding }, { status });

/**
 * Waar Resend de hub verwittigt dat er een mail aankwam. Geen aanmelding,
 * wel de handtekening van Resend: zonder geldige handtekening gebeurt er niets.
 *
 * De verwittiging bevat enkel wie de mail stuurde en het onderwerp. Van een
 * afzender die niemand toeliet, noteert de hub enkel dat; de mail zelf wordt
 * pas opgehaald en gelezen als een gezinslid dat goedvindt.
 */
export async function POST(request: Request) {
  const inhoud = await request.text();
  const geheim = await mailgeheim();
  // Zonder geheim kan de hub niets nagaan. Resend probeert het later opnieuw.
  if (!geheim) return antwoord(503, "Mail ontvangen is nog niet ingesteld.");
  const echt = echteVerwittiging(geheim, { id: request.headers.get("svix-id"), tijd: request.headers.get("svix-timestamp"), handtekening: request.headers.get("svix-signature") }, inhoud);
  if (!echt) return antwoord(401, "Geen geldige handtekening.");

  let ruw: unknown;
  try {
    ruw = JSON.parse(inhoud);
  } catch {
    return antwoord(400, "Geen leesbaar bericht.");
  }
  const verwittiging = leesVerwittiging(ruw);
  // Een ander soort bericht van Resend (verzonden, afgeleverd): niets mee te doen.
  if (!verwittiging) return antwoord(200, "Genegeerd.");

  try {
    const [gezin, afzenders] = await Promise.all([gezinsadressen(), lijstAfzenders()]);
    const regel = regelVoor(verwittiging.van, afzenders);
    const lid = gezin.find((persoon) => persoon.adres === verwittiging.van);
    // Of de afzender echt is, weet de hub pas als ze de mail ophaalt: dat gebeurt bij het lezen.
    const wat =
      regel === "geblokkeerd"
        ? { staat: "weg" as const, reden: null, persoonId: null }
        : lid || regel === "toegelaten" || regel === "melding"
          ? { staat: "te_lezen" as const, reden: null, persoonId: lid?.persoonId ?? null }
          : { staat: "wacht" as const, reden: "onbekend" as const, persoonId: null };
    const id = await noteerMail(verwittiging, wat);
    if (id && wat.staat === "te_lezen") after(() => verwerkMail(id));
    return antwoord(200, id ? "Genoteerd." : "Al gekregen.");
  } catch (fout) {
    console.error("Gezin: een mail noteren mislukt:", fout instanceof Error ? fout.message : fout);
    return antwoord(500, "Noteren mislukte.");
  }
}
