import { NextResponse } from "next/server";

import { controleerCronSleutel } from "@/lib/cron";
import { kijkBijlagenNa } from "@/lib/gezin/bijlagen-opslag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * De nachtelijke ronde van Gezin. Voorlopig één ding: de foto's nakijken.
 * Elke foto krijgt een kopie in de bucket ernaast, wat uit de hoofdbucket
 * verdween wordt teruggezet, en wat nergens meer bij hoort gaat weg. Twee
 * keer lopen kan geen kwaad. Het resultaat staat onderaan de pagina Geheugen.
 */
export async function GET(request: Request) {
  const geweigerd = controleerCronSleutel(request);
  if (geweigerd) return geweigerd;

  const verslag = await kijkBijlagenNa();
  return NextResponse.json({ ok: !verslag.fout && verslag.vermist === 0, ...verslag }, { status: verslag.fout ? 500 : 200 });
}
