"use server";

import { leesHub } from "@/lib/gezin/assistent-opslag";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { dagTekst } from "@/lib/gezin/afspraak";
import { MAX_BERICHT } from "@/lib/gezin/begrijpen";
import { isNummer } from "@/lib/gezin/geheugen";
import { dingenVanKaart, verbeterKaart, wisKaart, zoekKaart } from "@/lib/gezin/geheugen-opslag";
import { GEZINSCHAT, aangesproken } from "@/lib/gezin/gezinschat";
import { bewaarGegevens, stuurInGezinschat, wisEigenBericht, zoekHubregel } from "@/lib/gezin/gezinschat-opslag";
import { wijzigDrager } from "@/lib/gezin/opslag";
import { meldAfspraak, zetSignalenKlaar } from "@/lib/gezin/signalen-opslag";
import { verwerkGezinschat } from "@/lib/gezin/verwerken";
import { vereistGezinslid } from "@/lib/toegang";

function terug(soort?: "goed" | "fout", melding?: string): never {
  revalidatePath("/gezin", "layout");
  redirect(soort && melding ? `${GEZINSCHAT}?soort=${soort}&melding=${encodeURIComponent(melding)}` : GEZINSCHAT);
}

/** Voert iets uit en geeft de foutzin terug, of null als het lukte. Zo staat `terug` nooit in een try. */
async function probeer(werk: () => Promise<unknown>, anders: string): Promise<string | null> {
  try {
    await werk();
    return null;
  } catch (fout) {
    return fout instanceof Error ? fout.message : anders;
  }
}

/**
 * Iets zeggen in de gezinschat. De hub leest pas als het enkele minuten stil
 * is; spreek je haar aan ("hub, …"), dan leest ze meteen.
 */
export async function stuurActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const tekst = String(formulier.get("bericht") ?? "").trim();
  if (!tekst) terug("fout", "Typ iets.");
  if (tekst.length > MAX_BERICHT) terug("fout", `Dat is te lang: hoogstens ${MAX_BERICHT} tekens.`);
  const fout = await probeer(() => stuurInGezinschat(persoon.id, tekst), "Je bericht bewaren mislukt.");
  if (fout) terug("fout", fout);
  if (aangesproken(tekst, (await leesHub()).roep)) after(() => verwerkGezinschat(true));
  terug();
}

export async function wisBerichtActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  let gewist = false;
  const fout = await probeer(async () => {
    gewist = await wisEigenBericht(persoon.id, String(formulier.get("id") ?? ""));
  }, "Wissen mislukt.");
  if (fout) terug("fout", fout);
  if (!gewist) terug("fout", "Dat bericht kan je niet wissen: de hub onthield er iets uit. Wis de kaart, dan gaat het bericht mee weg.");
  terug("goed", "Gewist.");
}

/** Een kaart uit een ontvangstbewijs echt wissen. Hangt er niets meer aan de bron, dan gaat het stuk gesprek mee weg. */
export async function wisItemActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const fout = await probeer(() => wisKaart(persoon.id, String(formulier.get("id") ?? "")), "Wissen mislukt.");
  if (fout) terug("fout", fout);
  terug("goed", "Gewist.");
}

/** Een voorstel om de afspraak te wijzigen bevestigen of afwijzen. Enkel hier wijzigt de afspraak. */
export async function beslisVoorstelActie(formulier: FormData): Promise<void> {
  const { persoon, gebruiker } = await vereistGezinslid();
  const id = String(formulier.get("id") ?? "");
  const ja = formulier.get("keuze") === "ja";
  if (!isNummer(id)) terug("fout", "Dat voorstel bestaat niet meer.");

  const regel = await zoekHubregel(id);
  const voorstel = regel?.bewijs.voorstel;
  if (!regel || !voorstel) terug("fout", "Dat voorstel bestaat niet meer.");
  if (voorstel.staat !== "open") terug("fout", "Over dat voorstel is al beslist.");

  if (!ja) {
    const fout = await probeer(() => bewaarGegevens(regel.id, { ...regel.bewijs, voorstel: { ...voorstel, staat: "geweigerd" } }), "Bewaren mislukt.");
    if (fout) terug("fout", fout);
    terug("goed", "Goed, de afspraak blijft zoals ze was.");
  }

  let gewijzigd = 0;
  const fout = await probeer(async () => {
    for (const wijziging of voorstel.regels) {
      const uitkomst = await wijzigDrager(wijziging.taak_id, wijziging.fase, wijziging.naar, voorstel.vanaf, gebruiker.email);
      if (uitkomst !== "ongewijzigd") gewijzigd += 1;
    }
    await bewaarGegevens(regel.id, { ...regel.bewijs, voorstel: { ...voorstel, staat: "bevestigd" } });
  }, "De afspraak wijzigen mislukt.");
  if (gewijzigd > 0) {
    await meldAfspraak(persoon.id, `${persoon.naam} bevestigde in de gezinschat een wijziging van de afspraak: ${gewijzigd === 1 ? "1 fase" : `${gewijzigd} fasen`}, vanaf ${dagTekst(voorstel.vanaf)}. Kijk het na op de pagina Afspraak.`);
  }
  if (fout) terug("fout", gewijzigd > 0 ? `${fout} Een deel is wel al gewijzigd: kijk het na op de pagina Afspraak.` : fout);
  terug("goed", gewijzigd === 0 ? "Er was niets meer te wijzigen." : "De afspraak is gewijzigd. De vorige verdeling blijft bewaard in de geschiedenis.");
}

/** "Ik neem het": wie tikt, draagt vanaf nu het punt waar de hub over begon. */
export async function neemPuntActie(formulier: FormData): Promise<void> {
  const { persoon } = await vereistGezinslid();
  const id = String(formulier.get("id") ?? "");
  const kaartId = String(formulier.get("kaart") ?? "");
  const regel = await zoekHubregel(id);
  const punt = regel?.punten.find((kandidaat) => kandidaat.kaart_id === kaartId && kandidaat.soort === "niemand");
  if (!regel || !punt) terug("fout", "Dat punt bestaat niet meer.");
  if (punt.genomen) terug("fout", `${punt.genomen} nam dit al.`);

  const fout = await probeer(async () => {
    const kaart = await zoekKaart(persoon.id, kaartId);
    if (!kaart || kaart.opgevolgd_door) throw new Error("Die kaart is intussen gewijzigd of gewist. Kijk in Geheugen.");
    if (kaart.draagt_soort) throw new Error("Dat draagt intussen al iemand.");
    const dingen = await dingenVanKaart(persoon.id, kaartId);
    await verbeterKaart(persoon.id, kaartId, {
      zin: `${persoon.naam} neemt dit (gezegd in de gezinschat).`,
      gegevens: {
        soort: kaart.soort,
        titel: kaart.titel,
        tekst: kaart.tekst,
        taak_id: kaart.taak_id,
        draagt_soort: "persoon",
        draagt_persoon_id: persoon.id,
        wanneer: kaart.wanneer,
        tijdstip: kaart.tijdstip,
        herhaling: kaart.herhaling,
        vervalt_op: kaart.vervalt_op,
      },
      dingen: dingen.map((ding) => ding.naam),
    });
    await bewaarGegevens(regel.id, { punten: regel.punten.map((kandidaat) => (kandidaat === punt ? { ...kandidaat, genomen: persoon.naam } : kandidaat)) });
    await zetSignalenKlaar();
  }, "Dat lukte niet.");
  if (fout) terug("fout", fout);
  terug("goed", "Genoteerd: jij draagt dit.");
}
