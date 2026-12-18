import type { Metadata } from "next";

import { GeenToegang } from "@/components/geen-toegang";
import { dagTekst } from "@/lib/gezin/afspraak";
import { MELDNAMEN, toestelstand } from "@/lib/gezin/meldingen";
import { laatsteMeldingen, leesInstellingen, lijstToestellen, meldingenStaanAan, meldsleutelstand, publiekeSleutel } from "@/lib/gezin/meldingen-opslag";
import { mailStaatAan } from "@/lib/mail";
import { gezinslid } from "@/lib/toegang";

import { isHoofdbeheerder } from "@/lib/rollen";

import { bewaarInstellingenActie, stuurTestActie, wisToestelActie, zetMeldingenAanActie } from "./acties";
import { Toestelknop } from "./toestelknop";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Meldingen" };

const moment = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }).format(new Date(tijd));
const STANDNAMEN = { werkt: "werkt", nieuw: "nog niets gestuurd", hapert: "hapert" } as const;
const KANAALNAMEN = { toestel: "op je toestel", mail: "per mail", geen: "niet bezorgd", bezig: "onderweg" } as const;

export default async function Meldingenpagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const hub = await leesHub();
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const [toestellen, instellingen, meldingen] = await Promise.all([lijstToestellen(lid.persoon.id), leesInstellingen(lid.persoon.id), laatsteMeldingen(lid.persoon.id)]);
  const [aan, sleutel, stand] = await Promise.all([meldingenStaanAan(), publiekeSleutel(), meldsleutelstand()]);
  const beheerder = isHoofdbeheerder(lid.gebruiker);

  return (
    <>
      <h1>Meldingen</h1>
      <p className="inleiding">Hoogstens twee per dag: ’s ochtends wat vandaag speelt, ’s avonds wat morgen komt. Is er niets, dan komt er niets. Op zondagavond komt De week erbij.</p>

      {melding ? <div className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</div> : null}
      {!aan ? (
        <form action={zetMeldingenAanActie} className="melding fout">
          <span>
            {!stand.adres
              ? "Meldingen kunnen hier niet aan: de app heeft geen adres dat met https begint (AUTH_URL)."
              : stand.bron === "onleesbaar"
                ? "De sleutels voor de meldingen zijn niet meer te lezen (AUTH_SECRET is gewijzigd). Maak nieuwe; daarna zet elk toestel meldingen opnieuw aan."
                : "Meldingen staan nog niet aan op de server."}{" "}
            {stand.adres && !beheerder ? "De hoofdbeheerder zet ze één keer aan voor het hele gezin." : ""} {mailStaatAan() ? "Tot dan komt de bundel per mail." : ""}
          </span>
          {stand.adres && beheerder ? <button type="submit">Meldingen aanzetten voor het gezin</button> : null}
        </form>
      ) : null}

      <section className="kaart vandaagblok" aria-labelledby="dit-toestel">
        <h2 id="dit-toestel">Dit toestel</h2>
        {aan && sleutel ? <Toestelknop sleutel={sleutel} bekend={toestellen.map((toestel) => toestel.eindpunt)} /> : <p className="hulp">Zodra meldingen aanstaan op de server, kan je ze hier aanzetten voor dit toestel.</p>}
        <p className="hulp">Op je gsm zet je Jandra best eerst op je beginscherm: in het menu van je browser, “Toevoegen aan beginscherm” of “App installeren”. Dan opent {hub.de} als een app.</p>
      </section>

      <section className="kaart vandaagblok" aria-labelledby="toestellen">
        <h2 id="toestellen">Jouw toestellen</h2>
        {toestellen.length === 0 ? (
          <p className="leeg">Nog geen toestel. {instellingen.mail && mailStaatAan() ? "Tot dan krijg je de bundel per mail." : ""}</p>
        ) : (
          <>
            <ul className="signalen">
              {toestellen.map((toestel) => {
                const stand = toestelstand(toestel);
                return (
                  <li key={toestel.id} className={stand === "hapert" ? "signaal te-laat" : "signaal"}>
                    <div>
                      <strong>{toestel.naam || "Toestel"}</strong>
                      <span className="hulp">
                        {[
                          STANDNAMEN[stand],
                          toestel.laatst_gelukt ? `laatst gelukt op ${moment(toestel.laatst_gelukt)}` : "",
                          stand === "hapert" && toestel.laatst_mislukt ? `mislukt op ${moment(toestel.laatst_mislukt)}` : "",
                          `aangezet op ${moment(toestel.created_at)}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      {stand === "hapert" && toestel.laatste_fout ? <p>{toestel.laatste_fout}</p> : null}
                    </div>
                    <form action={wisToestelActie} className="knoppenrij">
                      <input type="hidden" name="id" value={toestel.id} />
                      <button type="submit" className="stil klein">
                        Weghalen
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>
            <form action={stuurTestActie} style={{ marginTop: 14 }}>
              <button type="submit" className="stil">
                Stuur een testmelding
              </button>
            </form>
          </>
        )}
      </section>

      <form action={bewaarInstellingenActie} className="kaart vandaagblok">
        <h2>Wat je krijgt</h2>
        <label className="keuzevak">
          <input type="checkbox" name="ochtend" value="ja" defaultChecked={instellingen.ochtend} />
          ’s Ochtends, rond 7 uur: wat vandaag speelt
        </label>
        <label className="keuzevak">
          <input type="checkbox" name="avond" value="ja" defaultChecked={instellingen.avond} />
          ’s Avonds, rond 19 uur: wat morgen komt
        </label>
        <label className="keuzevak">
          <input type="checkbox" name="week" value="ja" defaultChecked={instellingen.week} />
          Op zondagavond: De week staat klaar, voor jullie overleg
        </label>
        <label className="keuzevak" style={{ marginBottom: 14 }}>
          <input type="checkbox" name="mail" value="ja" defaultChecked={instellingen.mail} />
          Een mail naar {lid.gebruiker.email} als de melding op geen enkel toestel aankomt
        </label>
        {instellingen.mail && !mailStaatAan() ? <p className="hulp">Mail versturen staat nog niet aan op de server.</p> : null}
        <button type="submit">Bewaren</button>
      </form>

      {meldingen.length > 0 ? (
        <section className="kaart vandaagblok" aria-labelledby="verstuurd">
          <h2 id="verstuurd">Laatst verstuurd</h2>
          <ul className="signalen">
            {meldingen.map((rij) => (
              <li key={`${rij.created_at}-${rij.soort}`} className={rij.kanaal === "geen" ? "signaal te-laat" : "signaal"}>
                <div>
                  <strong>
                    {dagTekst(rij.dag)} · {MELDNAMEN[rij.soort]}
                  </strong>
                  <span className="hulp">{[KANAALNAMEN[rij.kanaal], rij.aantal > 0 ? (rij.aantal === 1 ? "1 ding" : `${rij.aantal} dingen`) : "", moment(rij.created_at)].filter(Boolean).join(" · ")}</span>
                  {rij.fout ? <p>{rij.fout}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
