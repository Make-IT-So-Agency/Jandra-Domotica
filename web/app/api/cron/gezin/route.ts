import { NextResponse } from "next/server";

import { controleerCronSleutel } from "@/lib/cron";
import { kijkBijlagenNa } from "@/lib/gezin/bijlagen-opslag";
import { leesMee } from "@/lib/gezin/meelezen-opslag";
import { doeOnderhoud } from "@/lib/gezin/onderhoud-opslag";
import { zoekRitmesMetAi } from "@/lib/gezin/ritmes-opslag";
import { zetSignalenKlaar } from "@/lib/gezin/signalen-opslag";
import { herneemBerichten, herneemMail } from "@/lib/gezin/verwerken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * De nachtelijke ronde van Gezin. Zeven dingen:
 *
 * - de foto's nakijken: elke foto krijgt een kopie in de bucket ernaast, wat
 *   uit de hoofdbucket verdween wordt teruggezet, en wat nergens meer bij
 *   hoort gaat weg. Het resultaat staat onderaan de pagina Geheugen;
 * - de berichten uit de chat hernemen die nog niet verwerkt zijn, omdat de
 *   AI-dienst toen niet wou. Na drie pogingen staat een bericht op mislukt;
 * - de mails lezen die nog op de hub wachten (de AI-dienst wou toen niet, of
 *   er kwamen er op één dag te veel);
 * - meelezen uit Opvang en het woningdossier, voor de bronnen die aan staan;
 * - de signalen klaarzetten: wat vandaag bij wie op Vandaag komt. Het
 *   resultaat staat onderaan de pagina Vandaag;
 * - de AI laten meekijken welke losse afspraken over hetzelfde gaan, zodat
 *   de pagina Ritmes meer kan herkennen. Enkel als er iets wijzigde;
 * - het onderhoud: dubbels, wat wellicht niet meer nodig is, en ritmes die te
 *   vroeg of te laat komen. Per soort voorstel vraagt de hub het, doet ze het
 *   zelf of zwijgt ze, naargelang wat het gezin haar leerde.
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
  const mail = await herneemMail().catch((fout) => {
    console.error("Gezin: de mails hernemen mislukt:", fout instanceof Error ? fout.message : fout);
    return null;
  });
  const meelezen = await leesMee().catch((fout) => {
    console.error("Gezin: meelezen mislukt:", fout instanceof Error ? fout.message : fout);
    return null;
  });
  // Na de berichten en het meelezen: wat daar nog uit kwam, telt meteen mee.
  const signalen = await zetSignalenKlaar();
  const ritmes = await zoekRitmesMetAi();
  const onderhoud = await doeOnderhoud();
  return NextResponse.json(
    { ok: !verslag.fout && verslag.vermist === 0 && berichten !== null && berichten.mislukt === 0 && !signalen.fout, ...verslag, berichten, mail, meelezen, signalen, ritmes, onderhoud },
    { status: verslag.fout || berichten === null || signalen.fout ? 500 : 200 },
  );
}
