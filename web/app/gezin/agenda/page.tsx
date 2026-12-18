import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding } from "@/components/jandra/melding";
import { Feiten, Paginakop, Paneel, Stappen, Veld, Vinkveld } from "@/components/jandra/paneel";
import { Dragerlabel } from "@/components/jandra/persoonsteken";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

  const hulp = "text-sm text-muted-foreground";
  const tussen = "font-heading text-base font-semibold";

  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop titel="Agenda" onder={`${hub.De} zet jullie afspraken in een eigen agenda “${AGENDANAAM}” in je Google Agenda, zodat je ze ziet waar je al kijkt. Elk koppelt voor zichzelf, en kan dat altijd weer losmaken.`} />
      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}

      <Paneel titel="Mijn Google Agenda" id="mijn">
        <div className="flex flex-col gap-4">
          {mijn ? (
            <>
              {mijn.staat === "verlopen" ? <Melding soort="let-op">De toestemming is verlopen of ingetrokken. {hub.De} werkt je agenda niet meer bij tot je opnieuw koppelt.</Melding> : null}
              <Feiten
                rijen={[
                  ["Gekoppeld met", mijn.account || "je Google-account"],
                  [`In de agenda ${AGENDANAAM}`, `${aantal === 1 ? "1 afspraak" : `${aantal} afspraken`}${mijn.wacht > 0 ? `, nog ${mijn.wacht} volgen` : ""}`],
                  ["Laatst bijgewerkt", mijn.laatste_ronde ? moment(mijn.laatste_ronde) : "nog niet"],
                  [
                    "Wanneer je bezet bent",
                    mijn.leest_bezet ? (
                      <>
                        leest {hub.de}, voor{" "}
                        <Link href={WEEK} className="underline underline-offset-2">
                          de planning
                        </Link>
                      </>
                    ) : (
                      `leest ${hub.de} niet`
                    ),
                  ],
                ]}
              />
              {mijn.laatste_fout ? <Melding soort="fout">De laatste ronde mislukte: {mijn.laatste_fout}</Melding> : null}
              <p className={hulp}>
                {hub.De} werkt de agenda om het kwartier bij, in twee richtingen. Wijzig je in Google de titel, de dag of het uur van een afspraak in de agenda {AGENDANAAM}, of zet je er zelf een afspraak bij, dan neemt {hub.de} dat over als kaart voor het hele gezin. Wat je in Google wist, zet {hub.de} terug: wissen doe je in {hub.de}.
              </p>
              {mijn.staat === "actief" ? (
                <form action={werkBijActie}>
                  <Button type="submit">Nu bijwerken</Button>
                </form>
              ) : null}
              <div className="flex flex-col gap-2 border-t pt-4">
                <h3 className={tussen}>Ontkoppelen</h3>
                <p className={hulp}>{hub.De} trekt de toestemming in bij Google en wist wat ze over je koppeling bijhield.</p>
                <div className="flex flex-wrap gap-2">
                  <form action={ontkoppelActie}>
                    <input type="hidden" name="agenda_weg" value="nee" />
                    <Button type="submit" variant="outline" className="h-auto min-h-10 py-1.5 whitespace-normal">
                      Ontkoppelen, agenda laten staan
                    </Button>
                  </form>
                  <form action={ontkoppelActie}>
                    <input type="hidden" name="agenda_weg" value="ja" />
                    <Button type="submit" variant="destructive" className="h-auto min-h-10 py-1.5 whitespace-normal">
                      Ontkoppelen en agenda {AGENDANAAM} wissen
                    </Button>
                  </form>
                </div>
              </div>
            </>
          ) : null}

          {!mijn || mijn.staat === "verlopen" ? (
            kan ? (
              <form action={koppelActie} className={`flex flex-col gap-3 ${mijn ? "border-t pt-4" : ""}`}>
                <h3 className={tussen}>{mijn ? "Opnieuw koppelen" : `Wat ${hub.de} met je agenda doet`}</h3>
                <dl className="flex flex-col divide-y text-sm">
                  {(
                    [
                      [`maakt één eigen agenda “${AGENDANAAM}”`, "Enkel daarin schrijft en leest ze: de afspraken en ritmes die jij in Gezin mag zien. Wat je er zelf in zet of wijzigt, wordt een kaart voor het hele gezin."],
                      ["leest je andere agenda’s niet", `Titels, plaatsen en genodigden van je eigen afspraken ziet ${hub.de} nooit. Daar vraagt ze Google geen toestemming voor.`],
                      ["ziet wanneer je bezet bent, als je dat aanvinkt", "Enkel begin en einde. Het gezin ziet die blokken in de planning. Ze worden niet bewaard en gaan niet naar de AI-dienst."],
                      ["bewaart je toestemming versleuteld", "Ontkoppelen trekt ze in bij Google en wist ze hier."],
                    ] as const
                  ).map(([wat, betekent]) => (
                    <div key={wat} className="grid gap-0.5 py-2.5 first:pt-0 last:pb-0 breed:grid-cols-[15rem_1fr] breed:gap-4">
                      <dt className="font-semibold">
                        {hub.De} {wat}
                      </dt>
                      <dd className="m-0 text-muted-foreground">{betekent}</dd>
                    </div>
                  ))}
                </dl>
                <div>
                  <Vinkveld name="bezet" value="ja" defaultChecked>
                    Laat {hub.de} ook zien wanneer ik bezet ben
                  </Vinkveld>
                  <Vinkveld name="akkoord" value="ja" required>
                    Ik heb dit gelezen en wil mijn Google Agenda koppelen
                  </Vinkveld>
                </div>
                <Button type="submit" className="self-start">
                  Koppel mijn Google Agenda
                </Button>
                <p className="text-xs text-muted-foreground">Je gaat naar Google om toestemming te geven en komt daarna hier terug.</p>
              </form>
            ) : (
              <p className={hulp}>
                Koppelen kan nog niet: {hub.de} kent geen client van Google{terug ? "" : " en geen eigen adres"}. {beheerder ? "Zie hieronder." : "De hoofdbeheerder stelt dat in."}
              </p>
            )
          ) : null}
        </div>
      </Paneel>

      {anderen.length > 0 ? (
        <Paneel titel="In het gezin" id="gezin">
          <ul className="flex flex-col gap-2 text-sm">
            {anderen.map((persoon) => {
              const koppeling = koppelingen.find((rij) => rij.persoon_id === persoon.id);
              return (
                <li key={persoon.id} className="flex flex-wrap items-center gap-2">
                  <Dragerlabel naam={persoon.naam} kleur={persoon.kleur} />
                  <span>{koppeling ? (koppeling.staat === "actief" ? "heeft gekoppeld" : "moet opnieuw koppelen") : "heeft niet gekoppeld. Dat beslist elk voor zichzelf."}</span>
                </li>
              );
            })}
          </ul>
        </Paneel>
      ) : null}

      {beheerder ? (
        <Paneel titel="Instellen" id="instellen">
          <div className="flex flex-col gap-4">
            <Stappen>
              <li>Zet in het project bij Google de “Google Calendar API” aan.</li>
              <li>
                Voeg bij de client het terugkeeradres toe: <strong>{terug ?? "het adres van de app, gevolgd door /api/gezin/google/terug"}</strong>.
              </li>
              <li>Voeg bij “Data Access” de twee toestemmingen toe: calendar.app.created en calendar.freebusy.</li>
              <li>Staat het project op “Testing”, dan verloopt elke koppeling na zeven dagen. Zet het op “In production”.</li>
            </Stappen>
            <p className={hulp}>
              {eigenClient.aanwezig ? `${hub.De} gebruikt een eigen client: ${eigenClient.zichtbaar}.` : `${hub.De} gebruikt de client waarmee jullie aanmelden. Een andere client gebruiken kan hieronder; meestal is dat niet nodig.`}
            </p>
            <form action={bewaarClientActie} className="flex flex-col gap-3">
              <Veld naam="Client-ID" voor="client_id">
                <Input id="client_id" name="client_id" type="text" autoComplete="off" spellCheck={false} maxLength={220} placeholder="….apps.googleusercontent.com" required />
              </Veld>
              <Veld naam="Clientgeheim" voor="client_geheim">
                <Input id="client_geheim" name="client_geheim" type="password" autoComplete="off" spellCheck={false} maxLength={200} required />
              </Veld>
              <Button type="submit" className="self-start">
                {eigenClient.aanwezig ? "Vervangen" : "Bewaren"}
              </Button>
            </form>
            {eigenClient.aanwezig ? (
              <form action={wisClientActie}>
                <Button type="submit" size="sm" variant="destructive">
                  Eigen client wissen
                </Button>
              </form>
            ) : null}
          </div>
        </Paneel>
      ) : null}
    </div>
  );
}
