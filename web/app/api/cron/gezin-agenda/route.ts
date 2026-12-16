import { NextResponse } from "next/server";

import { controleerCronSleutel } from "@/lib/cron";
import { rondeVoorIedereen } from "@/lib/gezin/agenda-opslag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * De agenda's bijwerken. Loopt om het kwartier: voor elk gezinslid dat
 * koppelde, zet de hub de agenda "Gezin" gelijk met wat ze weet. Twee keer
 * lopen kan geen kwaad: wat al klopt, blijft staan.
 */
export async function GET(request: Request) {
  const geweigerd = controleerCronSleutel(request);
  if (geweigerd) return geweigerd;
  try {
    const verslag = await rondeVoorIedereen();
    return NextResponse.json({ ok: verslag.fouten === 0, ...verslag });
  } catch (fout) {
    const bericht = fout instanceof Error ? fout.message : "onbekende fout";
    console.error("Gezin: de agenda's bijwerken mislukt:", bericht);
    return NextResponse.json({ ok: false, error: bericht }, { status: 500 });
  }
}
