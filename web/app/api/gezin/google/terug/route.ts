import { timingSafeEqual } from "node:crypto";

import { after } from "next/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ontsleutel } from "@/lib/bouw/geheim";
import { AGENDA } from "@/lib/gezin/agenda";
import { rondKoppelenAf, rondeVoor } from "@/lib/gezin/agenda-opslag";
import { gezinslid } from "@/lib/toegang";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const KOEKJE = "jandra-agenda";

const naar = (soort: "goed" | "fout", melding: string): never => redirect(`${AGENDA}?soort=${soort}&melding=${encodeURIComponent(melding)}`);

/**
 * Waar Google naartoe terugkeert nadat een gezinslid toestemming gaf (of
 * weigerde). Enkel voor wie aangemeld is, en enkel als het antwoord hoort bij
 * de vraag die dit gezinslid zelf net stelde: dat staat in het koekje.
 */
export async function GET(request: Request) {
  const lid = await gezinslid();
  if (!lid) naar("fout", "Meld eerst aan.");
  const vraag = new URL(request.url).searchParams;
  const koekjes = await cookies();
  const bewaard = koekjes.get(KOEKJE)?.value;
  koekjes.delete({ name: KOEKJE, path: "/api/gezin/google/terug" });

  let verwacht: { staat?: string; controle?: string; persoon?: string; tot?: number } = {};
  try {
    verwacht = JSON.parse((bewaard && ontsleutel(bewaard, "gezin-agenda-koppelen")) || "{}");
  } catch {
    verwacht = {};
  }
  const staat = vraag.get("state") ?? "";
  const klopt =
    typeof verwacht.staat === "string" &&
    typeof verwacht.controle === "string" &&
    verwacht.persoon === lid!.persoon.id &&
    typeof verwacht.tot === "number" &&
    verwacht.tot > Date.now() &&
    staat.length === verwacht.staat.length &&
    timingSafeEqual(Buffer.from(staat), Buffer.from(verwacht.staat));
  if (!klopt) naar("fout", "Dit antwoord van Google hoort niet bij een vraag van jou, of het kwam te laat. Probeer het opnieuw.");
  if (vraag.get("error")) naar("fout", vraag.get("error") === "access_denied" ? "Je gaf geen toestemming. Er is niets gekoppeld." : "Google gaf een fout terug. Er is niets gekoppeld.");
  const code = vraag.get("code");
  if (!code) naar("fout", "Google gaf geen code terug. Er is niets gekoppeld.");

  let uitkomst: { bezet: boolean; account: string } | null = null;
  let fout: string | null = null;
  try {
    uitkomst = await rondKoppelenAf(lid!.persoon.id, code!, verwacht.controle!, lid!.gebruiker.email);
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Koppelen mislukt.";
  }
  if (fout || !uitkomst) naar("fout", fout ?? "Koppelen mislukt.");
  // De eerste ronde meteen: de agenda maken en vullen.
  after(() => rondeVoor(lid!.persoon.id));
  naar("goed", `Gekoppeld${uitkomst!.account ? ` met ${uitkomst!.account}` : ""}. De hub maakt nu de agenda Gezin en zet er jullie afspraken in.${uitkomst!.bezet ? "" : " Wanneer je bezet bent, leest de hub niet."}`);
}
