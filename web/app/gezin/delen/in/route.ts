import { NextResponse } from "next/server";

import { DELEN, gedeeldeTekst } from "@/lib/gezin/delen";

export const dynamic = "force-dynamic";

/**
 * Het vangnet voor delen op Android. Normaal vangt de service worker het
 * gedeelde op, voor het de server bereikt. Is die er (nog) niet, dan komt het
 * hier aan: de tekst gaat mee naar de pagina Delen, de foto's niet (die zijn
 * te groot om langs de server te gaan) en de pagina zegt dat.
 */
export async function POST(request: Request) {
  let tekst = "";
  let fotos = 0;
  try {
    const formulier = await request.formData();
    tekst = gedeeldeTekst({ titel: formulier.get("titel"), tekst: formulier.get("tekst"), url: formulier.get("url") });
    fotos = formulier.getAll("fotos").length;
  } catch {
    // Niets leesbaars: de pagina toont dan gewoon een leeg veld.
  }
  const doel = new URL(DELEN, request.url);
  if (tekst) doel.searchParams.set("tekst", tekst.slice(0, 1500));
  if (fotos > 0) doel.searchParams.set("zonder", "fotos");
  return NextResponse.redirect(doel, 303);
}
