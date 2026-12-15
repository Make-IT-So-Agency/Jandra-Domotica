import { NextResponse } from "next/server";

import { controleerCronSleutel } from "@/lib/cron";
import { stuurRonde } from "@/lib/gezin/meldingen-opslag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * De meldingen van Gezin. Loopt elk uur; enkel 's ochtends en 's avonds
 * (Belgische tijd) vertrekt er iets: één gebundelde melding per persoon. Elk
 * uur lopen houdt zomer- en winteruur juist en haalt een gemiste beurt in.
 * Twee keer lopen kan geen kwaad.
 */
export async function GET(request: Request) {
  const geweigerd = controleerCronSleutel(request);
  if (geweigerd) return geweigerd;
  try {
    const verslag = await stuurRonde();
    return NextResponse.json({ ok: verslag.nietBezorgd === 0, ...verslag });
  } catch (fout) {
    const bericht = fout instanceof Error ? fout.message : "onbekende fout";
    console.error("Gezin: de meldingen versturen mislukt:", bericht);
    return NextResponse.json({ ok: false, error: bericht }, { status: 500 });
  }
}
