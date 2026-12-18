import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Keuzebalk, Leeg, Pagina, Paginakop, Paneel, Tussenkop } from "@/components/jandra/paneel";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import { bevestigdGrondplan } from "@/lib/bouw/omzetting/referentie";
import {
  lijstGebouwen,
  lijstOmzettingen,
  lijstPlannen,
  lijstPunten,
  lijstRuimtes,
  lijstVerdiepingen,
} from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import { maakWensenlijst } from "@/lib/bouw/punten";
import { sorteerVerdiepingen, verdiepingNaam } from "@/lib/bouw/weergave";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { PuntenLader } from "./punten-lader";
import { Wenstabel } from "@/components/bouw/wenstabel";

export const dynamic = "force-dynamic";

export default async function Puntenpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ verdieping?: string; melding?: string; soort?: string }>;
}) {
  const { verdieping: gevraagd, melding, soort } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const [gebouwen, alleVerdiepingen, plannen] = await Promise.all([
    lijstGebouwen(huis.id),
    lijstVerdiepingen(huis.id),
    lijstPlannen(huis.id),
  ]);
  const verdiepingen = sorteerVerdiepingen(alleVerdiepingen, gebouwen);
  const omzettingen = await lijstOmzettingen(plannen.flatMap((p) => p.versies.map((v) => v.id)));
  const bevestigd = new Set(omzettingen.map((o) => o.planversie_id));
  const metPlan = verdiepingen.filter((v) => bevestigdGrondplan(plannen, v.id, bevestigd));

  const gekozenId = leesId(gevraagd ?? "");
  const verdieping =
    verdiepingen.find((v) => v.id === gekozenId) ?? metPlan[0] ?? verdiepingen[0] ?? null;

  if (!verdieping) {
    return (
      <Pagina>
        <Paginakop titel="Punten" />
        <Paneel>
          <Leeg>
            Nog geen verdiepingen. Lees eerst het dossier in bij{" "}
            <Link href={huispad(huis.id, "/plannen")} className="underline underline-offset-2">
              Plannen
            </Link>
            .
          </Leeg>
        </Paneel>
      </Pagina>
    );
  }

  const grondplan = bevestigdGrondplan(plannen, verdieping.id, bevestigd);
  const [ruimtes, punten] = await Promise.all([lijstRuimtes(huis.id, verdieping.id), lijstPunten(huis.id, verdieping.id)]);
  const naam = verdiepingNaam(verdieping, gebouwen);
  const lijst = maakWensenlijst(
    [{ id: verdieping.id, naam, plafondhoogte_m: verdieping.plafondhoogte_m }],
    ruimtes.map((r) => ({ id: r.id, naam: r.naam, veelhoek: r.veelhoek, verdieping_id: r.verdieping_id, plafondhoogte_m: r.plafondhoogte_m })),
    punten,
  );

  return (
    // Zonder grens op de breedte: het puntenplan gebruikt alle plaats die er is.
    <div className="ui flex flex-col gap-4 pt-4">
      <Paginakop
        titel="Punten"
        onder={
          <span className="max-w-[760px]">
            Lichtpunten, schakelaars, stopcontacten, netwerk, sensoren en zo verder, op het plan. Daaruit volgt de{" "}
            <Link href={huispad(huis.id, "/punten/wensenlijst")} className="underline underline-offset-2">
              wensenlijst
            </Link>{" "}
            voor de elektricien en de domotica-installateur. De leidingen teken je bij{" "}
            <Link href={huispad(huis.id, `/punten/leidingen?verdieping=${verdieping.id}`)} className="underline underline-offset-2">
              Leidingen
            </Link>
            . Bij{" "}
            <Link href={huispad(huis.id, "/technieken")} className="underline underline-offset-2">
              Technieken
            </Link>{" "}
            staat een voorstel voor de kringen, de kasten en het eendraadschema.
          </span>
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      <Keuzebalk
        wat="Verdiepingen"
        keuzes={verdiepingen.map((v) => ({
          href: huispad(huis.id, `/punten?verdieping=${v.id}`),
          naam: verdiepingNaam(v, gebouwen),
          actief: v.id === verdieping.id,
        }))}
      />

      {grondplan ? (
        <div className="oud min-w-0">
          <PuntenLader
            huisId={huis.id}
            gegevens={{
              verdieping: { id: verdieping.id, naam, plafondhoogte_m: verdieping.plafondhoogte_m },
              versie: {
                id: grondplan.versie.id,
                bestandId: grondplan.versie.bestand_id,
                pagina: grondplan.versie.pagina,
                kalibratie: grondplan.kalibratie,
              },
              ruimtes: ruimtes.map((r) => ({ id: r.id, naam: r.naam, veelhoek: r.veelhoek })),
              punten,
            }}
          />
        </div>
      ) : (
        <Melding soort="let-op">
          {naam} heeft nog geen omgezet grondplan. Zet het eerst om bij{" "}
          <Link href={huispad(huis.id, "/plannen")} className="underline underline-offset-2">
            Plannen
          </Link>
          : de punten komen op dat plan, en de ruimtes zeggen waar ze liggen.
        </Melding>
      )}

      <Tussenkop>Op {naam.toLowerCase()}</Tussenkop>
      {lijst.verdiepingen.length === 0 ? (
        <Paneel>
          <Leeg>Nog geen punten.</Leeg>
        </Paneel>
      ) : (
        <div className="oud min-w-0">
          <Wenstabel lijst={lijst} />
        </div>
      )}
    </div>
  );
}
