import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding } from "@/components/jandra/melding";
import { Keuzebalk, Leeg, Pagina, Paginakop, Paneel } from "@/components/jandra/paneel";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import { bevestigdGrondplan } from "@/lib/bouw/omzetting/referentie";
import { leesMurenEnOpeningen, lijstGebouwen, lijstOmzettingen, lijstPlannen, lijstRuimtes, lijstVerdiepingen } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import { sorteerVerdiepingen, verdiepingNaam } from "@/lib/bouw/weergave";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { STANDAARD_PLAFOND } from "@/lib/bouw/drie/model";

import { VerbeterLader } from "./verbeter-lader";

export const dynamic = "force-dynamic";

/**
 * Muren, ramen en deuren verbeteren op het plan, per verdieping: het plan
 * wordt niet altijd perfect omgezet. Wat hier verbeterd wordt, bouwt het
 * 3D-model mee (zie lib/bouw/drie/correcties.ts).
 */
export default async function Verbeterpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ verdieping?: string }>;
}) {
  const { verdieping: gevraagd } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const [gebouwen, alleVerdiepingen, plannen] = await Promise.all([lijstGebouwen(huis.id), lijstVerdiepingen(huis.id), lijstPlannen(huis.id)]);
  const omzettingen = await lijstOmzettingen(plannen.flatMap((p) => p.versies.map((v) => v.id)));
  const bevestigd = new Set(omzettingen.map((o) => o.planversie_id));
  // Enkel een verdieping met een bevestigd grondplan: daar komen de muren vandaan.
  const verdiepingen = sorteerVerdiepingen(alleVerdiepingen, gebouwen).filter((v) => bevestigdGrondplan(plannen, v.id, bevestigd));

  const kop = (
    <Paginakop
      titel="Muren, ramen en deuren verbeteren"
      onder={
        <span className="max-w-[760px]">
          Het plan wordt niet altijd perfect omgezet. Wat je hier verbetert, bouwt het{" "}
          <Link href={huispad(huis.id, "/3d")} className="underline underline-offset-2">
            3D-model
          </Link>{" "}
          mee, en het blijft staan bij een nieuwe versie van het plan.
        </span>
      }
    />
  );

  const gekozenId = leesId(gevraagd ?? "");
  const verdieping = verdiepingen.find((v) => v.id === gekozenId) ?? verdiepingen[0] ?? null;
  const grondplan = verdieping ? bevestigdGrondplan(plannen, verdieping.id, bevestigd) : null;
  if (!verdieping || !grondplan) {
    return (
      <Pagina>
        {kop}
        <Paneel>
          <Leeg>
            Nog geen omgezet grondplan. Zet eerst een grondplan om bij{" "}
            <Link href={huispad(huis.id, "/plannen")} className="underline underline-offset-2">
              Plannen
            </Link>
            .
          </Leeg>
        </Paneel>
      </Pagina>
    );
  }

  const [ruimtes, bewaard] = await Promise.all([lijstRuimtes(huis.id, verdieping.id), leesMurenEnOpeningen([grondplan.versie.id])]);
  const omzetting = bewaard.get(grondplan.versie.id);
  const naam = verdiepingNaam(verdieping, gebouwen);

  return (
    // Zonder grens op de breedte: het verbeterplan gebruikt alle plaats die er is.
    <div className="ui flex flex-col gap-4 pt-4">
      {kop}

      <Keuzebalk
        wat="Verdiepingen"
        keuzes={verdiepingen.map((v) => ({
          href: huispad(huis.id, `/3d/verbeteren?verdieping=${v.id}`),
          naam: verdiepingNaam(v, gebouwen),
          actief: v.id === verdieping.id,
        }))}
      />

      {!omzetting || omzetting.muren.length === 0 ? (
        <Melding soort="let-op">
          {naam} werd omgezet voor de app muren las. Zet het{" "}
          <Link href={huispad(huis.id, `/plannen/${grondplan.plan.id}/omzetten`)} className="underline underline-offset-2">
            opnieuw om
          </Link>{" "}
          en bevestig: dan komen de muren mee.
        </Melding>
      ) : (
        <div className="oud min-w-0">
          <VerbeterLader
            huisId={huis.id}
            gegevens={{
              verdieping: { id: verdieping.id, naam, plafond: verdieping.plafondhoogte_m ?? STANDAARD_PLAFOND },
              versie: {
                id: grondplan.versie.id,
                bestandId: grondplan.versie.bestand_id,
                pagina: grondplan.versie.pagina,
                kalibratie: grondplan.kalibratie,
              },
              ruimtes: ruimtes.map((r) => ({ id: r.id, naam: r.naam, ringen: r.veelhoek })),
              muren: omzetting.muren,
              openingen: omzetting.openingen,
              luifels: omzetting.luifels,
              correcties: verdieping.correcties ?? [],
            }}
          />
        </div>
      )}
    </div>
  );
}
