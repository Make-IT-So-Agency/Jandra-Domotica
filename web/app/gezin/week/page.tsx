import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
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
    <li key={signaal.id} className="signaal">
      <div>
        <Link href={`${GEHEUGEN}/kaart/${kaart.id}`}>
          <strong>{kaart.titel}</strong>
        </Link>
        <span className="hulp">
          {signaal.reactie ? `${naam(voor)}: ${REACTIENAMEN[signaal.reactie].toLowerCase()}` : `staat sinds ${dagTekst(signaal.tonen_vanaf)} bij ${naam(voor)}`}
        </span>
      </div>
    </li>
  );

  return (
    <>
      <h1>De week</h1>
      <p className="inleiding">
        {dagTekst(maandag)} tot {dagTekst(plus(maandag, 6))}. De week van het hele gezin, met wie wat draagt.
      </p>
      <div className="knoppenrij" style={{ marginBottom: 16 }}>
        <Link className={volgende ? "knop stil" : "knop"} href={WEEK}>
          Deze week
        </Link>
        <Link className={volgende ? "knop" : "knop stil"} href={`${WEEK}?week=volgende`}>
          Volgende week
        </Link>
      </div>

      <section className="kaart vandaagblok" aria-labelledby="agenda">
        <h2 id="agenda">Agenda</h2>
        <ul className="weekdagen">
          {dagen.map((weekdag) => (
            <li key={weekdag.dag} className={weekdag.dag === dag ? "vandaag" : undefined}>
              <span className="dagkop">
                {dagnaam(weekdag.dag)} <span className="hulp">{dagTekst(weekdag.dag).slice(0, 5)}</span>
              </span>
              {weekdag.items.length === 0 ? (
                <span className="hulp">niets</span>
              ) : (
                <ul>
                  {weekdag.items.map((item) => (
                    <li key={item.kaart.id}>
                      <Link href={`${GEHEUGEN}/kaart/${item.kaart.id}`}>{item.kaart.titel}</Link>
                      {item.kaart.tijdstip ? <span className="hulp"> {item.kaart.tijdstip.slice(0, 5)}</span> : null}{" "}
                      <span className={`dragerchip ${item.samen ? "samen" : (kleur(item.drager) ?? "geen")}`}>{item.drager || "niemand"}</span>
                      {extraTekst(item.kaart, personen) ? <span className="hulp"> · {extraTekst(item.kaart, personen)}</span> : null}
                      {!item.samen && botstMet(bezetVoor(item.drager), weekdag.dag, item.kaart.tijdstip) ? <span className="botst"> botst: {item.drager} is dan bezet</span> : null}
                    </li>
                  ))}
                </ul>
              )}
              {bezet.map((rij) => {
                const blokken = bezetOp(rij.blokken, weekdag.dag);
                return blokken.length > 0 ? (
                  <span key={rij.naam} className="hulp bezet">
                    {rij.naam} bezet: {blokken.join(", ")}
                  </span>
                ) : null;
              })}
            </li>
          ))}
        </ul>
      </section>

      <section className="kaart vandaagblok" aria-labelledby="overleg">
        <h2 id="overleg">Voor jullie weekoverleg</h2>
        {samen.length + overleg.bleefLiggen.length + overleg.kanNiet.length === 0 ? (
          <p className="leeg">Niets te bespreken. Een kwartier gewonnen.</p>
        ) : (
          <>
            {samen.length > 0 ? (
              <>
                <h3>Wie neemt dit?</h3>
                <ul className="signalen">
                  {samen.map((item) => (
                    <li key={`${item.kaart.id}-${item.dag}`} className="signaal">
                      <div>
                        <Link href={`${GEHEUGEN}/kaart/${item.kaart.id}`}>
                          <strong>{item.kaart.titel}</strong>
                        </Link>
                        <span className="hulp">
                          {dagnaam(item.dag)} · {item.samen ? "samen gedragen" : "niemand draagt het"}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {overleg.bleefLiggen.length > 0 ? (
              <>
                <h3>Bleef liggen</h3>
                <ul className="signalen">{overleg.bleefLiggen.map(punt)}</ul>
              </>
            ) : null}
            {overleg.kanNiet.length > 0 ? (
              <>
                <h3>Kon niet</h3>
                <ul className="signalen">{overleg.kanNiet.map(punt)}</ul>
              </>
            ) : null}
          </>
        )}
      </section>

      <section className="kaart vandaagblok" aria-labelledby="gedragen">
        <h2 id="gedragen">Gedragen deze week</h2>
        <p className="hulp">Wat elk afvinkte sinds maandag. Informatie voor jullie twee, geen score.</p>
        <div className="gedragen">
          {volwassenen.map((persoon) => {
            const lijst = gedragen.get(persoon.id) ?? [];
            return (
              <div key={persoon.id}>
                <h3>
                  <span className={`dragerchip ${persoon.kleur ?? "geen"}`}>{persoon.naam}</span>
                </h3>
                {lijst.length === 0 ? <p className="hulp">Nog niets afgevinkt.</p> : <ul>{lijst.map((titel) => <li key={titel}>{titel}</li>)}</ul>}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
