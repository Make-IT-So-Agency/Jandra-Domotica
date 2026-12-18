import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { AGENDANAAM, KLUIS_GOOGLECLIENT } from "@/lib/gezin/agenda";
import { koppelenKan, lijstKoppelingen, telAgendaitems, terugadres } from "@/lib/gezin/agenda-opslag";
import { kluisstand } from "@/lib/gezin/kluis";
import { lijstPersonen } from "@/lib/gezin/opslag";
import { WEEK } from "@/lib/gezin/week";
import { isHoofdbeheerder } from "@/lib/rollen";
import { gezinslid } from "@/lib/toegang";

import { bewaarClientActie, koppelActie, ontkoppelActie, werkBijActie, wisClientActie } from "./acties";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Agenda" };

const moment = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }).format(new Date(tijd));

export default async function Agendapagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const hub = await leesHub();
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const [koppelingen, personen, kan, eigenClient] = await Promise.all([lijstKoppelingen(), lijstPersonen(), koppelenKan(), kluisstand(KLUIS_GOOGLECLIENT)]);
  const mijn = koppelingen.find((koppeling) => koppeling.persoon_id === lid.persoon.id) ?? null;
  const aantal = mijn ? await telAgendaitems(lid.persoon.id) : 0;
  const anderen = personen.filter((persoon) => persoon.soort === "volwassene" && persoon.id !== lid.persoon.id);
  const beheerder = isHoofdbeheerder(lid.gebruiker);
  const terug = terugadres();

  return (
    <>
      <h1>Agenda</h1>
      <p className="inleiding">
        {hub.De} zet jullie afspraken in een eigen agenda “{AGENDANAAM}” in je Google Agenda, zodat je ze ziet waar je al kijkt. Elk koppelt voor zichzelf, en kan dat altijd weer losmaken.
      </p>
      {melding ? <p className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</p> : null}

      <section className="kaart vandaagblok" aria-labelledby="mijn">
        <h2 id="mijn">Mijn Google Agenda</h2>
        {mijn ? (
          <>
            {mijn.staat === "verlopen" ? (
              <p className="melding let-op">De toestemming is verlopen of ingetrokken. {hub.De} werkt je agenda niet meer bij tot je opnieuw koppelt.</p>
            ) : null}
            <div className="tabel-omhulsel">
              <table>
              <tbody>
                <tr>
                  <th scope="row">Gekoppeld met</th>
                  <td>{mijn.account || "je Google-account"}</td>
                </tr>
                <tr>
                  <th scope="row">In de agenda {AGENDANAAM}</th>
                  <td>
                    {aantal === 1 ? "1 afspraak" : `${aantal} afspraken`}
                    {mijn.wacht > 0 ? `, nog ${mijn.wacht} volgen` : ""}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Laatst bijgewerkt</th>
                  <td>{mijn.laatste_ronde ? moment(mijn.laatste_ronde) : "nog niet"}</td>
                </tr>
                <tr>
                  <th scope="row">Wanneer je bezet bent</th>
                  <td>{mijn.leest_bezet ? <>leest {hub.de}, voor <Link href={WEEK}>De week</Link></> : `leest ${hub.de} niet`}</td>
                </tr>
              </tbody>
              </table>
            </div>
            {mijn.laatste_fout ? <p className="melding fout">De laatste ronde mislukte: {mijn.laatste_fout}</p> : null}
            <p className="hulp">
              {hub.De} werkt de agenda om het kwartier bij, in twee richtingen. Wijzig je in Google de titel, de dag of het uur van een afspraak in de agenda {AGENDANAAM}, of zet je er zelf een afspraak bij, dan neemt {hub.de} dat over als kaart voor het hele gezin. Wat je in Google wist, zet {hub.de} terug: wissen doe je in {hub.de}.
            </p>
            <div className="knoppenrij">
              {mijn.staat === "actief" ? (
                <form action={werkBijActie}>
                  <button type="submit">Nu bijwerken</button>
                </form>
              ) : null}
            </div>
            <h3>Ontkoppelen</h3>
            <p className="hulp">{hub.De} trekt de toestemming in bij Google en wist wat ze over je koppeling bijhield.</p>
            <div className="knoppenrij">
              <form action={ontkoppelActie}>
                <input type="hidden" name="agenda_weg" value="nee" />
                <button type="submit" className="stil">
                  Ontkoppelen, agenda laten staan
                </button>
              </form>
              <form action={ontkoppelActie}>
                <input type="hidden" name="agenda_weg" value="ja" />
                <button type="submit" className="stil gevaar">
                  Ontkoppelen en agenda {AGENDANAAM} wissen
                </button>
              </form>
            </div>
          </>
        ) : null}

        {!mijn || mijn.staat === "verlopen" ? (
          kan ? (
            <form action={koppelActie} style={mijn ? { marginTop: 18 } : undefined}>
              <h3>{mijn ? "Opnieuw koppelen" : `Wat ${hub.de} met je agenda doet`}</h3>
              <div className="tabel-omhulsel">
                <table>
                <thead>
                  <tr>
                    <th scope="col">{hub.De}</th>
                    <th scope="col">Wat dat betekent</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>maakt één eigen agenda “{AGENDANAAM}”</td>
                    <td>Enkel daarin schrijft en leest ze: de afspraken en ritmes die jij in Gezin mag zien. Wat je er zelf in zet of wijzigt, wordt een kaart voor het hele gezin.</td>
                  </tr>
                  <tr>
                    <td>leest je andere agenda’s niet</td>
                    <td>Titels, plaatsen en genodigden van je eigen afspraken ziet {hub.de} nooit. Daar vraagt ze Google geen toestemming voor.</td>
                  </tr>
                  <tr>
                    <td>ziet wanneer je bezet bent, als je dat aanvinkt</td>
                    <td>Enkel begin en einde. Het gezin ziet die blokken in De week. Ze worden niet bewaard en gaan niet naar de AI-dienst.</td>
                  </tr>
                  <tr>
                    <td>bewaart je toestemming versleuteld</td>
                    <td>Ontkoppelen trekt ze in bij Google en wist ze hier.</td>
                  </tr>
                </tbody>
                </table>
              </div>
              <label className="keuzevak">
                <input type="checkbox" name="bezet" value="ja" defaultChecked /> Laat {hub.de} ook zien wanneer ik bezet ben
              </label>
              <label className="keuzevak">
                <input type="checkbox" name="akkoord" value="ja" required /> Ik heb dit gelezen en wil mijn Google Agenda koppelen
              </label>
              <div className="knoppenrij">
                <button type="submit">Koppel mijn Google Agenda</button>
              </div>
              <p className="hulp">Je gaat naar Google om toestemming te geven en komt daarna hier terug.</p>
            </form>
          ) : (
            <p className="leeg">Koppelen kan nog niet: {hub.de} kent geen client van Google{terug ? "" : " en geen eigen adres"}. {beheerder ? "Zie hieronder." : "De hoofdbeheerder stelt dat in."}</p>
          )
        ) : null}
      </section>

      {anderen.length > 0 ? (
        <section className="kaart vandaagblok" aria-labelledby="gezin">
          <h2 id="gezin">In het gezin</h2>
          <ul>
            {anderen.map((persoon) => {
              const koppeling = koppelingen.find((rij) => rij.persoon_id === persoon.id);
              return (
                <li key={persoon.id}>
                  <span className={`dragerchip ${persoon.kleur ?? "geen"}`}>{persoon.naam}</span>{" "}
                  {koppeling ? (koppeling.staat === "actief" ? "heeft gekoppeld" : "moet opnieuw koppelen") : "heeft niet gekoppeld. Dat beslist elk voor zichzelf."}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {beheerder ? (
        <section className="kaart vandaagblok" aria-labelledby="instellen">
          <h2 id="instellen">Instellen</h2>
          <ol className="hulp">
            <li>Zet in het project bij Google de “Google Calendar API” aan.</li>
            <li>
              Voeg bij de client het terugkeeradres toe: <strong>{terug ?? "het adres van de app, gevolgd door /api/gezin/google/terug"}</strong>.
            </li>
            <li>Voeg bij “Data Access” de twee toestemmingen toe: calendar.app.created en calendar.freebusy.</li>
            <li>Staat het project op “Testing”, dan verloopt elke koppeling na zeven dagen. Zet het op “In production”.</li>
          </ol>
          <p className="hulp">
            {eigenClient.aanwezig
              ? `${hub.De} gebruikt een eigen client: ${eigenClient.zichtbaar}.`
              : `${hub.De} gebruikt de client waarmee jullie aanmelden. Een andere client gebruiken kan hieronder; meestal is dat niet nodig.`}
          </p>
          <form action={bewaarClientActie}>
            <label htmlFor="client_id">Client-ID</label>
            <input id="client_id" name="client_id" type="text" autoComplete="off" spellCheck={false} maxLength={220} placeholder="….apps.googleusercontent.com" required />
            <label htmlFor="client_geheim">Clientgeheim</label>
            <input id="client_geheim" name="client_geheim" type="password" autoComplete="off" spellCheck={false} maxLength={200} required />
            <div className="knoppenrij">
              <button type="submit">{eigenClient.aanwezig ? "Vervangen" : "Bewaren"}</button>
            </div>
          </form>
          {eigenClient.aanwezig ? (
            <form action={wisClientActie} className="knoppenrij" style={{ marginTop: "0.75rem" }}>
              <button type="submit" className="stil klein gevaar">
                Eigen client wissen
              </button>
            </form>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
