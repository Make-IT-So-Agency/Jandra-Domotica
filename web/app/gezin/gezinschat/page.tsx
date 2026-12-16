import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { FASENAMEN, dagTekst, dragernaam, vandaag } from "@/lib/gezin/afspraak";
import { heeftSleutel } from "@/lib/gezin/ai/dienst";
import { lijstInstellingen } from "@/lib/gezin/ai/opslag";
import { CHAT, MAX_BERICHT } from "@/lib/gezin/begrijpen";
import { GEHEUGEN, ondertitel, type Kaart } from "@/lib/gezin/geheugen";
import { kaartenMetNummers } from "@/lib/gezin/geheugen-opslag";
import { STIL_SECONDEN, aangesproken } from "@/lib/gezin/gezinschat";
import { lijstGezinschat, markeerGelezen, type Chatregel } from "@/lib/gezin/gezinschat-opslag";
import { lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { gezinslid } from "@/lib/toegang";

import { beslisVoorstelActie, neemPuntActie, stuurActie, wisBerichtActie, wisItemActie } from "./acties";
import { Bijhouden } from "./bijhouden";

export const dynamic = "force-dynamic";
// Spreek je de hub aan, dan leest ze na het antwoord aan de browser, in dezelfde functie.
export const maxDuration = 300;
export const metadata: Metadata = { title: "Gezinschat" };

const uur = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }).format(new Date(tijd));

export default async function Gezinschatpagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;
  const ik = lid.persoon.id;

  const [regels, personen, taken, instellingen] = await Promise.all([lijstGezinschat(), lijstPersonen(), lijstTaken(), lijstInstellingen()]);
  await markeerGelezen(ik);
  const sleutel = await heeftSleutel(instellingen.find((instelling) => instelling.werk === "lezen")!.dienst);
  const dag = vandaag();
  const volwassenen = personen.filter((persoon) => persoon.soort === "volwassene");
  const naam = (id: string | null) => personen.find((persoon) => persoon.id === id)?.naam ?? "Iemand";

  const gevonden = await kaartenMetNummers(ik, regels.flatMap((regel) => [...regel.bewijs.kaarten.map((kaart) => kaart.id), ...regel.bewijs.vergeten, ...regel.punten.map((punt) => punt.kaart_id)]));
  const kaart = new Map(gevonden.map((rij) => [rij.id, rij]));
  const wachtend = regels.filter((regel) => regel.rol === "gebruiker" && regel.staat !== "klaar");
  const snel = wachtend.some((regel) => aangesproken(regel.tekst) && Date.now() - new Date(regel.created_at).getTime() < 3 * 60 * 1000);

  const item = (rij: Kaart, extra?: string) => (
    <li key={rij.id}>
      <Link href={`${GEHEUGEN}/kaart/${rij.id}`}>
        <strong>{rij.titel}</strong>
      </Link>
      <span className="hulp">{[extra, ondertitel(rij, personen, dag)].filter(Boolean).join(" · ")}</span>
      {rij.citaat ? <q>{rij.citaat}</q> : null}
      <div className="knoppenrij">
        <form action={wisItemActie}>
          <input type="hidden" name="id" value={rij.id} />
          <button type="submit" className="stil klein">
            Wissen
          </button>
        </form>
        <Link href={`${GEHEUGEN}/kaart/${rij.id}`} className="knop stil klein">
          Klopt niet
        </Link>
      </div>
    </li>
  );

  const vanIemand = (regel: Chatregel) => (
    <li key={regel.id} className={regel.persoon_id === ik ? "beurt ik" : "beurt"}>
      <div className="ballon">
        {regel.tekst.split(/\n{2,}/).map((alinea, index) => (
          <p key={index}>{alinea}</p>
        ))}
      </div>
      <span className="hulp">
        {[regel.persoon_id === ik ? "" : naam(regel.persoon_id), uur(regel.created_at), regel.staat !== "klaar" && snel && aangesproken(regel.tekst) ? "de hub leest het…" : ""].filter(Boolean).join(" · ")}
      </span>
      {regel.persoon_id === ik && !regel.bron_id ? (
        <form action={wisBerichtActie}>
          <input type="hidden" name="id" value={regel.id} />
          <button type="submit" className="stil klein">
            Wissen
          </button>
        </form>
      ) : null}
    </li>
  );

  const vanDeHub = (regel: Chatregel) => {
    const gemaakt = regel.bewijs.kaarten.flatMap((rij) => (kaart.has(rij.id) ? [{ rij: kaart.get(rij.id)!, wat: rij.wat }] : []));
    const vergeten = regel.bewijs.vergeten.flatMap((id) => (kaart.has(id) ? [kaart.get(id)!] : []));
    const voorstel = regel.bewijs.voorstel;
    const gewist = regel.bewijs.kaarten.length > 0 && gemaakt.length === 0;
    return (
      <li key={regel.id} className="beurt hub">
        <div className="ballon">
          {regel.tekst ? regel.tekst.split(/\n+/).map((alinea, index) => <p key={index}>{alinea}</p>) : null}
          {regel.punten.some((punt) => punt.soort === "niemand") ? (
            <ul className="bewijs">
              {regel.punten
                .filter((punt) => punt.soort === "niemand")
                .map((punt) => {
                  const rij = kaart.get(punt.kaart_id);
                  return (
                    <li key={`${punt.kaart_id}-${punt.dag}`}>
                      <strong>{punt.titel}</strong>
                      {punt.genomen ? (
                        <span className="hulp">{punt.genomen} neemt dit.</span>
                      ) : rij && !rij.opgevolgd_door && !rij.draagt_soort && !rij.herhaling ? (
                        <form action={neemPuntActie} className="knoppenrij">
                          <input type="hidden" name="id" value={regel.id} />
                          <input type="hidden" name="kaart" value={punt.kaart_id} />
                          <button type="submit" className="klein">
                            Ik neem het
                          </button>
                        </form>
                      ) : rij?.herhaling && !rij.draagt_soort ? (
                        <span className="hulp">
                          Dit komt terug: zeg hier wie het neemt, of pas het aan op de <Link href={`${GEHEUGEN}/kaart/${rij.id}`}>kaart</Link>.
                        </span>
                      ) : null}
                    </li>
                  );
                })}
            </ul>
          ) : null}
          {gemaakt.length > 0 ? (
            <>
              <h3>Onthouden uit jullie gesprek</h3>
              <ul className="bewijs">{gemaakt.map(({ rij, wat }) => item(rij, wat === "bijgewerkt" ? "bijgewerkt" : undefined))}</ul>
            </>
          ) : null}
          {regel.bewijs.botsingen.length > 0 ? (
            <>
              <h3>Let op: dit botst</h3>
              <ul className="bewijs botsingen">
                {regel.bewijs.botsingen.map((zin) => (
                  <li key={zin}>{zin}</li>
                ))}
              </ul>
            </>
          ) : null}
          {vergeten.length > 0 ? (
            <>
              <h3>Willen jullie dit vergeten?</h3>
              <p className="hulp">De hub wist niets zelf. Wissen kan je niet terugdraaien.</p>
              <ul className="bewijs">{vergeten.map((rij) => item(rij))}</ul>
            </>
          ) : null}
          {voorstel ? (
            <>
              <h3>Voorstel: de afspraak wijzigen vanaf {dagTekst(voorstel.vanaf)}</h3>
              <ul className="bewijs">
                {voorstel.regels.map((wijziging) => (
                  <li key={`${wijziging.taak_id}-${wijziging.fase}`}>
                    <strong>{taken.find((taak) => taak.id === wijziging.taak_id)?.naam ?? "Een taak die niet meer bestaat"}</strong>
                    <span className="hulp">
                      {FASENAMEN[wijziging.fase].toLowerCase()}: {dragernaam(wijziging.van, personen)} → {dragernaam(wijziging.naar, personen)}
                    </span>
                  </li>
                ))}
              </ul>
              {voorstel.staat === "open" ? (
                <div className="knoppenrij">
                  <form action={beslisVoorstelActie}>
                    <input type="hidden" name="id" value={regel.id} />
                    <input type="hidden" name="keuze" value="ja" />
                    <button type="submit">Bevestigen</button>
                  </form>
                  <form action={beslisVoorstelActie}>
                    <input type="hidden" name="id" value={regel.id} />
                    <input type="hidden" name="keuze" value="nee" />
                    <button type="submit" className="stil">
                      Niet doen
                    </button>
                  </form>
                </div>
              ) : (
                <p className="hulp">{voorstel.staat === "bevestigd" ? "Bevestigd: de afspraak is gewijzigd." : "Niet gedaan: de afspraak bleef zoals ze was."}</p>
              )}
            </>
          ) : null}
          {gewist ? <p className="hulp">Wat hier onthouden was, is gewist.</p> : null}
        </div>
        <span className="hulp">De hub · {uur(regel.created_at)}</span>
      </li>
    );
  };

  return (
    <>
      <h1>Gezinschat</h1>
      <p className="inleiding">{[...volwassenen.map((persoon) => persoon.naam), "de hub"].join(", ")}. De hub leest mee en zwijgt, tot je “hub, …” zegt of hij iets onthield.</p>

      {melding ? <div className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{melding}</div> : null}
      {!sleutel ? <div className="melding fout">De AI-dienst staat nog niet aan: de sleutel ontbreekt. Jullie berichten komen gewoon aan; de hub leest ze zodra ze aanstaat.</div> : null}

      {regels.length === 0 ? (
        <div className="kaart">
          <p className="leeg">Nog niets gezegd. Spreek hier af wie wat doet; de hub onthoudt het.</p>
        </div>
      ) : (
        <ol className="gesprek" aria-label="De gezinschat">
          {regels.map((regel) => (regel.rol === "gebruiker" ? vanIemand(regel) : vanDeHub(regel)))}
        </ol>
      )}
      <Bijhouden regels={regels.length} snel={snel} />

      <form action={stuurActie} className="kaart chatveld">
        <label htmlFor="bericht">Wat wil je zeggen</label>
        <textarea id="bericht" name="bericht" maxLength={MAX_BERICHT} placeholder="Zeg iets tegen elkaar, of “hub, …”" required />
        <div className="knoppenrij">
          <button type="submit">Versturen</button>
        </div>
        <p className="hulp">
          Iedereen in het gezin leest dit. De hub leest als het {Math.round(STIL_SECONDEN / 60)} minuten stil is, en meteen als je hem aanspreekt. Iets enkel voor jou zeg je in je eigen <Link href={CHAT}>chat</Link>: wat daar “enkel voor mij” is, komt hier nooit.
        </p>
      </form>
    </>
  );
}
