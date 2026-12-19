"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { genoemd } from "@/lib/gezin/assistent";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { MAX_BERICHT } from "@/lib/gezin/begrijpen";
import { leesEmoji } from "@/lib/gezin/berichtreacties";
import { reageerOpBericht } from "@/lib/gezin/berichtreacties-opslag";
import { leesBijlageIds } from "@/lib/gezin/bijlagen";
import { antwoordregels, citaattekst, gemeldeSchrijver, leesAntwoordOp, spreektAanMetAntwoord } from "@/lib/gezin/citaat";
import { zoekDoelen } from "@/lib/gezin/citaat-opslag";
import { bewaarBericht } from "@/lib/gezin/gesprek-opslag";
import { STROOM_STIL_SECONDEN, aangesproken, leesVraagAan } from "@/lib/gezin/gezinschat";
import { bekijkPriveMaken, haalUitGezinschat, stelVraag, stuurInGezinschat } from "@/lib/gezin/gezinschat-opslag";
import { meldtekst } from "@/lib/gezin/meteen";
import { meldMeteen, meldVraag } from "@/lib/gezin/meteen-opslag";
import { lijstPersonen } from "@/lib/gezin/opslag";
import { STROOM, bestemming } from "@/lib/gezin/stroom";
import { verwerkBron, verwerkGezinschat } from "@/lib/gezin/verwerken";
import { db } from "@/lib/supabase";
import { vereistGezinslid } from "@/lib/toegang";

const wacht = (ms: number) => new Promise((klaar) => setTimeout(klaar, ms));

/**
 * Een bericht uit het invoerveld van de stroom. Geeft een foutzin terug in
 * plaats van door te sturen: het veld toont het bericht al terwijl dit loopt.
 *
 * - Slotje aan: enkel voor jou, ook wat de hub eruit onthoudt.
 * - Slotje uit: in het gezinsgesprek. De hub leest mee zodra het even stil
 *   is, en meteen als je hem aanspreekt.
 * - Slotje uit met een foto: naar de hub; wat hij eruit onthoudt is voor het
 *   gezin.
 * - Een antwoord op een ander bericht volgt dat bericht: stond het in je eigen
 *   gesprek, dan blijft je antwoord daar, en was het enkel voor jou, dan is je
 *   antwoord dat ook. Zo staat er nooit iets privé als citaat bij de ander.
 */
export async function stuurInStroomActie(formulier: FormData): Promise<{ fout?: string }> {
  const { persoon } = await vereistGezinslid();
  const tekst = String(formulier.get("bericht") ?? "").trim();
  const bijlagen = leesBijlageIds(formulier.getAll("bijlage"));
  // Enkel het letterlijke "ja" van het slotje telt: bij twijfel is een bericht nooit privé gemeld terwijl het gedeeld is, en omgekeerd.
  const gevraagdPrive = formulier.get("prive") === "ja";
  const gevraagdDoel = leesAntwoordOp(formulier.get("antwoord_op"));
  if (!tekst && bijlagen.length === 0) return { fout: "Typ iets, of voeg een foto toe." };
  if (tekst.length > MAX_BERICHT) return { fout: `Dat is te lang: hoogstens ${MAX_BERICHT} tekens.` };

  try {
    // Het bericht waarop geantwoord wordt, zoekt de server zelf op: enkel wat deze persoon mag zien, telt.
    const doel = gevraagdDoel ? ((await zoekDoelen(persoon.id, [gevraagdDoel])).get(gevraagdDoel) ?? null) : null;
    const regels = antwoordregels(doel);
    const prive = gevraagdPrive || regels.moetPrive;
    if (regels.naarEigen || bestemming(prive, bijlagen.length) !== "gezin") {
      const { bronId, fotos } = await bewaarBericht(persoon.id, { tekst, prive, bijlagen, antwoordOp: doel?.id ?? null });
      after(() => verwerkBron(bronId));
      revalidatePath("/gezin", "layout");
      return fotos < bijlagen.length ? { fout: "Je bericht is bewaard, maar niet elke foto hangt eraan." } : {};
    }

    await stuurInGezinschat(persoon.id, tekst, doel?.id ?? null);
    const [hub, personen] = await Promise.all([leesHub(), lijstPersonen()]);
    // "Vraag Sandra of ze…" komt ook als vraag bij de ander, met ja en nee erbij.
    const vraag = leesVraagAan(tekst, personen, persoon.id, hub.roep);
    const vraagId = vraag
      ? await stelVraag(persoon.id, vraag.aan.id, vraag.tekst).catch((fout) => {
          console.error("Gezin: een vraag aan de ander doorgeven mislukt:", fout instanceof Error ? fout.message : fout);
          return null;
        })
      : null;
    // Wie met een apenstaartje genoemd wordt, krijgt meteen een melding: daar vraagt de schrijver zelf om.
    const anderen = personen.filter((ander) => ander.soort === "volwassene" && ander.id !== persoon.id && ander.gebruiker_id);
    const namen = genoemd(tekst, anderen.map((ander) => ander.naam));
    const beantwoord = gemeldeSchrijver(doel, persoon.id);
    // Per persoon hoogstens één melding voor dit bericht: de vraag met ja en nee, anders dat je genoemd bent, anders dat er op jouw bericht geantwoord is, anders dat er iets nieuws staat.
    after(async () => {
      for (const ander of anderen) {
        if (vraag && vraagId && ander.id === vraag.aan.id) await meldVraag(persoon, ander.id, vraagId, vraag.tekst);
        else if (namen.includes(ander.naam)) await meldMeteen(ander.id, "genoemd", meldtekst.genoemd(persoon.naam, tekst));
        else if (doel && ander.id === beantwoord) await meldMeteen(ander.id, "reactie", meldtekst.reactie(persoon.naam, tekst, citaattekst(doel.tekst)), { id: doel.id });
        else await meldMeteen(ander.id, "bericht", meldtekst.bericht(persoon.naam, tekst));
      }
    });
    if (aangesproken(tekst, hub.roep) || spreektAanMetAntwoord(doel)) {
      after(() => verwerkGezinschat(true));
    } else {
      // Even wachten: komt er intussen nog een bericht, dan leest de hub pas na dat laatste.
      after(async () => {
        await wacht((STROOM_STIL_SECONDEN + 2) * 1000);
        await verwerkGezinschat(false, STROOM_STIL_SECONDEN);
      });
    }
    revalidatePath("/gezin", "layout");
    return {};
  } catch (fout) {
    return { fout: fout instanceof Error ? fout.message : "Je bericht bewaren mislukt." };
  }
}

function terug(soort: "goed" | "fout", melding: string): never {
  revalidatePath("/gezin", "layout");
  redirect(`${STROOM}?soort=${soort}&melding=${encodeURIComponent(melding)}`);
}

/**
 * Een eigen bericht uit het gezinsgesprek alsnog privé maken: het verdwijnt
 * bij de ander, samen met wat de hub eruit onthield. Wat de ander al las of
 * als melding kreeg, komt daarmee niet terug.
 */
export async function maakPriveActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const id = String(formulier.get("id") ?? "");
  let fout: string | null = null;
  let opnieuwLezen: string | null = null;
  try {
    const plan = await bekijkPriveMaken(persoon.id, id);
    if (plan.soort === "geweigerd") {
      fout = plan.reden;
    } else if (plan.soort === "verplaatst") {
      if (!(await haalUitGezinschat(persoon.id, id))) {
        fout = "De hub leest dit bericht net. Probeer het over een minuut opnieuw.";
      } else {
        // Het bericht bestaat nu nergens meer; het komt terug als privébericht aan de hub.
        const { bronId } = await bewaarBericht(persoon.id, { tekst: plan.tekst, prive: true, bijlagen: [] });
        opnieuwLezen = bronId;
      }
    } else {
      // In één beweging in de databank: de berichten en het ontvangstbewijs verhuizen naar het eigen
      // gesprek, en de kaarten en hun bron worden privé. Mislukt een stap, dan blijft alles zoals het stond.
      const verhuisd = await db().rpc("gezin_maak_gezinschat_prive", { p_bron: plan.bronId, p_persoon: persoon.id });
      if (verhuisd.error) throw new Error(verhuisd.error.code === "P0001" ? verhuisd.error.message : `Privé maken mislukt: ${verhuisd.error.message}`);
    }
  } catch (gevangen) {
    fout = gevangen instanceof Error ? gevangen.message : "Privé maken mislukt.";
  }
  if (fout) terug("fout", fout);
  if (opnieuwLezen) {
    const bronId = opnieuwLezen;
    after(() => verwerkBron(bronId));
  }
  terug("goed", "Dit is nu enkel voor jou. Wat de ander al las of als melding kreeg, kan de hub niet terugnemen.");
}

/**
 * Met een emoji reageren op een bericht in het gezinsgesprek. Dezelfde emoji
 * nog eens haalt je reactie weg. Wie het bericht schreef, krijgt een melding
 * als er een reactie bijkomt; de assistent doet er niets mee.
 */
export async function reageerOpBerichtActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const emoji = leesEmoji(formulier.get("emoji"));
  if (!emoji) return;
  try {
    const uitkomst = await reageerOpBericht(persoon.id, String(formulier.get("bericht") ?? ""), emoji);
    if (uitkomst?.emoji && uitkomst.schrijver && uitkomst.schrijver !== persoon.id) {
      const { schrijver, tekst } = uitkomst;
      const gezet = uitkomst.emoji;
      after(() => meldMeteen(schrijver, "reactie", meldtekst.emoji(persoon.naam, gezet, citaattekst(tekst)), { id: String(formulier.get("bericht")) }));
    }
  } catch (fout) {
    console.error("Gezin: reageren op een bericht mislukt:", fout instanceof Error ? fout.message : fout);
  }
  revalidatePath("/gezin", "layout");
}
