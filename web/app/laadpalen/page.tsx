import Link from "next/link";

import { Melding } from "@/components/jandra/melding";
import { Leeg, Pagina, Paginakop, Paneel, Tegel, Tegels } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { richtprijsVoorSessie, verdeelKwh, type DoorrekenContext } from "@/lib/billing";
import { datumTijd, euro, kwh } from "@/lib/format";
import { kwartaalPeriode, kwartaalVan, lokaleOnderdelen, maandPeriode } from "@/lib/periods";
import {
  isHoofdbeheerder,
  magInstellingenBeheren,
  zichtbareVennootschappen,
  type Gebruiker,
} from "@/lib/rollen";
import { sessieToestand, TOESTANDEN, type SessieToestand } from "@/lib/sessies";
import { leesInstellingen } from "@/lib/settings";
import { db } from "@/lib/supabase";
import { leesTarieven } from "@/lib/tariffs";
import { vereistGebruiker } from "@/lib/toegang";
import type { Laadpaal, Laadsessie, Vennootschap } from "@/lib/types";

import { MeldingAllesKlaar } from "./melding-klaar";
import { VerdelingPerLaadpaal } from "./verdeling-laadpalen";

export const dynamic = "force-dynamic";

/** Het ronde label van een toestand: de kleur per klasse uit TOESTANDEN. */
const ROND_LABEL = "inline-grid size-5 shrink-0 cursor-default place-items-center rounded-full text-xs leading-none font-bold";
const LABELKLEUR: Record<string, string> = {
  goed: "bg-secondary text-primary",
  bezig: "bg-secondary text-primary",
  "let-op": "bg-let-op-zacht text-let-op",
  fout: "bg-fout-zacht text-destructive",
};
const labelklasse = (klasse: string) => `${ROND_LABEL} ${LABELKLEUR[klasse] ?? "bg-muted text-muted-foreground"}`;

const LINK = "font-medium underline underline-offset-2";

interface Overzicht {
  laatsteSynchronisatie: string | null;
  sessiesDezeMaand: Laadsessie[];
  laatsteSessies: Laadsessie[];
  eigenLaadpalen: Laadpaal[];
  vennootschappen: Vennootschap[];
  nietGekoppeld: string[];
  tariefOntbreekt: string | null;
  tariefOnbevestigd: string | null;
  /** Alles wat nodig is om een sessie een prijs te geven in de lijst. */
  prijscontext: DoorrekenContext;
}

async function haalOverzicht(gebruiker: Gebruiker): Promise<Overzicht> {
  const nu = new Date();
  const { jaar, maand } = lokaleOnderdelen(nu);
  const maandPeriodeNu = maandPeriode(jaar, maand);
  const supabase = db();
  const beperking = zichtbareVennootschappen(gebruiker);

  const [logResultaat, palenResultaat, vennResultaat] = await Promise.all([
    supabase
      .from("ingest_log")
      .select("received_at")
      .is("error", null)
      .order("received_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("loadpoints").select("*").order("name"),
    supabase.from("companies").select("*").order("name"),
  ]);

  const alleLaadpalen = (palenResultaat.data ?? []) as Laadpaal[];
  const eigenLaadpalen =
    beperking === null
      ? alleLaadpalen
      : alleLaadpalen.filter(
          (laadpaal) => laadpaal.company_id && beperking.includes(laadpaal.company_id),
        );

  // Sessies filteren op de laadpalen die deze gebruiker mag zien. Bij een
  // hoofdbeheerder blijft de vraag onbeperkt.
  const eigenNamen = eigenLaadpalen.map((laadpaal) => laadpaal.name);

  let maandVraag = supabase
    .from("sessions")
    .select("*")
    .gte("finished_at", maandPeriodeNu.vanaf.toISOString())
    .lt("finished_at", maandPeriodeNu.tot.toISOString());
  let recentVraag = supabase
    .from("sessions")
    .select("*")
    .order("started_at", { ascending: false, nullsFirst: false })
    .limit(15);

  if (beperking !== null) {
    if (eigenNamen.length === 0) {
      return {
        laatsteSynchronisatie: logResultaat.data?.received_at ?? null,
        sessiesDezeMaand: [],
        laatsteSessies: [],
        eigenLaadpalen: [],
        vennootschappen: [],
        nietGekoppeld: [],
        tariefOntbreekt: null,
        tariefOnbevestigd: null,
        prijscontext: { tarieven: [], regioPerLaadpaal: new Map() },
      };
    }
    maandVraag = maandVraag.in("loadpoint_name", eigenNamen);
    recentVraag = recentVraag.in("loadpoint_name", eigenNamen);
  }

  const [maandResultaat, recentResultaat] = await Promise.all([maandVraag, recentVraag]);

  const vennootschappen = ((vennResultaat.data ?? []) as Vennootschap[]).filter(
    (vennootschap) => beperking === null || beperking.includes(vennootschap.id),
  );

  // Alle tarieven in één keer: de lijst met sessies gaat vijftien rijen terug
  // en kan dus over een kwartaalgrens heen lopen.
  const tarieven = await leesTarieven();
  const prijscontext: DoorrekenContext = {
    tarieven,
    regioPerLaadpaal: new Map(
      alleLaadpalen.map((laadpaal) => [laadpaal.name.toLowerCase(), laadpaal.region]),
    ),
  };

  // Tariefmeldingen zijn enkel zinvol voor wie ze kan oplossen.
  let tariefOntbreekt: string | null = null;
  let tariefOnbevestigd: string | null = null;

  if (magInstellingenBeheren(gebruiker)) {
    const instellingen = await leesInstellingen();
    const { jaar: kJaar, kwartaal } = kwartaalVan(nu);
    const kwartaalStart = kwartaalPeriode(kJaar, kwartaal).start;
    const huidigTarief = tarieven.find(
      (tarief) =>
        tarief.region === instellingen.regio && tarief.period_start === kwartaalStart,
    );

    tariefOntbreekt = huidigTarief ? null : `Q${kwartaal} ${kJaar}`;
    tariefOnbevestigd =
      huidigTarief && !huidigTarief.confirmed_at ? `Q${kwartaal} ${kJaar}` : null;
  }

  return {
    laatsteSynchronisatie: logResultaat.data?.received_at ?? null,
    sessiesDezeMaand: (maandResultaat.data ?? []) as Laadsessie[],
    laatsteSessies: (recentResultaat.data ?? []) as Laadsessie[],
    eigenLaadpalen,
    vennootschappen,
    nietGekoppeld: alleLaadpalen
      .filter((laadpaal) => !laadpaal.company_id)
      .map((laadpaal) => laadpaal.name),
    tariefOntbreekt,
    tariefOnbevestigd,
    prijscontext,
  };
}

export default async function Overzichtspagina() {
  const ik = await vereistGebruiker();

  let overzicht: Overzicht;
  try {
    overzicht = await haalOverzicht(ik);
  } catch (fout) {
    return (
      <Pagina breed>
        <Paginakop titel="Overzicht" />
        <Melding soort="fout">
          <p>De databank is niet bereikbaar.</p>
          <p>{fout instanceof Error ? fout.message : "Onbekende fout."}</p>
        </Melding>
      </Pagina>
    );
  }

  const beheerder = magInstellingenBeheren(ik);
  const afgerondDezeMaand = overzicht.sessiesDezeMaand.filter((sessie) => sessie.is_complete);
  const maandVerdeling = afgerondDezeMaand.reduce(
    (som, sessie) => {
      const deel = verdeelKwh(sessie.energy_kwh, sessie.solar_percentage);
      return {
        totaal: som.totaal + (deel.totaal ?? 0),
        zon: som.zon + (deel.zon ?? 0),
        // Ontbreekt het zonpercentage, dan telt die sessie enkel in het totaal
        // mee. Onbekend als "van het net" boeken zou het net te hoog zetten.
        net: som.net + (deel.net ?? 0),
      };
    },
    { totaal: 0, zon: 0, net: 0 },
  );

  const takenTeDoen: Array<{ tekst: string; link: string; knop: string }> = [];

  if (beheerder) {
    if (overzicht.vennootschappen.length === 0) {
      takenTeDoen.push({
        tekst: "Er zijn nog geen vennootschappen ingevuld.",
        link: "/laadpalen/vennootschappen",
        knop: "Vennootschap toevoegen",
      });
    }
    if (overzicht.nietGekoppeld.length > 0) {
      takenTeDoen.push({
        tekst: `Nog niet gekoppeld aan een vennootschap: ${overzicht.nietGekoppeld.join(", ")}.`,
        link: "/laadpalen/laadpunten",
        knop: "Laadpalen koppelen",
      });
    }
    if (overzicht.tariefOntbreekt) {
      takenTeDoen.push({
        tekst: `Het tarief voor ${overzicht.tariefOntbreekt} is nog niet ingevuld.`,
        link: "/laadpalen/tarieven",
        knop: "Tarief regelen",
      });
    }
    if (overzicht.tariefOnbevestigd) {
      takenTeDoen.push({
        tekst: `Het tarief voor ${overzicht.tariefOnbevestigd} is automatisch gevonden en wacht op je bevestiging.`,
        link: "/laadpalen/tarieven",
        knop: "Nakijken en bevestigen",
      });
    }
    if (overzicht.laatsteSynchronisatie === null) {
      takenTeDoen.push({
        tekst:
          "Er is nog nooit data binnengekomen uit Home Assistant. Controleer de HACS-integratie.",
        link: "/laadpalen/instellingen",
        knop: "Koppeling nakijken",
      });
    }
  }

  const eigenaarschap =
    isHoofdbeheerder(ik) || overzicht.vennootschappen.length === 0
      ? null
      : overzicht.vennootschappen[0].name;

  return (
    <Pagina breed>
      <Paginakop
        titel="Overzicht"
        onder={
          eigenaarschap
            ? `De laadsessies op de laadpalen van ${eigenaarschap}.`
            : "Alle laadsessies die evcc kent, klaar om per vennootschap door te rekenen."
        }
      />

      {beheerder ? (
        takenTeDoen.length > 0 ? (
          <Melding soort="let-op">
            <p>
              <strong>Nog te doen voor je een rapport kan maken</strong>
            </p>
            <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
              {takenTeDoen.map((taak) => (
                <li key={taak.link + taak.tekst}>
                  {taak.tekst}{" "}
                  <Link href={taak.link} className={LINK}>
                    {taak.knop}
                  </Link>
                </li>
              ))}
            </ul>
          </Melding>
        ) : (
          <MeldingAllesKlaar />
        )
      ) : null}

      {!beheerder && overzicht.eigenLaadpalen.length === 0 ? (
        <Melding soort="let-op">
          Er is nog geen laadpaal aan je vennootschap gekoppeld, dus er valt hier nog niets
          te zien. Vraag dat aan de hoofdbeheerder.
        </Melding>
      ) : null}

      {/* Met de tegel van de synchronisatie erbij zijn het er vier naast elkaar:
          de verdeling neemt er twee in. */}
      <Tegels kolommen={beheerder ? 4 : 3}>
        {beheerder ? (
          <Tegel
            naam="Laatste synchronisatie"
            klein
            waarde={
              overzicht.laatsteSynchronisatie
                ? datumTijd(overzicht.laatsteSynchronisatie)
                : "nog nooit"
            }
          >
            <span>vanuit Home Assistant</span>
          </Tegel>
        ) : null}
        <Tegel
          naam="Deze maand geladen"
          waarde={kwh(maandVerdeling.totaal)}
          className={beheerder ? undefined : "col-span-2 breed:col-span-1"}
        >
          {/* Het aantal sessies staat naast de kWh-cijfers en niet eronder: het
              is een ander soort getal. */}
          <div className="mt-1 flex flex-wrap items-start justify-between gap-x-3.5 gap-y-1">
            <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-1.5 gap-y-0.5">
              <dt className="cursor-default text-primary" title="Van het net" aria-label="Van het net" role="img">
                ⚡
              </dt>
              <dd>{kwh(maandVerdeling.net)}</dd>

              <dt className="cursor-default text-let-op" title="Van de zon" aria-label="Van de zon" role="img">
                ☀
              </dt>
              <dd>{kwh(maandVerdeling.zon)}</dd>
            </dl>
            <span className="whitespace-nowrap">{afgerondDezeMaand.length} sessies</span>
          </div>
        </Tegel>
        <VerdelingPerLaadpaal sessies={overzicht.sessiesDezeMaand} />
      </Tegels>

      <Paneel titel="Laatste laadsessies" id="laatste-sessies">
        {overzicht.laatsteSessies.length === 0 ? (
          <Leeg>
            {beheerder
              ? "Nog geen sessies ontvangen. Druk in Home Assistant op de knop «Nu synchroniseren»."
              : "Nog geen sessies op jullie laadpalen."}
          </Leeg>
        ) : (
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Gestart</Kopcel>
                <Kopcel>Laadpaal</Kopcel>
                <Kopcel getal>kWh (net)</Kopcel>
                <Kopcel getal>kWh (zon)</Kopcel>
                <Kopcel getal>kWh (totaal)</Kopcel>
                <Kopcel getal>Kostprijs incl. btw</Kopcel>
                <Kopcel smal>Status</Kopcel>
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {overzicht.laatsteSessies.map((sessie) => {
                const deel = verdeelKwh(sessie.energy_kwh, sessie.solar_percentage);
                const prijs = richtprijsVoorSessie(sessie, overzicht.prijscontext);
                const toestand = TOESTANDEN[sessieToestand(sessie)];

                return (
                  <Rij key={sessie.id}>
                    <Cel>{datumTijd(sessie.started_at)}</Cel>
                    <Cel>{sessie.loadpoint_name ?? "—"}</Cel>
                    <Cel getal>{kwh(deel.net)}</Cel>
                    <Cel getal>{kwh(deel.zon)}</Cel>
                    <Cel getal>{kwh(deel.totaal)}</Cel>
                    <Cel getal>
                      {prijs.bedrag_incl_btw === null ? (
                        <span className="cursor-help text-muted-foreground" title={prijs.reden ?? undefined}>
                          —
                        </span>
                      ) : prijs.bevestigd ? (
                        euro(prijs.bedrag_incl_btw)
                      ) : (
                        <span title="Richtprijs: het tarief van dit kwartaal is nog niet bevestigd.">
                          {euro(prijs.bedrag_incl_btw)}
                          <span className={`${ROND_LABEL} ml-1 bg-let-op-zacht align-middle text-let-op`}>*</span>
                        </span>
                      )}
                    </Cel>
                    <Cel smal>
                      <span
                        className={labelklasse(toestand.klasse)}
                        title={toestand.label}
                        aria-label={toestand.label}
                        role="img"
                      >
                        {toestand.icoon}
                      </span>
                    </Cel>
                  </Rij>
                );
              })}
            </Tabelromp>
          </Tabel>
        )}
      </Paneel>

      {/* De drie toestanden staan er alle drie bij, ook die niet in de lijst
          voorkomen: anders weet je niet dat ze bestaan tot je er een tegenkomt. */}
      <dl className="grid gap-1.5 px-1 text-[0.8rem] text-muted-foreground">
        {(Object.keys(TOESTANDEN) as SessieToestand[]).map((naam) => {
          const toestand = TOESTANDEN[naam];
          return (
            <div key={naam} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              {/* Een vaste breedte, zodat de uitleg van alle regels op dezelfde hoogte begint. */}
              <dt className="flex min-w-[150px] items-center gap-1.5 font-semibold text-foreground">
                <span className={labelklasse(toestand.klasse)} aria-hidden="true">
                  {toestand.icoon}
                </span>
                {toestand.label}
              </dt>
              <dd className="flex-[1_1_260px]">{toestand.uitleg}</dd>
            </div>
          );
        })}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <dt className="flex min-w-[150px] items-center gap-1.5 font-semibold text-foreground">
            <span className={`${ROND_LABEL} bg-let-op-zacht text-let-op`} aria-hidden="true">
              *
            </span>
            Richtprijs
          </dt>
          <dd className="flex-[1_1_260px]">
            berekend met een tarief dat nog niet bevestigd is. Een rapport vertrekt pas
            met een bevestigd tarief, dus daar kan het bedrag nog van afwijken.
          </dd>
        </div>
      </dl>
    </Pagina>
  );
}
