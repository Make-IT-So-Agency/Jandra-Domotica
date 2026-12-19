import type { Metadata } from "next";

import { GeenToegang } from "@/components/geen-toegang";
import { Kaartlijst, Kaartrij } from "@/components/jandra/kaartrij";
import { Melding } from "@/components/jandra/melding";
import { Paginakop, Paneel, Vinkveld } from "@/components/jandra/paneel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

  const hulp = "text-xs text-muted-foreground";

  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop titel="Meldingen" onder="Een bundel ’s ochtends en ’s avonds, op zondagavond de week, en meteen een seintje als er in het gesprek iets voor jou gebeurt. Jij kiest wat je krijgt." />

      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}
      {!aan ? (
        <form action={zetMeldingenAanActie} className="flex flex-col gap-2">
          <Melding soort="fout">
            {!stand.adres
              ? "Meldingen kunnen hier niet aan: de app heeft geen adres dat met https begint (AUTH_URL)."
              : stand.bron === "onleesbaar"
                ? "De sleutels voor de meldingen zijn niet meer te lezen (AUTH_SECRET is gewijzigd). Maak nieuwe; daarna zet elk toestel meldingen opnieuw aan."
                : "Meldingen staan nog niet aan op de server."}{" "}
            {stand.adres && !beheerder ? "De hoofdbeheerder zet ze één keer aan voor het hele gezin." : ""} {mailStaatAan() ? "Tot dan komt de bundel per mail." : ""}
          </Melding>
          {stand.adres && beheerder ? (
            <Button type="submit" className="self-start">
              Meldingen aanzetten voor het gezin
            </Button>
          ) : null}
        </form>
      ) : null}

      <Paneel titel="Dit toestel" id="dit-toestel">
        <div className="flex flex-col gap-3">
          {aan && sleutel ? <Toestelknop sleutel={sleutel} bekend={toestellen.map((toestel) => toestel.eindpunt)} /> : <p className="text-sm text-muted-foreground">Zodra meldingen aanstaan op de server, kan je ze hier aanzetten voor dit toestel.</p>}
          <p className={hulp}>Op je gsm zet je Jandra best eerst op je beginscherm: in het menu van je browser, “Toevoegen aan beginscherm” of “App installeren”. Dan opent {hub.de} als een app.</p>
        </div>
      </Paneel>

      <Paneel titel="Jouw toestellen" id="toestellen">
        {toestellen.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nog geen toestel. {instellingen.mail && mailStaatAan() ? "Tot dan krijg je de bundel per mail." : ""}</p>
        ) : (
          <div className="flex flex-col gap-4">
            <Kaartlijst plat>
              {toestellen.map((toestel) => {
                const stand = toestelstand(toestel);
                return (
                  <Kaartrij
                    plat
                    key={toestel.id}
                    titel={toestel.naam || "Toestel"}
                    vlag={stand === "hapert" ? <Badge variant="destructive">hapert</Badge> : null}
                    onder={[
                      stand === "hapert" ? "" : STANDNAMEN[stand],
                      toestel.laatst_gelukt ? `laatst gelukt op ${moment(toestel.laatst_gelukt)}` : "",
                      stand === "hapert" && toestel.laatst_mislukt ? `mislukt op ${moment(toestel.laatst_mislukt)}` : "",
                      `aangezet op ${moment(toestel.created_at)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    knoppen={
                      <form action={wisToestelActie}>
                        <input type="hidden" name="id" value={toestel.id} />
                        <Button type="submit" size="sm" variant="outline">
                          Weghalen
                        </Button>
                      </form>
                    }
                  >
                    {stand === "hapert" && toestel.laatste_fout ? toestel.laatste_fout : null}
                  </Kaartrij>
                );
              })}
            </Kaartlijst>
            <form action={stuurTestActie}>
              <Button type="submit" variant="outline">
                Stuur een testmelding
              </Button>
            </form>
          </div>
        )}
      </Paneel>

      <Paneel titel="Wat je krijgt" id="watjekrijgt">
        <form action={bewaarInstellingenActie} className="flex flex-col gap-1">
          <p className="text-sm font-semibold">De bundel</p>
          <Vinkveld name="ochtend" value="ja" defaultChecked={instellingen.ochtend}>
            ’s Ochtends, rond 7 uur: wat vandaag speelt
          </Vinkveld>
          <Vinkveld name="avond" value="ja" defaultChecked={instellingen.avond}>
            ’s Avonds, rond 19 uur: wat morgen komt
          </Vinkveld>
          <Vinkveld name="week" value="ja" defaultChecked={instellingen.week}>
            Op zondagavond: de week staat klaar, voor jullie overleg
          </Vinkveld>
          <Vinkveld name="mail" value="ja" defaultChecked={instellingen.mail}>
            <span className="[overflow-wrap:anywhere]">Een mail naar {lid.gebruiker.email} als de melding op geen enkel toestel aankomt</span>
          </Vinkveld>
          {instellingen.mail && !mailStaatAan() ? <p className={hulp}>Mail versturen staat nog niet aan op de server.</p> : null}
          <p className="mt-3 text-sm font-semibold">Meteen, als er iets in het gesprek gebeurt</p>
          <Vinkveld name="vraag" value="ja" defaultChecked={instellingen.vraag}>
            Een vraag aan jou, met ja en nee op de melding
          </Vinkveld>
          <Vinkveld name="toewijzing" value="ja" defaultChecked={instellingen.toewijzing}>
            Iemand zet iets op jou, met “Ok, ik neem het” en “Dat gaat niet”
          </Vinkveld>
          <Vinkveld name="antwoord" value="ja" defaultChecked={instellingen.antwoord}>
            De ander antwoordt op je vraag, of neemt of weigert wat je op hem zette
          </Vinkveld>
          <Vinkveld name="assistent" value="ja" defaultChecked={instellingen.assistent}>
            {hub.De} ziet iets dat botst, stelt een wijziging van de afspraak voor, of antwoordt terwijl je het gesprek al sloot
          </Vinkveld>
          <Vinkveld name="reactie" value="ja" defaultChecked={instellingen.reactie}>
            De ander antwoordt op een bericht van jou of reageert erop met een emoji: elke keer, met jouw bericht erbij
          </Vinkveld>
          <Vinkveld name="bericht" value="ja" defaultChecked={instellingen.bericht}>
            Een nieuw bericht van de ander: één melding, daarna stil tot je kwam kijken
          </Vinkveld>
          <p className={hulp}>Wie je met een apenstaartje noemt, bereikt je altijd. Al de rest zwijgt tussen 22 en 7 uur en zit dan in de bundel van de ochtend. Wat {hub.de} enkel onthoudt, geeft geen melding.</p>
          <Button type="submit" className="mt-2 self-start">
            Bewaren
          </Button>
        </form>
      </Paneel>

      {meldingen.length > 0 ? (
        <Paneel titel="Laatst verstuurd" id="verstuurd">
          <Kaartlijst plat>
            {meldingen.map((rij) => (
              <Kaartrij
                plat
                key={`${rij.created_at}-${rij.soort}`}
                titel={`${dagTekst(rij.dag)} · ${MELDNAMEN[rij.soort]}`}
                vlag={rij.kanaal === "geen" ? <Badge variant="destructive">niet bezorgd</Badge> : null}
                onder={[rij.kanaal === "geen" ? "" : KANAALNAMEN[rij.kanaal], rij.aantal > 0 ? (rij.aantal === 1 ? "1 ding" : `${rij.aantal} dingen`) : "", moment(rij.created_at)].filter(Boolean).join(" · ")}
              >
                {rij.fout || null}
              </Kaartrij>
            ))}
          </Kaartlijst>
        </Paneel>
      ) : null}
    </div>
  );
}
