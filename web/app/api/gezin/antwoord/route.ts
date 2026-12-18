import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { leesMeldantwoord } from "@/lib/gezin/meteen";
import { antwoordOpVraag } from "@/lib/gezin/meteen-opslag";
import { persoonVanGebruiker } from "@/lib/gezin/opslag";
import { beantwoordToewijzing } from "@/lib/gezin/toewijzing-opslag";
import { magGezinZien } from "@/lib/rollen";
import { huidigeGebruiker } from "@/lib/toegang";

export const dynamic = "force-dynamic";

/**
 * Antwoorden vanop de melding zelf, zonder de app te openen: ja of nee op een
 * vraag, of nemen of weigeren van iets dat op jou gezet is. Achter de gewone
 * aanmelding (het koekje gaat mee), en enkel vanaf de app zelf. Het doet
 * precies wat de knoppen in het gesprek doen, met dezelfde controles: enkel
 * wie de vraag of de toewijzing kreeg, kan antwoorden.
 */
export async function POST(request: Request) {
  // Een formulier op een andere site kan dit niet aanroepen: enkel een aanvraag van de app zelf telt.
  if (request.headers.get("sec-fetch-site") !== "same-origin") return NextResponse.json({ fout: "Niet toegestaan." }, { status: 403 });

  const gebruiker = await huidigeGebruiker();
  if (!gebruiker || !magGezinZien(gebruiker)) return NextResponse.json({ fout: "Niet aangemeld." }, { status: 401 });
  const persoon = await persoonVanGebruiker(gebruiker.id);
  if (!persoon) return NextResponse.json({ fout: "Niet aangemeld." }, { status: 401 });

  const antwoord = leesMeldantwoord(await request.json().catch(() => null));
  if (!antwoord) return NextResponse.json({ fout: "Die keuze bestaat niet." }, { status: 400 });

  try {
    if (antwoord.soort === "vraag") {
      if (!(await antwoordOpVraag(persoon, antwoord.id, antwoord.keuze))) return NextResponse.json({ fout: "Die vraag is al beantwoord, of ingetrokken." }, { status: 409 });
    } else {
      await beantwoordToewijzing(persoon, antwoord.id, antwoord.keuze);
    }
  } catch (fout) {
    return NextResponse.json({ fout: fout instanceof Error ? fout.message : "Antwoorden mislukt." }, { status: 409 });
  }
  revalidatePath("/gezin", "layout");
  return NextResponse.json({ ok: true });
}
