import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Pagina, Paginakop, Paneel, Tegel, Tegels, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { leesbareGrootte } from "@/lib/bouw/bestanden";
import { factuurWat, openFacturen, poststanden, totalen } from "@/lib/bouw/geld";
import { lijstFacturen, lijstMeerwerken, lijstOffertes, lijstPosten } from "@/lib/bouw/geld-opslag";
import { lijstInzendingen } from "@/lib/bouw/links";
import { lijstActiepunten, lijstOpleverpunten, lijstWerffotos } from "@/lib/bouw/werf-opslag";
import { dagMetWeekdag, dagenTekst, dagenTussen, vandaag } from "@/lib/bouw/kalender";
import { euroRond, openDeadlines } from "@/lib/bouw/keuzes";
import { nazorgstand } from "@/lib/bouw/nazorg";
import { heeftOnderdeel } from "@/lib/bouw/onderdelen";
import { lijstDocumenten, lijstGaranties, lijstOnderhoud } from "@/lib/bouw/nazorg-opslag";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { leesBouwstand } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import { tweeWeken } from "@/lib/bouw/planning";
import { lijstKeuzes, lijstPlanning } from "@/lib/bouw/regie-opslag";
import { takenVoorBouw } from "@/lib/bouw/taken";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { bewaarProjectActie } from "./acties";
import { tekstlink } from "../klapkaart";

export const dynamic = "force-dynamic";

const WEEKSOORTEN = { loopt: "loopt nog:", begint: "begint:", eindigt: "eindigt:", mijlpaal: "◆", deadline: "beslissen:" } as const;

export default async function Bouwoverzicht({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const { melding, soort } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  // Een bestaand huis heeft geen keuzes, planning en werf: geen tegels, geen taken.
  const met = {
    keuzes: heeftOnderdeel(huis.soort, "keuzes"),
    planning: heeftOnderdeel(huis.soort, "planning"),
    werf: heeftOnderdeel(huis.soort, "werf"),
  };
  let stand;
  let keuzes;
  let planning;
  let cijfers;
  try {
    let posten, offertes, meerwerken, facturen, inzendingen, actiepunten, fotos, opleverpunten, documenten, onderhoud, garanties;
    [
      stand,
      keuzes,
      planning,
      posten,
      offertes,
      meerwerken,
      facturen,
      inzendingen,
      actiepunten,
      fotos,
      opleverpunten,
      documenten,
      onderhoud,
      garanties,
    ] = await Promise.all([
      leesBouwstand(huis),
      met.keuzes ? lijstKeuzes(huis.id) : [],
      met.planning ? lijstPlanning(huis.id) : [],
      lijstPosten(huis.id),
      lijstOffertes(huis.id),
      lijstMeerwerken(huis.id),
      lijstFacturen(huis.id),
      lijstInzendingen(huis.id, { status: "nieuw" }),
      met.werf ? lijstActiepunten(huis.id) : [],
      met.werf ? lijstWerffotos(huis.id) : [],
      met.werf ? lijstOpleverpunten(huis.id) : [],
      lijstDocumenten(huis.id),
      lijstOnderhoud(huis.id),
      lijstGaranties(huis.id),
    ]);
    cijfers = {
      posten,
      facturen,
      totaal: totalen(poststanden(posten, offertes, meerwerken, facturen), facturen),
      inzendingen: {
        plannen: inzendingen.filter((inzending) => inzending.soort === "plan").length,
        geld: inzendingen.filter((inzending) => inzending.soort !== "plan").length,
      },
      actiepunten: actiepunten.filter((punt) => punt.status === "open"),
      fotos: fotos.length,
      nakijken: opleverpunten.filter((punt) => punt.status === "hersteld").length,
      documenten: documenten.length,
      onderhoud,
      garanties,
    };
  } catch (fout) {
    return (
      <Pagina>
        <Paginakop titel={huis.naam} />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  const nu = vandaag();
  const nazorg = nazorgstand(cijfers.onderhoud, cijfers.garanties, nu);
  const deadlines = openDeadlines(keuzes, planning, nu);
  const teBetalen = openFacturen(cijfers.facturen, nu);
  const partijnaam = (partijId: number | null) =>
    partijId === null ? null : (stand.partijen.find((partij) => partij.id === partijId)?.naam ?? null);
  const taken = takenVoorBouw({
    projectnaam: stand.project.projectnaam,
    bestaand: huis.soort === "bestaand",
    verdiepingen: stand.verdiepingen,
    plannen: stand.plannen,
    partijen: stand.partijen,
    deadlines: deadlines.map(({ keuze, dagen }) => ({ keuzeId: keuze.id, titel: keuze.titel, dagen })),
    facturen: teBetalen.map(({ factuur, dagen }) => ({
      factuurId: factuur.id,
      wat: factuurWat(factuur, partijnaam(factuur.partij_id)),
      dagen,
    })),
    inzendingen: cijfers.inzendingen,
    actiepunten: cijfers.actiepunten.flatMap((punt) =>
      punt.deadline
        ? [{ puntId: punt.id, titel: punt.titel, wie: partijnaam(punt.partij_id), dagen: dagenTussen(nu, punt.deadline) }]
        : [],
    ),
    nakijken: cijfers.nakijken,
    ...nazorg,
  }, huispad(huis.id));
  const versies = stand.plannen.reduce((som, plan) => som + plan.versies, 0);
  const onderhoudTeLaat = nazorg.onderhoud.filter((item) => item.dagen < 0).length;
  const volgendOnderhoud = Math.min(...nazorg.onderhoud.map((item) => item.dagen));
  const beslist = keuzes.filter((keuze) => keuze.gekozen_optie_id !== null).length;
  const mijlpaal = planning.find((item) => item.soort === "mijlpaal" && item.begindatum >= nu && item.status !== "klaar");
  const week = tweeWeken(
    planning,
    deadlines.map(({ keuze, deadline }) => ({ titel: keuze.titel, datum: deadline.datum })),
    nu,
  );

  return (
    <Pagina>
      <Paginakop
        titel={stand.project.projectnaam ?? huis.naam}
        onder={
          met.planning
            ? "Ons bouwproject: de plannen van de architect, omgezet naar ruimtes per verdieping, de keuzes en de planning, en iedereen met wie we te maken hebben."
            : "Het huis: de plannen en de ruimtes, het geld, het dossier met het onderhoud, en iedereen met wie we te maken hebben."
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      {taken.length > 0 ? (
        <Melding soort="let-op">
          <p>
            <strong>Nog te doen</strong>
          </p>
          <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
            {taken.map((taak) => (
              <li key={taak.link + taak.tekst}>
                {taak.tekst}{" "}
                <Link href={taak.link} className={tekstlink}>
                  {taak.knop}
                </Link>
              </li>
            ))}
          </ul>
        </Melding>
      ) : null}

      <Tegels kolommen={3}>
        <Tegel naam="Plannen" waarde={stand.plannen.length}>
          <span>{versies === 1 ? "1 versie" : `${versies} versies`}</span>
        </Tegel>
        <Tegel naam="Ruimtes" waarde={stand.ruimtes.aantal}>
          <span>
            {stand.ruimtes.aantal > 0
              ? `samen ${stand.ruimtes.oppervlakte.toFixed(1).replace(".", ",")} m² netto`
              : `${stand.verdiepingen} ${stand.verdiepingen === 1 ? "verdieping" : "verdiepingen"}`}
          </span>
        </Tegel>
        {met.keuzes ? (
          <Tegel naam="Keuzes" waarde={keuzes.length - beslist}>
            <span>{keuzes.length === 0 ? "nog geen" : `te beslissen, ${beslist} beslist`}</span>
          </Tegel>
        ) : null}
        {met.planning ? (
          <Tegel naam="Planning" waarde={mijlpaal ? dagenTekst(dagenTussen(nu, mijlpaal.begindatum)) : "—"} klein={Boolean(mijlpaal)}>
            <span>{mijlpaal ? mijlpaal.titel : planning.length === 0 ? "nog geen planning" : "geen mijlpaal meer"}</span>
          </Tegel>
        ) : null}
        <Tegel naam="Geld" waarde={cijfers.posten.length === 0 ? "—" : euroRond(cijfers.totaal.verwacht)} klein={cijfers.posten.length > 0}>
          <span>
            {cijfers.posten.length === 0
              ? "nog geen posten"
              : teBetalen.length > 0
                ? `verwacht, ${euroRond(cijfers.totaal.open)} te betalen`
                : `verwacht, ${euroRond(cijfers.totaal.betaald)} betaald`}
          </span>
        </Tegel>
        {met.werf ? (
          <Tegel naam="Werf" waarde={cijfers.fotos === 1 ? "1 foto" : `${cijfers.fotos} foto's`} klein>
            <span>
              {cijfers.actiepunten.length === 0
                ? "geen actiepunten open"
                : cijfers.actiepunten.length === 1
                  ? "1 actiepunt open"
                  : `${cijfers.actiepunten.length} actiepunten open`}
            </span>
          </Tegel>
        ) : null}
        <Tegel naam="Dossier" waarde={cijfers.documenten === 1 ? "1 document" : `${cijfers.documenten} documenten`} klein>
          <span>
            {cijfers.onderhoud.length === 0
              ? "nog geen onderhoud gepland"
              : onderhoudTeLaat > 0
                ? `${onderhoudTeLaat === 1 ? "1 onderhoudsbeurt" : `${onderhoudTeLaat} onderhoudsbeurten`} te laat`
                : nazorg.onderhoud.length > 0
                  ? `volgend onderhoud ${dagenTekst(volgendOnderhoud)}`
                  : "onderhoud: nog niets genoteerd"}
          </span>
        </Tegel>
        <Tegel naam="Partijen" waarde={stand.partijen.length} />
        <Tegel naam="Opslag" waarde={stand.bytes > 0 ? leesbareGrootte(stand.bytes) : "0 MB"} klein>
          {/* Het gratis niveau van Supabase, zie docs/UITROL.md. */}
          <span>van 1 GB</span>
        </Tegel>
      </Tegels>

      {week.regels.length > 0 ? (
        <Paneel titel="Deze en volgende week">
          <ul className="flex flex-col gap-1 text-sm">
            {week.regels.map((regel) => (
              <li key={`${regel.datum}-${regel.soort}-${regel.tekst}`}>
                <span className="inline-block min-w-[6.5em] text-xs text-muted-foreground">{dagMetWeekdag(regel.datum)}</span> {WEEKSOORTEN[regel.soort]} {regel.tekst}
              </li>
            ))}
          </ul>
          <Hulp className="mt-2">
            <Link href={huispad(huis.id, "/planning")} className={tekstlink}>
              Naar de planning
            </Link>
          </Hulp>
        </Paneel>
      ) : null}

      <Paneel titel="Project" id="project">
        <form action={bewaarProjectActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Veldenrij kolommen={3}>
            <Veld naam="Naam" voor="projectnaam">
              <Input id="projectnaam" name="projectnaam" defaultValue={stand.project.projectnaam ?? ""} placeholder="Ons nieuwe huis" />
            </Veld>
            <Veld naam="Adres" voor="adres">
              <Input id="adres" name="adres" defaultValue={stand.project.adres ?? ""} />
            </Veld>
            <Veld naam="Perceelnummer" voor="perceel">
              <Input id="perceel" name="perceel" defaultValue={stand.project.perceel ?? ""} placeholder="12345A0678/00B000" />
            </Veld>
          </Veldenrij>
          <Hulp>
            Kent Digitaal Vlaanderen het adres nog niet, zoals bij nieuwbouw, vul dan het perceelnummer in: de CaPaKey die Geopunt
            toont als je het perceel aantikt, of die op de omgevingsvergunning staat. Dan zoekt 3D de omgeving bij het perceel. Naam,
            adres en perceel staan enkel in de databank, nooit in de code: de repository is publiek.
          </Hulp>
          <Knoppenrij>
            <Button type="submit">Bewaren</Button>
          </Knoppenrij>
        </form>
      </Paneel>
    </Pagina>
  );
}
