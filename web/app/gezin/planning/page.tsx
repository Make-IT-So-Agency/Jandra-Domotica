import { Repeat, CalendarClock, Check, Clock, TriangleAlert, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding } from "@/components/jandra/melding";
import { Keuzebalk, Paneel, Uitklap } from "@/components/jandra/paneel";
import { Dragerlabel } from "@/components/jandra/persoonsteken";
import { Dagkop, Planrij, Vinkrondje } from "@/components/jandra/planrij";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import { AGENDA, bezetOp, botstMet } from "@/lib/gezin/agenda";
import { bezetVan, lijstKoppelingen, zoekKoppeling } from "@/lib/gezin/agenda-opslag";
import { hernoem, noem } from "@/lib/gezin/assistent";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { leesHubwerk } from "@/lib/gezin/hubwerk";
import { linksVan, GEHEUGEN, extraTekst } from "@/lib/gezin/geheugen";
import { lijstKaarten } from "@/lib/gezin/geheugen-opslag";
import { ANTWOORDNAMEN, vraagstand, vraagzin } from "@/lib/gezin/gezinschat";
import { lijstVragen, ongelezen } from "@/lib/gezin/gezinschat-opslag";
import { MAIL } from "@/lib/gezin/mail-in";
import { telWachtend } from "@/lib/gezin/mail-opslag";
import { ONDERHOUD } from "@/lib/gezin/onderhoud";
import { telOpen } from "@/lib/gezin/onderhoud-opslag";
import { lijstDragers, lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { STROOM } from "@/lib/gezin/stroom";
import { PLANDAGEN, PLANNING, planbeeld, teLaatTekst, type Planrij as Rij } from "@/lib/gezin/planning";
import { REACTIENAMEN, SIGNAALNAMEN, afvinksoort, isDagVanKaart, knoppenVoor, plus, rondeTekst, vinksleutel } from "@/lib/gezin/signalen";
import { afgevinkt, gedaanSinds, gedragenSinds, laatsteRonde, lijstPauzes, lijstVandaag, lijstVoorOverleg, type Afgevinkt, type Overlegpunt } from "@/lib/gezin/signalen-opslag";
import { dagnaam, maandagVan, weekbeeld } from "@/lib/gezin/week";
import { gezinslid } from "@/lib/toegang";

import { Dragerknop } from "../dragerknop";
import { antwoordVraagActie, bergVraagOpActie, hefPauzeOpActie, reageerActie, vinkAfVoorActie } from "../vandaag/acties";
import { Teller } from "../vandaag/teller";
import { Pauzedialoog, Vraagdialoog } from "./dialogen";
import { Rijmenu } from "./rijmenu";
import { Weekstrook } from "./weekstrook";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Planning" };

const moment = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long", timeStyle: "short" }).format(new Date(tijd));
const datum = (dag: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${dag}T12:00:00Z`));

/**
 * De planning: wat te laat is, vandaag, morgen en de dagen erna, in één lijst.
 * Wat voor wie kijkt klaarstaat, heeft een rondje om af te vinken; de rest van
 * het gezin staat ertussen zodra je "Iedereen" kiest. Bovenaan de dagen als
 * wegwijzer. Vroeger waren dit twee pagina's: Vandaag en De week.
 */
export default async function Planningpagina({ searchParams }: { searchParams: Promise<{ toon?: string; melding?: string; soort?: string }> }) {
  const hub = await leesHub();
  const { toon, melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;
  const ik = lid.persoon;
  const dag = vandaag();
  const filter = toon === "iedereen" ? "iedereen" : toon === "overleg" ? "overleg" : "mij";
  const laatste = plus(dag, PLANDAGEN - 1);

  const [pauzes, personen, taken, dragers, kaarten, ronde, vragen, wachtendeMail, koppeling, vragenVanHub, overleg, gedragen, gedaan, koppelingen, nieuwInGesprek] = await Promise.all([
    lijstPauzes(),
    lijstPersonen(),
    lijstTaken(),
    lijstDragers(),
    lijstKaarten(ik.id),
    laatsteRonde(),
    lijstVragen(ik.id),
    telWachtend().catch(() => 0),
    zoekKoppeling(ik.id).catch(() => null),
    telOpen(ik.id).catch(() => 0),
    lijstVoorOverleg(ik.id),
    gedragenSinds(ik.id, maandagVan(dag)),
    gedaanSinds(dag).catch(() => new Set<string>()),
    lijstKoppelingen().catch(() => []),
    ongelezen(ik.id).catch(() => 0),
  ]);
  const beeld = await lijstVandaag(ik, pauzes);
  const week = [...weekbeeld(kaarten, dag, dragers, personen, hub.De), ...weekbeeld(kaarten, plus(dag, 7), dragers, personen, hub.De)];
  // Wat voor een dag afgevinkt is, door wie ook: dat blijft doorstreept staan, met wie het afvinkte.
  const vinkjes = await afgevinkt(dag).catch(() => new Map<string, Afgevinkt>());
  for (const sleutel of vinkjes.keys()) gedaan.add(sleutel);
  // Wat de assistent droeg en afwerkte, staat doorstreept, net als wat een van jullie afvinkte.
  for (const kaart of kaarten) if (kaart.draagt_soort === "hub" && !kaart.herhaling && leesHubwerk(kaart.kenmerken)?.staat === "klaar") gedaan.add(kaart.id);
  const plan = planbeeld(beeld.nu, week, dag, ik.naam, gedaan);

  // Wanneer wie koppelde bezet is: nu gevraagd aan Google, nergens bewaard.
  const naam = (id: string) => personen.find((persoon) => persoon.id === id)?.naam ?? "Iemand";
  const bezet = await Promise.all(
    koppelingen.filter((rij) => rij.staat === "actief" && rij.leest_bezet).map(async (rij) => ({ naam: naam(rij.persoon_id), blokken: await bezetVan(rij.persoon_id, dag, laatste).catch(() => []) })),
  );
  const bezetVoor = (drager: string) => bezet.find((rij) => rij.naam === drager)?.blokken ?? [];

  const taaknaam = new Map(taken.map((taak) => [taak.id, taak.naam]));
  const kleurVan = (drager: string) => personen.find((persoon) => persoon.naam === drager)?.kleur ?? null;
  const anderen = personen.filter((persoon) => persoon.soort === "volwassene" && persoon.id !== ik.id);
  const metStand = vragen.map((vraag) => ({ vraag, stand: vraagstand(vraag, ik.id, dag) }));
  const aanMij = metStand.filter(({ stand }) => stand === "open");
  const vanMij = metStand.filter(({ stand }) => stand === "wacht" || stand === "seintje" || stand === "beantwoord");
  const uitgesteldeVragen = metStand.filter(({ stand }) => stand === "later").length;
  const lopend = pauzes.filter((pauze) => pauze.van <= dag);
  const gepland = pauzes.filter((pauze) => pauze.van > dag);

  const toont = (rij: Rij) => filter !== "mij" || rij.vanMij;
  const teLaat = plan.teLaat.filter(toont);
  const dagen = plan.dagen.map((plandag) => ({ dag: plandag.dag, rijen: plandag.rijen.filter(toont) }));
  // Wat nu van wie kijkt verwacht wordt: het cijfer op het icoon van de app.
  const open = plan.teLaat.length + plan.dagen[0].rijen.filter((rij) => rij.signalen.length > 0).length + aanMij.length;
  const samen = week.slice(0, 7).flatMap((weekdag) => weekdag.items.filter((item) => item.samen || !item.drager).map((item) => ({ ...item, dag: weekdag.dag })));
  const teBespreken = samen.length + overleg.bleefLiggen.length + overleg.kanNiet.length;

  const pad = (keuze: string) => (keuze === "mij" ? PLANNING : `${PLANNING}?toon=${keuze}`);
  const rond = "grid size-9 shrink-0 place-items-center rounded-full border bg-vlak outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50";

  const rij = (regel: Rij, opDag: string | null, uitgesteld?: { tot: string | null; reactie: string | null }) => {
    const { kaart } = regel;
    const knoppen = regel.soort ? knoppenVoor(regel.soort) : [];
    const zien = regel.soort === "gebeurtenis" || regel.soort === "afspraak" || regel.soort === "te_bekijken";
    const door = kaart && opDag ? (vinkjes.get(vinksleutel(kaart.id, opDag))?.door ?? null) : null;
    // Afvinken kan ook wat niet op je eigen lijst staat: voor de ander, of vóór het zover is.
    const voorAnder = kaart && opDag && !regel.klaar && regel.signalen.length === 0 && afvinksoort(kaart) !== null && isDagVanKaart(kaart, opDag);
    const botst = kaart && opDag && !regel.samen && regel.drager ? botstMet(bezetVoor(regel.drager), opDag, kaart.tijdstip) : false;
    const onder = [
      uitgesteld ? `${uitgesteld.reactie ? REACTIENAMEN[uitgesteld.reactie as keyof typeof REACTIENAMEN] : "Later"}: komt terug op ${uitgesteld.tot ? dagTekst(uitgesteld.tot) : "een latere dag"}` : "",
      opDag === null && regel.signaaldag && !uitgesteld ? teLaatTekst(regel.signaaldag, dag) : "",
      regel.soort === "vervalt" && regel.signaaldag ? `vervalt op ${dagTekst(regel.signaaldag)}` : "",
      regel.soort === "te_bekijken" ? SIGNAALNAMEN.te_bekijken : "",
      // Vinkte iemand anders dit af dan wie het droeg, dan staat dat erbij.
      regel.klaar && door && naam(door) !== regel.drager ? `${naam(door)} vinkte dit af` : "",
      kaart ? extraTekst(kaart, personen) : "",
      kaart?.taak_id ? (taaknaam.get(kaart.taak_id) ?? "").split(" (")[0] : "",
    ].filter(Boolean);
    return (
      <Planrij
        key={regel.sleutel}
        titel={kaart ? kaart.titel : hernoem(regel.titel, hub)}
        href={kaart ? `${GEHEUGEN}/kaart/${kaart.id}` : undefined}
        links={kaart ? linksVan(kaart) : undefined}
        uur={kaart?.tijdstip?.slice(0, 5)}
        teken={kaart?.herhaling ? <Repeat className="mr-1 inline size-3.5 align-[-2px] text-muted-foreground" aria-label="Komt terug" /> : undefined}
        klaar={regel.klaar}
        onder={
          botst || onder.length > 0 ? (
            <>
              {opDag === null && !uitgesteld ? <span className="font-semibold text-destructive">{onder[0]}</span> : onder[0]}
              {onder.slice(1).map((stuk) => ` · ${stuk}`)}
              {botst ? (
                <span className="font-semibold text-let-op">
                  {onder.length > 0 ? " · " : ""}
                  <TriangleAlert className="mr-0.5 inline size-3 align-[-1px]" aria-hidden="true" />
                  {regel.drager} is dan bezet
                </span>
              ) : null}
            </>
          ) : undefined
        }
        vink={
          regel.klaar ? (
            <span className="grid size-10 shrink-0 place-items-center" title="Vandaag afgevinkt">
              <Vinkrondje soort="klaar" />
            </span>
          ) : regel.signalen.length > 0 && !uitgesteld ? (
            <form action={reageerActie} className="shrink-0">
              {regel.signalen.map((id) => (
                <input key={id} type="hidden" name="signaal" value={id} />
              ))}
              <input type="hidden" name="reactie" value={knoppen[0].reactie} />
              <button type="submit" className="group/vink grid size-10 place-items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-label={`${knoppen[0].naam}: ${regel.titel}`} title={knoppen[0].naam}>
                <Vinkrondje soort={zien ? "zien" : "doen"} />
              </button>
            </form>
          ) : voorAnder && kaart && opDag ? (
            <form action={vinkAfVoorActie} className="shrink-0">
              <input type="hidden" name="kaart" value={kaart.id} />
              <input type="hidden" name="dag" value={opDag} />
              <button
                type="submit"
                className="group/vink grid size-10 place-items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                aria-label={`Gedaan${regel.vanMij ? "" : regel.drager ? `, voor ${regel.drager}` : ""}: ${regel.titel}`}
                title={regel.vanMij ? "Gedaan" : regel.drager ? `Afvinken voor ${regel.drager}` : "Gedaan"}
              >
                <Vinkrondje soort="doen" />
              </button>
            </form>
          ) : undefined
        }
        wie={
          kaart ? (
            <Dragerknop kaart={kaart} personen={personen} naar="vandaag" hubnaam={hub.De} compact anders={regel.drager ? { naam: regel.drager, kleur: regel.samen ? null : kleurVan(regel.drager) } : undefined} />
          ) : null
        }
        menu={
          regel.signalen.length > 0 ? (
            <Rijmenu titel={regel.titel} signalen={regel.signalen} keuzes={uitgesteld ? [] : knoppen.slice(1)} kaart={kaart ? `${GEHEUGEN}/kaart/${kaart.id}` : undefined} terughalen={!!uitgesteld} />
          ) : regel.klaar && kaart && opDag && afvinksoort(kaart) !== null ? (
            <Rijmenu titel={regel.titel} signalen={[]} keuzes={[]} kaart={`${GEHEUGEN}/kaart/${kaart.id}`} heropen={{ kaart: kaart.id, dag: opDag }} />
          ) : (
            <span className="size-9 shrink-0" aria-hidden="true" />
          )
        }
      />
    );
  };

  const overlegpunt = ({ signaal, kaart, voor }: Overlegpunt) => (
    <Planrij
      key={signaal.id}
      titel={kaart.titel}
      href={`${GEHEUGEN}/kaart/${kaart.id}`}
      links={linksVan(kaart)}
      onder={signaal.reactie ? `${naam(voor)}: ${REACTIENAMEN[signaal.reactie].toLowerCase()}` : `staat sinds ${dagTekst(signaal.tonen_vanaf)} bij ${naam(voor)}`}
      wie={<Dragerknop kaart={kaart} personen={personen} naar="vandaag" hubnaam={hub.De} compact />}
    />
  );

  return (
    <div className="ui grid max-w-[760px] gap-3 ruim:max-w-[1100px] ruim:grid-cols-[minmax(0,760px)_minmax(260px,320px)] ruim:items-start ruim:gap-x-5">
      <Teller aantal={open} />

      <div className="flex min-w-0 flex-col gap-3 ruim:col-start-1">
        {/* De balk bovenaan is niet op elk toestel even hoog: de strook schuift er met haar bovenrand onder, zodat er nooit een kier is. */}
        <div className="sticky top-[28px] z-10 -mx-4 -mt-5 flex flex-col gap-2 border-b bg-background px-4 pt-6 pb-2 breed:top-0 breed:mx-0 breed:mt-0 breed:px-0 breed:pt-2">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-heading text-2xl leading-tight font-bold tracking-tight">Planning</h1>
            <div className="flex items-center">
              {anderen.length > 0 ? <Vraagdialoog anderen={anderen.map((persoon) => ({ id: persoon.id, naam: persoon.naam }))} /> : null}
              <Pauzedialoog taken={taken.filter((taak) => taak.actief).map((taak) => ({ id: taak.id, naam: taak.naam }))} dag={dag} assistent={hub.de} />
            </div>
          </div>
          <Weekstrook
            dagen={dagen.map((plandag) => ({
              dag: plandag.dag,
              kort: dagnaam(plandag.dag).slice(0, 2),
              nummer: String(Number(plandag.dag.slice(8))),
              aantal: plandag.rijen.filter((regel) => !regel.klaar).length + (plandag.dag === dag ? teLaat.length : 0),
            }))}
          />
          <Keuzebalk
            wat="Wat je ziet"
            keuzes={[
              { href: pad("mij"), naam: open > 0 ? `Van mij · ${open}` : "Van mij", actief: filter === "mij" },
              { href: pad("iedereen"), naam: "Iedereen", actief: filter === "iedereen" },
              { href: pad("overleg"), naam: teBespreken > 0 ? `Overleg · ${teBespreken}` : "Overleg", actief: filter === "overleg" },
            ]}
          />
        </div>

        {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}

        {lopend.map((pauze) => (
          <form action={hefPauzeOpActie} key={pauze.id}>
            <input type="hidden" name="pauze" value={pauze.id} />
            <Melding
              soort="let-op"
              actie={
                <Button type="submit" size="sm" variant="outline">
                  Opheffen
                </Button>
              }
            >
              Op pauze: <strong>{pauze.taak_id ? (taaknaam.get(pauze.taak_id) ?? "een taak") : "het hele gezin"}</strong>
              {pauze.tot ? ` tot en met ${dagTekst(pauze.tot)}` : ", tot je ze opheft"}.
            </Melding>
          </form>
        ))}
        {nieuwInGesprek > 0 ? (
          <Melding soort="let-op">
            <Link href={STROOM} className="font-semibold underline underline-offset-2">
              {nieuwInGesprek === 1 ? "1 nieuw bericht" : `${nieuwInGesprek} nieuwe berichten`} in het gesprek
            </Link>
          </Melding>
        ) : null}
        {koppeling?.staat === "verlopen" ? (
          <Melding soort="let-op">
            <Link href={AGENDA} className="font-semibold underline underline-offset-2">
              Je Google Agenda is losgeraakt
            </Link>
            : koppel opnieuw om ze bij te houden.
          </Melding>
        ) : null}
        {vragenVanHub > 0 ? (
          <Melding>
            <Link href={ONDERHOUD} className="font-semibold underline underline-offset-2">
              {vragenVanHub === 1 ? `1 vraag van ${hub.de}` : `${vragenVanHub} vragen van ${hub.de}`}
            </Link>{" "}
            over het geheugen.
          </Melding>
        ) : null}
        {wachtendeMail > 0 ? (
          <Melding soort="let-op">
            <Link href={MAIL} className="font-semibold underline underline-offset-2">
              {wachtendeMail === 1 ? "1 mail wacht" : `${wachtendeMail} mails wachten`} op jullie keuze
            </Link>
          </Melding>
        ) : null}

        <div className={cn("flex flex-col gap-3", filter === "overleg" && "hidden ruim:flex")}>
          {aanMij.length > 0 || vanMij.length > 0 ? (
            <ul className="flex flex-col gap-2" aria-label="Vragen">
              {aanMij.map(({ vraag }) => (
                <li key={vraag.id} className="flex items-center gap-2 rounded-xl border border-let-op/30 bg-let-op-zacht px-3 py-2">
                  <span className="min-w-0 flex-1 text-sm font-semibold">{hernoem(vraagzin(vraag, naam(vraag.van_persoon_id)), hub)}</span>
                  {(
                    [
                      ["ja", "Ja", Check],
                      ["nee", "Nee", X],
                      ["later", "Later", Clock],
                    ] as const
                  ).map(([keuze, woord, Teken]) => (
                    <form action={antwoordVraagActie} key={keuze}>
                      <input type="hidden" name="vraag" value={vraag.id} />
                      <input type="hidden" name="keuze" value={keuze} />
                      <button type="submit" className={cn(rond, keuze === "ja" && "border-primary bg-primary text-primary-foreground hover:bg-primary/80")} aria-label={`${woord}: ${vraag.tekst}`} title={woord}>
                        <Teken className="size-4" aria-hidden="true" />
                      </button>
                    </form>
                  ))}
                </li>
              ))}
              {vanMij.map(({ vraag, stand }) => (
                <li key={vraag.id} className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{hernoem(vraag.tekst, hub)}</span>
                    <span className={cn("block text-xs", stand === "seintje" ? "font-semibold text-destructive" : "text-muted-foreground")}>
                      {stand === "beantwoord"
                        ? `${naam(vraag.aan_persoon_id)} zei ${vraag.antwoord === "ja" || vraag.antwoord === "nee" ? ANTWOORDNAMEN[vraag.antwoord] : vraag.antwoord}`
                        : stand === "seintje"
                          ? `${naam(vraag.aan_persoon_id)} antwoordde nog niet, sinds ${dagTekst(vraag.created_at.slice(0, 10))}. Spreek er even over.`
                          : `Gevraagd aan ${naam(vraag.aan_persoon_id)}, nog geen antwoord`}
                    </span>
                  </span>
                  <form action={bergVraagOpActie}>
                    <input type="hidden" name="vraag" value={vraag.id} />
                    <button type="submit" className={rond} aria-label={stand === "beantwoord" ? "Gezien" : "Vraag intrekken"} title={stand === "beantwoord" ? "Gezien" : "Intrekken"}>
                      {stand === "beantwoord" ? <Check className="size-4" aria-hidden="true" /> : <X className="size-4" aria-hidden="true" />}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : null}
          {uitgesteldeVragen > 0 ? <p className="text-xs text-muted-foreground">{uitgesteldeVragen === 1 ? "1 vraag komt morgen terug." : `${uitgesteldeVragen} vragen komen morgen terug.`}</p> : null}

          <Paneel className="py-1 breed:py-2">
            {teLaat.length > 0 ? (
              <>
                <Dagkop naam="Te laat" soort="laat" />
                <ul>{teLaat.map((regel) => rij(regel, null))}</ul>
              </>
            ) : null}
            {dagen.map((plandag, index) => {
              const blokken = bezet.flatMap((wie) => {
                const uren = bezetOp(wie.blokken, plandag.dag);
                return uren.length > 0 ? [`${wie.naam} bezet: ${uren.join(", ")}`] : [];
              });
              // In de tweede week enkel de dagen waar iets op staat: zo blijft de lijst kort.
              if (index >= 7 && plandag.rijen.length === 0 && blokken.length === 0) return null;
              return (
                <section key={plandag.dag} aria-labelledby={`dag-${plandag.dag}`}>
                  <Dagkop id={`dag-${plandag.dag}`} naam={index === 0 ? "Vandaag" : index === 1 ? "Morgen" : dagnaam(plandag.dag)} datum={index < 2 ? `${dagnaam(plandag.dag).slice(0, 2)} ${datum(plandag.dag)}` : datum(plandag.dag)} soort={index === 0 ? "vandaag" : undefined}>
                    {plandag.rijen.length === 0 ? <span className="font-sans text-xs font-normal text-muted-foreground">{index === 0 && beeld.opPauze > 0 ? "zwijgt door de pauze" : index === 0 ? "niets: je bent mee" : "niets"}</span> : null}
                  </Dagkop>
                  {plandag.rijen.length > 0 ? <ul>{plandag.rijen.map((regel) => rij(regel, plandag.dag))}</ul> : null}
                  {blokken.map((blok) => (
                    <p key={blok} className="flex items-center gap-1 py-1 pl-2 text-xs text-muted-foreground">
                      <CalendarClock className="size-3.5" aria-hidden="true" />
                      {blok}
                    </p>
                  ))}
                </section>
              );
            })}
          </Paneel>

          {beeld.later.length > 0 ? (
            <Uitklap titel={`${beeld.later.length} uitgesteld`}>
              <Paneel className="py-1 breed:py-2">
                <ul>
                  {beeld.later.map((regel) =>
                    rij(
                      { sleutel: regel.signaal.id, kaart: regel.kaart, titel: regel.kaart?.titel ?? regel.signaal.tekst, signalen: [regel.signaal.id], soort: regel.signaal.soort, signaaldag: null, drager: "", samen: false, vanMij: true, klaar: false },
                      dag,
                      { tot: regel.signaal.later_tot, reactie: regel.signaal.reactie },
                    ),
                  )}
                </ul>
              </Paneel>
            </Uitklap>
          ) : null}

          {gepland.map((pauze) => (
            <form action={hefPauzeOpActie} key={pauze.id}>
              <input type="hidden" name="pauze" value={pauze.id} />
              <Melding
                soort="let-op"
                actie={
                  <Button type="submit" size="sm" variant="outline">
                    Schrappen
                  </Button>
                }
              >
                Pauze gepland: {pauze.taak_id ? (taaknaam.get(pauze.taak_id) ?? "een taak") : "het hele gezin"} vanaf {dagTekst(pauze.van)}
                {pauze.tot ? ` tot en met ${dagTekst(pauze.tot)}` : ""}.
              </Melding>
            </form>
          ))}

          <p className="text-xs text-muted-foreground">{noem(rondeTekst(ronde, moment), hub)}</p>
        </div>
      </div>

      <aside className={cn("flex min-w-0 flex-col gap-3 ruim:sticky ruim:top-3 ruim:col-start-2 ruim:row-start-1", filter !== "overleg" && "hidden ruim:flex")} aria-label="Voor jullie overleg">
        <Paneel titel="Voor jullie overleg" id="overleg" className="breed:p-4">
          {teBespreken === 0 ? (
            <p className="text-sm text-muted-foreground">Niets te bespreken. Een kwartier gewonnen.</p>
          ) : (
            <>
              {samen.length > 0 ? (
                <>
                  <Dagkop naam="Wie neemt dit?" />
                  <ul>
                    {samen.map((item) => (
                      <Planrij
                        key={`${item.kaart.id}-${item.dag}`}
                        titel={item.kaart.titel}
                        href={`${GEHEUGEN}/kaart/${item.kaart.id}`}
                        links={linksVan(item.kaart)}
                        onder={`${dagnaam(item.dag)} · ${item.samen ? "samen gedragen" : "niemand draagt het"}`}
                        wie={<Dragerknop kaart={item.kaart} personen={personen} naar="vandaag" hubnaam={hub.De} compact anders={item.drager ? { naam: item.drager } : undefined} />}
                      />
                    ))}
                  </ul>
                </>
              ) : null}
              {overleg.bleefLiggen.length > 0 ? (
                <>
                  <Dagkop naam="Bleef liggen" />
                  <ul>{overleg.bleefLiggen.map(overlegpunt)}</ul>
                </>
              ) : null}
              {overleg.kanNiet.length > 0 ? (
                <>
                  <Dagkop naam="Kon niet" />
                  <ul>{overleg.kanNiet.map(overlegpunt)}</ul>
                </>
              ) : null}
            </>
          )}
        </Paneel>
        <Paneel titel="Gedragen deze week" id="gedragen" uitleg="Wat elk afvinkte sinds maandag. Informatie voor jullie twee, geen score." className="breed:p-4">
          <div className="flex flex-col gap-3">
            {personen
              .filter((persoon) => persoon.soort === "volwassene")
              .map((persoon) => {
                const lijst = gedragen.get(persoon.id) ?? [];
                return (
                  <div key={persoon.id} className="flex flex-col gap-1.5">
                    <h3 className="flex items-center gap-2">
                      <Dragerlabel naam={persoon.naam} kleur={persoon.kleur} />
                      <span className="text-xs text-muted-foreground">{lijst.length === 0 ? "nog niets afgevinkt" : `${lijst.length} afgevinkt`}</span>
                    </h3>
                    {lijst.length > 0 ? (
                      <ul className="flex flex-col gap-0.5 text-sm">
                        {lijst.map((titel) => (
                          <li key={titel} className="flex gap-2 before:text-primary before:content-['✓']">
                            {titel}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                );
              })}
          </div>
        </Paneel>
      </aside>
    </div>
  );
}
