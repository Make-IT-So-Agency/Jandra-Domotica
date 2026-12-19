import { NextResponse } from "next/server";

import { controleerCronSleutel } from "@/lib/cron";
import { stuurHerinneringen } from "@/lib/gezin/hubwerk-opslag";
import { laatHubBeginnen, verwerkGezinschat } from "@/lib/gezin/verwerken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * De gezinschat. Loopt om de vijf minuten: de hub leest wat nieuw is, maar
 * enkel als het gesprek al enkele minuten stil is, en dan alles in één keer.
 * 's Ochtends begint ze hoogstens één keer zelf, over iets dat niemand draagt
 * of dat botst. Twee keer lopen kan geen kwaad.
 */
export async function GET(request: Request) {
  const geweigerd = controleerCronSleutel(request);
  if (geweigerd) return geweigerd;
  try {
    const gelezen = await verwerkGezinschat();
    const begonnen = await laatHubBeginnen();
    // Wat de assistent zelf draagt: de herinneringen die nu moeten vertrekken.
    const herinnerd = await stuurHerinneringen().catch((fout) => {
      console.error("Gezin: de herinneringen versturen mislukt:", fout instanceof Error ? fout.message : fout);
      return 0;
    });
    return NextResponse.json({ ok: gelezen !== "mislukt", gelezen, begonnen, herinnerd });
  } catch (fout) {
    const bericht = fout instanceof Error ? fout.message : "onbekende fout";
    console.error("Gezin: de gezinschat bijhouden mislukt:", bericht);
    return NextResponse.json({ ok: false, error: bericht }, { status: 500 });
  }
}
