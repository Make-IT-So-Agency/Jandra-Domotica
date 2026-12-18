import type { Metadata } from "next";
import Link from "next/link";

import { CalendarClock, TriangleAlert } from "lucide-react";

import { GeenToegang } from "@/components/geen-toegang";
import { Ballonkop } from "@/components/jandra/ballon";
import { Kaartlijst, Kaartrij } from "@/components/jandra/kaartrij";
import { Paginakop, Paneel } from "@/components/jandra/paneel";
import { Dragerlabel } from "@/components/jandra/persoonsteken";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import { bezetOp, botstMet } from "@/lib/gezin/agenda";
import { bezetVan, lijstKoppelingen } from "@/lib/gezin/agenda-opslag";
import { GEHEUGEN, extraTekst } from "@/lib/gezin/geheugen";
import { lijstKaarten } from "@/lib/gezin/geheugen-opslag";
import { lijstDragers, lijstPersonen } from "@/lib/gezin/opslag";
import { REACTIENAMEN, plus } from "@/lib/gezin/signalen";
import { gedragenSinds, lijstVoorOverleg, type Overlegpunt } from "@/lib/gezin/signalen-opslag";
import { WEEK, dagnaam, maandagVan, weekbeeld } from "@/lib/gezin/week";
import { gezinslid } from "@/lib/toegang";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "De week" };

export default async function Weekpagina({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const dag = vandaag();
  const volgende = week === "volgende";
  const maandag = plus(maandagVan(dag), volgende ? 7 : 0);
  const [kaarten, dragers, personen, overleg, gedragen] = await Promise.all([
    lijstKaarten(lid.persoon.id),
    lijstDragers(),
    lijstPersonen(),
    lijstVoorOverleg(lid.persoon.id),
    gedragenSinds(lid.persoon.id, maandagVan(dag)),
  ]);
  const dagen = weekbeeld(kaarten, maandag, dragers, personen);
  const naam = (id: string) => personen.find((persoon) => persoon.id === id)?.naam ?? "iemand";
  const kleur = (drager: string) => personen.find((persoon) => persoon.naam === drager)?.kleur ?? null;
  const samen = dagen.flatMap((weekdag) => weekdag.items.filter((item) => item.samen || !item.drager).map((item) => ({ ...item, dag: weekdag.dag })));
  const volwassenen = personen.filter((persoon) => persoon.soort === "volwassene");
  // Wanneer wie koppelde bezet is: nu gevraagd aan Google, nergens bewaard.
  const gekoppeld = (await lijstKoppelingen().catch(() => [])).filter((koppeling) => koppeling.staat === "actief" && koppeling.leest_bezet);
  const bezet = await Promise.all(
    gekoppeld.map(async (koppeling) => ({ naam: naam(koppeling.persoon_id), blokken: await bezetVan(koppeling.persoon_id, maandag, plus(maandag, 6)) })),
  );
  const bezetVoor = (drager: string) => bezet.find((rij) => rij.naam === drager)?.blokken ?? [];

  const punt = ({ signaal, kaart, voor }: Overlegpunt) => (
    <Kaartrij
      plat
      key={signaal.id}
      titel={kaart.titel}
      href={`${GEHEUGEN}/kaart/${kaart.id}`}
      onder={signaal.reactie ? `${naam(voor)}: ${REACTIENAMEN[signaal.reactie].toLowerCase()}` : `staat sinds ${dagTekst(signaal.tonen_vanaf)} bij ${naam(voor)}`}
    />
  );

  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop titel="De week" onder={`${dagTekst(maandag)} tot ${dagTekst(plus(maandag, 6))}. De week van het hele gezin, met wie wat draagt.`} />
      <nav className="inline-flex gap-1 self-start rounded-xl border bg-card p-1" aria-label="Welke week">
        <Link className={buttonVariants({ variant: volgende ? "ghost" : "default", size: "sm" })} href={WEEK} aria-current={volgende ? undefined : "page"}>
          Deze week
        </Link>
        <Link className={buttonVariants({ variant: volgende ? "default" : "ghost", size: "sm" })} href={`${WEEK}?week=volgende`} aria-current={volgende ? "page" : undefined}>
          Volgende week
        </Link>
      </nav>

      <Paneel titel="Agenda" id="agenda">
        <ul className="flex flex-col divide-y">
          {dagen.map((weekdag) => (
            <li key={weekdag.dag} className={cn("grid gap-1.5 py-3 first:pt-0 last:pb-0 breed:grid-cols-[8.5rem_1fr] breed:gap-4", weekdag.dag === dag && "-mx-2 rounded-lg border-transparent bg-secondary/60 px-2 first:pt-3 last:pb-3")}>
              <div className="flex items-baseline gap-2 breed:flex-col breed:gap-0">
                <span className="font-heading text-sm font-semibold first-letter:uppercase">{dagnaam(weekdag.dag)}</span>
                <span className="text-xs text-muted-foreground">
                  {dagTekst(weekdag.dag).slice(0, 5)}
                  {weekdag.dag === dag ? " · vandaag" : ""}
                </span>
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                {weekdag.items.length === 0 ? (
                  <span className="text-sm text-muted-foreground">niets</span>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {weekdag.items.map((item) => {
                      const extra = extraTekst(item.kaart, personen);
                      const botst = !item.samen && botstMet(bezetVoor(item.drager), weekdag.dag, item.kaart.tijdstip);
                      return (
                        <li key={item.kaart.id} className="flex flex-col gap-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            {item.kaart.tijdstip ? <span className="text-sm font-semibold tabular-nums">{item.kaart.tijdstip.slice(0, 5)}</span> : null}
                            <Link href={`${GEHEUGEN}/kaart/${item.kaart.id}`} className="text-sm font-medium underline-offset-4 hover:underline">
                              {item.kaart.titel}
                            </Link>
                            <Dragerlabel naam={item.drager || "niemand"} kleur={item.samen ? null : kleur(item.drager)} niemand={!item.drager} />
                          </div>
                          {extra ? <span className="text-xs text-muted-foreground">{extra}</span> : null}
                          {botst ? (
                            <span className="flex items-center gap-1 text-xs font-semibold text-let-op">
                              <TriangleAlert className="size-3.5" aria-hidden="true" />
                              botst: {item.drager} is dan bezet
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {bezet.map((rij) => {
                  const blokken = bezetOp(rij.blokken, weekdag.dag);
                  return blokken.length > 0 ? (
                    <span key={rij.naam} className="flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarClock className="size-3.5" aria-hidden="true" />
                      {rij.naam} bezet: {blokken.join(", ")}
                    </span>
                  ) : null;
                })}
              </div>
            </li>
          ))}
        </ul>
      </Paneel>

      <Paneel titel="Voor jullie weekoverleg" id="overleg">
        {samen.length + overleg.bleefLiggen.length + overleg.kanNiet.length === 0 ? (
          <p className="text-sm text-muted-foreground">Niets te bespreken. Een kwartier gewonnen.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {samen.length > 0 ? (
              <>
                <Ballonkop>Wie neemt dit?</Ballonkop>
                <Kaartlijst plat>
                  {samen.map((item) => (
                    <Kaartrij plat key={`${item.kaart.id}-${item.dag}`} titel={item.kaart.titel} href={`${GEHEUGEN}/kaart/${item.kaart.id}`} onder={`${dagnaam(item.dag)} · ${item.samen ? "samen gedragen" : "niemand draagt het"}`} />
                  ))}
                </Kaartlijst>
              </>
            ) : null}
            {overleg.bleefLiggen.length > 0 ? (
              <>
                <Ballonkop>Bleef liggen</Ballonkop>
                <Kaartlijst plat>{overleg.bleefLiggen.map(punt)}</Kaartlijst>
              </>
            ) : null}
            {overleg.kanNiet.length > 0 ? (
              <>
                <Ballonkop>Kon niet</Ballonkop>
                <Kaartlijst plat>{overleg.kanNiet.map(punt)}</Kaartlijst>
              </>
            ) : null}
          </div>
        )}
      </Paneel>

      <Paneel titel="Gedragen deze week" id="gedragen" uitleg="Wat elk afvinkte sinds maandag. Informatie voor jullie twee, geen score.">
        <div className="grid gap-4 sm:grid-cols-2">
          {volwassenen.map((persoon) => {
            const lijst = gedragen.get(persoon.id) ?? [];
            return (
              <div key={persoon.id} className="flex flex-col gap-2">
                <h3>
                  <Dragerlabel naam={persoon.naam} kleur={persoon.kleur} />
                </h3>
                {lijst.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nog niets afgevinkt.</p>
                ) : (
                  <ul className="flex flex-col gap-1 text-sm">
                    {lijst.map((titel) => (
                      <li key={titel} className="flex gap-2 before:text-primary before:content-['✓']">
                        {titel}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </Paneel>
    </div>
  );
}
