import Link from "next/link";
import { notFound } from "next/navigation";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Teruglink, Tussenkop, Uitklap, Vinkveld } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import { dagenTekst, dagenTussen, korteDatum, vandaag } from "@/lib/bouw/kalender";
import {
  CATEGORIENAMEN_KEUZE,
  EENHEIDKORT,
  EENHEIDNAMEN,
  deadlineVan,
  dringendheid,
  hoeveelheidVan,
  korteNaam,
  meerprijzen,
} from "@/lib/bouw/keuzes";
import { leesBestanden, lijstGebouwen, lijstPartijen, lijstRuimtes, lijstVerdiepingen } from "@/lib/bouw/opslag";
import { tijdelijkeUrl } from "@/lib/bouw/opslagruimte";
import { huispad } from "@/lib/bouw/paden";
import { fotosVanOptie, leesKeuze, lijstBeslissingen, lijstOpties, lijstPlanning, lijstVoorkeuren } from "@/lib/bouw/regie-opslag";
import { sorteerVerdiepingen, verdiepingNaam } from "@/lib/bouw/weergave";
import { datum, datumTijd } from "@/lib/format";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { zacht } from "../../geld/opmaak";
import { heropenActie, verwijderKeuzeActie, voegOptieToeActie, wijzigKeuzeActie } from "../acties";
import { Keuzevelden, Optievelden } from "../velden";
import { Optiekaart } from "./optiekaart";

export const dynamic = "force-dynamic";

const getal = (waarde: number) => waarde.toLocaleString("nl-BE", { maximumFractionDigits: 2 });

export default async function Keuzepagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string; id: string }>;
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const [{ id }, { melding, soort }] = await Promise.all([params, searchParams]);
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const keuzeId = leesId(id);
  const keuze = keuzeId ? await leesKeuze(huis.id, keuzeId) : null;
  if (!keuze) notFound();

  const [opties, voorkeuren, planning, partijen, ruimtes, verdiepingen, gebouwen, beslissingen] = await Promise.all([
    lijstOpties(huis.id, [keuze.id]),
    lijstVoorkeuren(huis.id, [keuze.id]),
    lijstPlanning(huis.id),
    lijstPartijen(huis.id),
    lijstRuimtes(huis.id),
    lijstVerdiepingen(huis.id),
    lijstGebouwen(huis.id),
    lijstBeslissingen(huis.id),
  ]);

  // Een foto toont de browser via een ondertekende URL van een uur: die van de optie, en die in het echt.
  const bestanden = await leesBestanden(huis.id, opties.flatMap(fotosVanOptie));
  const fotos = new Map(
    await Promise.all(
      bestanden.map(async (bestand) => [bestand.id, await tijdelijkeUrl(bestand.pad, 3600).catch(() => null)] as const),
    ),
  );

  const nu = vandaag();
  const gekoppeld = ruimtes.filter((ruimte) => keuze.ruimte_ids.includes(ruimte.id));
  const hoeveelheid = hoeveelheidVan(keuze, gekoppeld.map((ruimte) => ruimte.oppervlakte_m2));
  const prijzen = meerprijzen(opties, hoeveelheid.waarde);
  const deadline = deadlineVan(keuze, planning);
  const gekozen = opties.find((optie) => optie.id === keuze.gekozen_optie_id);
  const mijnVoorkeur = voorkeuren.find((voorkeur) => voorkeur.wie === ik.email)?.optie_id ?? null;
  const partijnaam = (partijId: number | null) => partijen.find((partij) => partij.id === partijId)?.naam ?? null;
  const geschiedenis = beslissingen.filter((beslissing) => beslissing.keuze_id === keuze.id);
  const heeftBasis = opties.some((optie) => optie.basis);
  const geordend = sorteerVerdiepingen(verdiepingen, gebouwen);

  return (
    <Pagina breed>
      <Paginakop
        terug={<Teruglink href={huispad(huis.id, "/keuzes")}>Keuzes</Teruglink>}
        titel={keuze.titel}
        onder={
          <>
            {CATEGORIENAMEN_KEUZE[keuze.categorie]}
            {keuze.omschrijving ? ` · ${keuze.omschrijving}` : ""}
            {keuze.partij_id ? ` · ${partijnaam(keuze.partij_id)}` : ""}
          </>
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      {gekozen ? (
        <Melding
          soort="goed"
          actie={
            <form action={heropenActie.bind(null, huis.id)}>
              <input type="hidden" name="id" value={keuze.id} />
              <Bevestigknop vraag={`${keuze.titel} terug open zetten?`} variant="outline" size="sm">
                Terug open zetten
              </Bevestigknop>
            </form>
          }
        >
          <p>
            <strong>Beslist: {gekozen.naam}</strong>
            {keuze.beslist_op ? ` op ${datumTijd(keuze.beslist_op)}` : ""}
            {keuze.beslist_door ? ` door ${keuze.beslist_door}` : ""}.
          </p>
        </Melding>
      ) : deadline ? (
        <Melding soort={dringendheid(dagenTussen(nu, deadline.datum)) === "later" ? "info" : "let-op"}>
          <strong>
            Beslissen tegen {korteDatum(deadline.datum, nu)} ({dagenTekst(dagenTussen(nu, deadline.datum))})
          </strong>
          {deadline.uitleg ? <Hulp>Dat volgt uit de planning: {deadline.uitleg}.</Hulp> : null}
        </Melding>
      ) : null}

      <Hulp>
        {keuze.eenheid === "totaal"
          ? "De prijzen van de opties zijn bedragen in totaal."
          : hoeveelheid.waarde === null
            ? `De prijzen zijn ${EENHEIDNAMEN[keuze.eenheid]}. Vul een hoeveelheid in${keuze.eenheid === "m2" ? " of koppel ruimtes" : ""}, dan volgen de totalen.`
            : `Hoeveelheid: ${getal(hoeveelheid.waarde)} ${EENHEIDKORT[keuze.eenheid]}${
                hoeveelheid.bron === "ruimtes"
                  ? `, uit ${gekoppeld.length === 1 ? "1 ruimte" : `${gekoppeld.length} ruimtes`} (${gekoppeld.map((ruimte) => ruimte.naam).join(", ")})`
                  : ", met de hand"
              }. Prijzen incl. btw.`}
      </Hulp>

      <Tussenkop>Opties</Tussenkop>
      {opties.length === 0 ? (
        <Paneel>
          <Leeg>Nog geen opties. Zet er hieronder een of meer bij.</Leeg>
        </Paneel>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))] items-start gap-3">
          {opties.map((optie) => (
            <Optiekaart
              key={optie.id}
              huisId={huis.id}
              optie={optie}
              keuze={keuze}
              prijs={prijzen.get(optie.id)}
              fans={voorkeuren.filter((voorkeur) => voorkeur.optie_id === optie.id)}
              foto={optie.foto_bestand_id ? (fotos.get(optie.foto_bestand_id) ?? null) : null}
              referentie={optie.referentie_bestand_id ? (fotos.get(optie.referentie_bestand_id) ?? null) : null}
              mijnVoorkeur={mijnVoorkeur}
              leverancier={partijnaam(optie.leverancier_id)}
              heeftBasis={heeftBasis}
              aantalOpties={opties.length}
              partijen={partijen}
            />
          ))}
        </div>
      )}

      <Paneel titel="Optie toevoegen">
        <form action={voegOptieToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <input type="hidden" name="keuze_id" value={keuze.id} />
          <Optievelden eenheid={keuze.eenheid} partijen={partijen} voorvoegsel="nieuw" />
          <Hulp>Een foto zet je erbij zodra de optie bestaat.</Hulp>
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>

      <Paneel titel="Keuze">
        <Uitklap titel="Titel, deadline, hoeveelheid en ruimtes wijzigen">
          <form action={wijzigKeuzeActie.bind(null, huis.id)} className="flex flex-col gap-3">
            <input type="hidden" name="id" value={keuze.id} />
            <Keuzevelden keuze={keuze} planning={planning} partijen={partijen} voorvoegsel="keuze" />
            {ruimtes.length > 0 ? (
              <fieldset className="m-0 flex min-w-0 flex-col gap-2 p-0">
                <legend className="mb-1.5 p-0 text-sm font-semibold">Op welke ruimtes slaat dit?</legend>
                {geordend.map((verdieping) => {
                  const eigen = ruimtes.filter((ruimte) => ruimte.verdieping_id === verdieping.id);
                  if (eigen.length === 0) return null;
                  return (
                    <div key={verdieping.id} className="flex flex-wrap gap-x-4">
                      <div className={`${zacht} basis-full`}>{verdiepingNaam(verdieping, gebouwen)}</div>
                      {eigen.map((ruimte) => (
                        <Vinkveld key={ruimte.id} name="ruimte" value={ruimte.id} defaultChecked={keuze.ruimte_ids.includes(ruimte.id)}>
                          {ruimte.naam} <span className={zacht}>{getal(ruimte.oppervlakte_m2)} m²</span>
                        </Vinkveld>
                      ))}
                    </div>
                  );
                })}
              </fieldset>
            ) : null}
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
              <Bevestigknop
                vraag={`${keuze.titel} verwijderen, met alle opties en foto's?`}
                formAction={verwijderKeuzeActie.bind(null, huis.id)}
              >
                Keuze verwijderen
              </Bevestigknop>
            </Knoppenrij>
          </form>
        </Uitklap>
      </Paneel>

      {geschiedenis.length > 0 ? (
        <Paneel titel="Geschiedenis">
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            {geschiedenis.map((beslissing) => (
              <li key={beslissing.id}>
                {datum(beslissing.datum)}: {beslissing.beslissing}
                {beslissing.door ? <span className={zacht}> · {beslissing.door}</span> : null}
              </li>
            ))}
          </ul>
        </Paneel>
      ) : null}

      <Hulp>Jouw voorkeur telt als {korteNaam(ik.naam, ik.email)}.</Hulp>
    </Pagina>
  );
}
