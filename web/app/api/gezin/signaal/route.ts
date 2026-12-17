import { NextResponse } from "next/server";

import { persoonVanGebruiker } from "@/lib/gezin/opslag";
import { isReactie } from "@/lib/gezin/signalen";
import { reageer } from "@/lib/gezin/signalen-opslag";
import { magGezinZien } from "@/lib/rollen";
import { huidigeGebruiker } from "@/lib/toegang";

export const dynamic = "force-dynamic";

/**
 * Antwoorden op een signaal vanaf de melding zelf, zonder de app te openen:
 * de service worker stuurt "gedaan" of "later" hierheen. Achter de gewone
 * aanmelding (het koekje gaat mee), en enkel vanaf de app zelf.
 */
export async function POST(request: Request) {
  // Een formulier op een andere site kan dit niet aanroepen: enkel een aanvraag van de app zelf telt.
  if (request.headers.get("sec-fetch-site") !== "same-origin") return NextResponse.json({ fout: "Niet toegestaan." }, { status: 403 });

  const gebruiker = await huidigeGebruiker();
  if (!gebruiker || !magGezinZien(gebruiker)) return NextResponse.json({ fout: "Niet aangemeld." }, { status: 401 });
  const persoon = await persoonVanGebruiker(gebruiker.id);
  if (!persoon) return NextResponse.json({ fout: "Niet aangemeld." }, { status: 401 });

  const lijf = (await request.json().catch(() => null)) as { signaal?: unknown; reactie?: unknown } | null;
  const signaal = typeof lijf?.signaal === "string" ? lijf.signaal : "";
  const reactie = typeof lijf?.reactie === "string" ? lijf.reactie : "";
  if (!/^[0-9a-f-]{36}$/i.test(signaal) || !isReactie(reactie)) return NextResponse.json({ fout: "Die keuze bestaat niet." }, { status: 400 });

  try {
    await reageer(persoon.id, signaal, reactie);
  } catch (fout) {
    return NextResponse.json({ fout: fout instanceof Error ? fout.message : "Reageren mislukt." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}
