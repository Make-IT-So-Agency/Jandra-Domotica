import { NextResponse } from "next/server";

import { controleerCronSleutel } from "@/lib/cron";
import { kijkBijlagenNa } from "@/lib/gezin/bijlagen-opslag";
import { herneemBerichten } from "@/lib/gezin/verwerken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * De nachtelijke ronde van Gezin. Twee dingen:
 *
 * - de foto's nakijken: elke foto krijgt een kopie in de bucket ernaast, wat
 *   uit de hoofdbucket verdween wordt teruggezet, en wat nergens meer bij
 *   hoort gaat weg. Het resultaat staat onderaan de pagina Geheugen;
 * - de berichten uit de chat hernemen die nog niet verwerkt zijn, omdat de
 *   AI-dienst toen niet wou. Na drie pogingen staat een bericht op mislukt.
 *
 * Twee keer lopen kan geen kwaad.
 */
export async function GET(request: Request) {
  const geweigerd = controleerCronSleutel(request);
  if (geweigerd) return geweigerd;

  const verslag = await kijkBijlagenNa();
  const berichten = await herneemBerichten().catch((fout) => {
    console.error("Gezin: de berichten hernemen mislukt:", fout instanceof Error ? fout.message : fout);
    return null;
  });
  return NextResponse.json(
    { ok: !verslag.fout && verslag.vermist === 0 && berichten !== null && berichten.mislukt === 0, ...verslag, berichten },
    { status: verslag.fout || berichten === null ? 500 : 200 },
  );
}
