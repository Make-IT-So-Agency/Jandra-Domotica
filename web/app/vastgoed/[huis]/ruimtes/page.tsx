import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Leeg, Pagina, Paginakop, Paneel, Tussenkop } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp, Tabelvoet } from "@/components/jandra/tabel";
import { lijstBeelden } from "@/lib/bouw/beelden-opslag";
import { trappenOpPlan } from "@/lib/bouw/drie/trappen";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { kaderVan } from "@/lib/bouw/omzetting/geometrie";
import { omzetstand, teDoen } from "@/lib/bouw/omzetting/reeks";
import { bevestigdGrondplan } from "@/lib/bouw/omzetting/referentie";
import type { Trapvoorstel } from "@/lib/bouw/omzetting/types";
import {
  leesBestanden,
  leesMurenEnOpeningen,
  lijstGebouwen,
  lijstOmzettingen,
  lijstPlannen,
  lijstPunten,
  lijstRuimtes,
  lijstVerdiepingen,
} from "@/lib/bouw/opslag";
import { tijdelijkeUrls } from "@/lib/bouw/opslagruimte";
import { huispad } from "@/lib/bouw/paden";
import { CATEGORIEKLEUREN, ruimteVan, soortVan, type Punt } from "@/lib/bouw/punten";
import { RUIMTENAMEN, type Gebouw, type Ruimte, type Verdieping } from "@/lib/bouw/types";
import { sorteerVerdiepingen } from "@/lib/bouw/weergave";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { tekstlink } from "../../klapkaart";
import { Omzetoproep } from "../plannen/omzetten/oproep";
import { Ruimteplan } from "./ruimteplan";

export const dynamic = "force-dynamic";

const m2 = (waarde: number) => `${waarde.toFixed(2).replace(".", ",")} m²`;
const meter = (waarde: number | null) => (waarde === null ? "—" : `${waarde.toFixed(2).replace(".", ",")} m`);

export default async function Ruimtespagina({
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
  let gebouwen: Gebouw[];
  let verdiepingen: Verdieping[];
  let ruimtes: Ruimte[];
  let grondplannen: { id: number; verdieping_id: number | null }[];
  let punten: Punt[];
  let nogOmTeZetten: number;
  let verouderd: number;
  let trappenPer: Map<number, Trapvoorstel[]>;
  // De beelden die een ruimte tonen, zoals renders: een tik opent ze in 3D.
  let beelden: { id: number; titel: string; ruimteId: number; url: string | null }[];
  try {
    const [g, v, r, p, pt] = await Promise.all([
      lijstGebouwen(huis.id),
      lijstVerdiepingen(huis.id),
      lijstRuimtes(huis.id),
      lijstPlannen(huis.id),
      lijstPunten(huis.id),
    ]);
    gebouwen = g;
    verdiepingen = sorteerVerdiepingen(v, g);
    ruimtes = r;
    grondplannen = p.filter((plan) => plan.soort === "grondplan" && plan.versies.length > 0);
    punten = pt;
    const omzettingen = await lijstOmzettingen(p.flatMap((plan) => plan.versies.map((versie) => versie.id)));
    const { bevestigd, oud } = omzetstand(omzettingen);
    ({ open: nogOmTeZetten, verouderd } = teDoen(p, v, g, bevestigd, oud));
    // De trappen die de omzetting op het bevestigde grondplan vond, zoals 3D ze leest.
    const versies = v.flatMap((verdieping) => {
      const grondplan = bevestigdGrondplan(p, verdieping.id, bevestigd);
      return grondplan ? [[verdieping.id, grondplan.versie.id] as const] : [];
    });
    const bewaard = await leesMurenEnOpeningen(versies.map(([, versieId]) => versieId));
    trappenPer = new Map(versies.map(([verdiepingId, versieId]) => [verdiepingId, bewaard.get(versieId)?.trappen ?? []]));
    const metRuimte = (await lijstBeelden(huis.id)).flatMap((b) => (b.ruimte_id === null ? [] : [{ ...b, ruimte_id: b.ruimte_id }]));
    const bestanden = await leesBestanden(huis.id, metRuimte.map((b) => b.bestand_id));
    // Zonder URL's blijft de pagina staan, met de titels.
    const urls = await tijdelijkeUrls(bestanden.map((b) => b.pad), 3600).catch(() => new Map<string, string>());
    const padVan = new Map(bestanden.map((b) => [b.id, b.pad]));
    beelden = metRuimte.map((b) => ({ id: b.id, titel: b.titel, ruimteId: b.ruimte_id, url: urls.get(padVan.get(b.bestand_id) ?? "") ?? null }));
  } catch (fout) {
    return (
      <Pagina breed>
        <Paginakop titel="Ruimtes" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  return (
    <Pagina breed>
      <Paginakop
        titel="Ruimtes"
        onder="De ruimtes per verdieping, zoals ze uit de grondplannen van de architect omgezet en bevestigd zijn. De oppervlakte is netto, binnen de muren. Een ruimte verbeteren doe je bij het omzetten van het grondplan."
      />

      <Urlmelding soort={soort} melding={melding} />
      <Omzetoproep huisId={huis.id} aantal={nogOmTeZetten} verouderd={verouderd} />

      {verdiepingen.length === 0 ? (
        <Paneel>
          <Leeg>
            Nog geen verdiepingen. Lees het dossier van de architect in bij{" "}
            <Link href={huispad(huis.id, "/plannen")} className={tekstlink}>
              Plannen
            </Link>
            .
          </Leeg>
        </Paneel>
      ) : null}

      {gebouwen.map((gebouw) => {
        const eigen = verdiepingen.filter((v) => v.gebouw_id === gebouw.id);
        if (eigen.length === 0) return null;
        const vanGebouw = ruimtes.filter((r) => eigen.some((v) => v.id === r.verdieping_id));
        const kader = vanGebouw.length > 0 ? kaderVan(vanGebouw.flatMap((r) => r.veelhoek[0] ?? [])) : null;
        const trappen = trappenOpPlan(eigen, trappenPer);
        return (
          <section key={gebouw.id} aria-label={gebouw.naam} className="flex flex-col gap-4">
            {gebouwen.length > 1 ? <Tussenkop>{gebouw.naam}</Tussenkop> : null}
            {eigen.map((verdieping) => {
              const lijst = vanGebouw
                .filter((r) => r.verdieping_id === verdieping.id)
                .sort((a, b) => b.oppervlakte_m2 - a.oppervlakte_m2);
              const totaal = lijst.reduce((som, r) => som + r.oppervlakte_m2, 0);
              const grondplan = grondplannen.find((plan) => plan.verdieping_id === verdieping.id);
              const eigenPunten = punten.filter((p) => p.verdieping_id === verdieping.id);
              const beeldenHier = beelden.filter((b) => lijst.some((r) => r.id === b.ruimteId));
              const puntenPerRuimte = new Map<number | null, number>();
              for (const punt of eigenPunten) {
                const ruimte = ruimteVan(punt, lijst);
                puntenPerRuimte.set(ruimte, (puntenPerRuimte.get(ruimte) ?? 0) + punt.aantal);
              }
              return (
                <div key={verdieping.id} id={`verdieping-${verdieping.id}`} className="flex scroll-mt-4 flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs breed:p-5">
                  <h3 className="font-heading text-base font-semibold">
                    {verdieping.naam}{" "}
                    <span className="font-sans text-xs font-normal text-muted-foreground">
                      · {lijst.length === 1 ? "1 ruimte" : `${lijst.length} ruimtes`}
                      {lijst.length > 0 ? `, samen ${m2(totaal)}` : ""}
                      {verdieping.vloerpeil_m !== null ? ` · peil ${meter(verdieping.vloerpeil_m)}` : ""}
                      {verdieping.plafondhoogte_m !== null ? ` · plafond ${meter(verdieping.plafondhoogte_m)}` : ""}
                    </span>
                  </h3>
                  {lijst.length === 0 ? (
                    <Leeg>
                      Nog geen ruimtes.{" "}
                      {grondplan ? (
                        <Link href={huispad(huis.id, `/plannen/${grondplan.id}/omzetten`)} className={tekstlink}>
                          Zet het grondplan om
                        </Link>
                      ) : (
                        "Hang eerst een grondplan aan deze verdieping."
                      )}
                    </Leeg>
                  ) : (
                    <>
                      {kader ? (
                        // De tekening houdt haar eigen opmaak.
                        <div className="oud">
                          <Ruimteplan
                            ruimtes={lijst}
                            kader={kader}
                            trappen={trappen.get(verdieping.id)}
                            punten={eigenPunten.map((punt) => {
                              const soort = soortVan(punt.soort);
                              return {
                                id: punt.id,
                                x_m: punt.x_m,
                                y_m: punt.y_m,
                                kleur: CATEGORIEKLEUREN[soort?.categorie ?? "andere"],
                                naam: soort?.naam ?? punt.soort,
                              };
                            })}
                          />
                        </div>
                      ) : null}
                      <Tabel>
                        <Tabelkop>
                          <Rij>
                            <Kopcel>Ruimte</Kopcel>
                            <Kopcel>Soort</Kopcel>
                            <Kopcel getal>Oppervlakte</Kopcel>
                            <Kopcel getal>Volgens plan</Kopcel>
                            <Kopcel getal>Plafondhoogte</Kopcel>
                            <Kopcel getal>Punten</Kopcel>
                          </Rij>
                        </Tabelkop>
                        <Tabelromp>
                          {lijst.map((ruimte) => (
                            <Rij key={ruimte.id} id={`ruimte-${ruimte.id}`}>
                              <Cel>{ruimte.naam}</Cel>
                              <Cel>{RUIMTENAMEN[ruimte.soort] ?? ruimte.soort}</Cel>
                              <Cel getal>{m2(ruimte.oppervlakte_m2)}</Cel>
                              <Cel getal>{ruimte.oppervlakte_plan_m2 === null ? "—" : m2(ruimte.oppervlakte_plan_m2)}</Cel>
                              <Cel getal>{meter(ruimte.plafondhoogte_m ?? verdieping.plafondhoogte_m)}</Cel>
                              <Cel getal>{puntenPerRuimte.get(ruimte.id) ?? 0}</Cel>
                            </Rij>
                          ))}
                        </Tabelromp>
                        <Tabelvoet>
                          <Rij>
                            <Cel>Totaal</Cel>
                            <Cel />
                            <Cel getal>{m2(totaal)}</Cel>
                            <Cel />
                            <Cel />
                            <Cel getal>{eigenPunten.reduce((som, p) => som + p.aantal, 0)}</Cel>
                          </Rij>
                        </Tabelvoet>
                      </Tabel>
                      {beeldenHier.length > 0 ? (
                        <div className="flex flex-wrap gap-2.5" aria-label="Beelden">
                          {beeldenHier.map((b) => (
                            <Link key={b.id} href={huispad(huis.id, `/3d?beeld=${b.id}`)} className="grid w-40 gap-1 text-[13px]" title="In 3D, vanuit zijn standpunt">
                              {b.url ? (
                                // eslint-disable-next-line @next/next/no-img-element -- een foto uit Storage
                                <img src={b.url} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-md bg-vlak object-cover" />
                              ) : null}
                              <span>
                                {lijst.find((r) => r.id === b.ruimteId)?.naam} · {b.titel}
                              </span>
                            </Link>
                          ))}
                        </div>
                      ) : null}
                      <Hulp>
                        <Link href={huispad(huis.id, `/punten?verdieping=${verdieping.id}`)} className={tekstlink}>
                          Punten zetten
                        </Link>
                        {grondplan ? (
                          <>
                            {" · "}
                            <Link href={huispad(huis.id, `/plannen/${grondplan.id}/omzetten`)} className={tekstlink}>
                              Ruimtes verbeteren bij het grondplan
                            </Link>
                          </>
                        ) : null}
                      </Hulp>
                    </>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
    </Pagina>
  );
}
