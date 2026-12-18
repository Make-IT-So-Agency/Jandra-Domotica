import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { leesbareGrootte } from "@/lib/bouw/bestanden";
import { alsBestaand } from "@/lib/bouw/dossier-inlezen";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import { lijstInzendingen, type Inzending } from "@/lib/bouw/links";
import { omzetstand, teDoen } from "@/lib/bouw/omzetting/reeks";
import {
  leesBestanden,
  lijstGebouwen,
  lijstOmzettingen,
  lijstPartijen,
  lijstPlannen,
  lijstVerdiepingen,
  type PlanMetVersies,
} from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import { PLANNAMEN, SOORTEN_PLAN, type Bestand, type Gebouw, type Partij, type Verdieping } from "@/lib/bouw/types";
import { sorteerPlannen, sorteerVerdiepingen, verdiepingNaam } from "@/lib/bouw/weergave";
import { datum, datumTijd } from "@/lib/format";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { downloadInzendingActie, negeerInzendingActie, voegPlanToeActie } from "./acties";
import { DossierLader } from "./dossier-lader";
import { Omzetoproep } from "./omzetten/oproep";

export const dynamic = "force-dynamic";

export default async function Plannenpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string; inzending?: string }>;
}) {
  const { melding, soort, inzending: gevraagd } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  let plannen: PlanMetVersies[];
  let verdiepingen: Verdieping[];
  let gebouwen: Gebouw[];
  let inzendingen: Inzending[];
  let partijen: Partij[];
  let bestanden: Bestand[];
  let omgezet: ReturnType<typeof omzetstand>;
  try {
    [plannen, verdiepingen, gebouwen, inzendingen, partijen] = await Promise.all([
      lijstPlannen(huis.id),
      lijstVerdiepingen(huis.id),
      lijstGebouwen(huis.id),
      lijstInzendingen(huis.id, { status: "nieuw", soorten: ["plan"] }),
      lijstPartijen(huis.id),
    ]);
    const [b, omzettingen] = await Promise.all([
      leesBestanden(huis.id, inzendingen.map((inzending) => inzending.bestand_id)),
      lijstOmzettingen(plannen.flatMap((plan) => plan.versies.map((versie) => versie.id))),
    ]);
    bestanden = b;
    omgezet = omzetstand(omzettingen);
  } catch (fout) {
    return (
      <Pagina breed>
        <Paginakop titel="Plannen" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }
  const verdiepingVan = new Map(verdiepingen.map((v) => [v.id, v]));
  const gebouwVan = new Map(gebouwen.map((g) => [g.id, g.naam]));
  const gesorteerd = sorteerPlannen(plannen, gebouwen);
  const partijnaam = (partijId: number | null) => partijen.find((partij) => partij.id === partijId)?.naam ?? "Een partij";
  const bestandVan = new Map(bestanden.map((bestand) => [bestand.id, bestand]));
  const gekozen = inzendingen.find((inzending) => inzending.id === leesId(gevraagd ?? ""));
  const { open: nogOmTeZetten, verouderd } = teDoen(plannen, verdiepingen, gebouwen, omgezet.bevestigd, omgezet.oud);

  return (
    <Pagina breed>
      <Paginakop
        titel="Plannen"
        onder="De plannen van de architect, elk met zijn versies. Het dossier met alle bladen lees je in één keer in: de app stelt per blad een plan voor, en een volgend dossier wordt een nieuwe versie van dezelfde plannen."
      />

      <Urlmelding soort={soort} melding={melding} />
      <Omzetoproep huisId={huis.id} aantal={nogOmTeZetten} verouderd={verouderd} />

      {inzendingen.length > 0 ? (
        <Paneel titel="Ingestuurd via een link" id="inzendingen">
          <ul className="flex flex-col divide-y">
            {inzendingen.map((inzending) => {
              const bestand = bestandVan.get(inzending.bestand_id);
              return (
                <li key={inzending.id} className="flex flex-col gap-2 py-3 text-sm first:pt-0 last:pb-0">
                  <div className="[overflow-wrap:anywhere]">
                    {partijnaam(inzending.partij_id)}: <strong>{bestand?.oorspronkelijke_naam ?? "bestand"}</strong>
                    <span className="text-xs text-muted-foreground">
                      {" "}
                      · {datumTijd(inzending.created_at)}
                      {bestand?.grootte_bytes ? ` · ${leesbareGrootte(bestand.grootte_bytes)}` : ""}
                    </span>
                  </div>
                  {inzending.opmerking ? <div className="text-xs text-muted-foreground">"{inzending.opmerking}"</div> : null}
                  <form className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={inzending.id} />
                    <Link className={buttonVariants({ size: "sm" })} href={huispad(huis.id, `/plannen?inzending=${inzending.id}#dossier`)}>
                      Inlezen
                    </Link>
                    <Button type="submit" variant="outline" size="sm" formAction={downloadInzendingActie.bind(null, huis.id)} formNoValidate>
                      Downloaden
                    </Button>
                    <Bevestigknop
                      vraag="Deze inzending negeren? Het bestand wordt verwijderd."
                      formAction={negeerInzendingActie.bind(null, huis.id)}
                      variant="outline"
                      size="sm"
                    >
                      Negeren
                    </Bevestigknop>
                  </form>
                </li>
              );
            })}
          </ul>
        </Paneel>
      ) : null}

      {plannen.length === 0 ? (
        <Paneel>
          <Leeg>Nog geen plannen. Lees hieronder het dossier van de architect in.</Leeg>
        </Paneel>
      ) : (
        <Paneel>
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Plan</Kopcel>
                <Kopcel>Soort</Kopcel>
                <Kopcel>Gebouw</Kopcel>
                <Kopcel>Verdieping</Kopcel>
                <Kopcel>Laatste versie</Kopcel>
                <Kopcel getal>Versies</Kopcel>
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {gesorteerd.map((plan) => {
                const laatste = plan.versies.at(-1);
                return (
                  <Rij key={plan.id}>
                    <Cel>
                      <Link href={huispad(huis.id, `/plannen/${plan.id}`)} className="font-medium underline underline-offset-2">
                        {plan.titel}
                      </Link>
                    </Cel>
                    <Cel>{PLANNAMEN[plan.soort]}</Cel>
                    <Cel>{plan.gebouw_id ? (gebouwVan.get(plan.gebouw_id) ?? "—") : "hele project"}</Cel>
                    <Cel>{plan.verdieping_id ? (verdiepingVan.get(plan.verdieping_id)?.naam ?? "—") : "—"}</Cel>
                    <Cel>{laatste ? `${laatste.label}${laatste.datum ? ` · ${datum(laatste.datum)}` : ""}` : "nog geen"}</Cel>
                    <Cel getal>{plan.versies.length}</Cel>
                  </Rij>
                );
              })}
            </Tabelromp>
          </Tabel>
        </Paneel>
      )}

      {/* Het anker #dossier: hier springen de knop "Inlezen" en het dossier zelf naartoe. */}
      <h2 id="dossier" className="mt-2 font-heading text-lg leading-tight font-semibold">
        Dossier inlezen
      </h2>
      <div className="oud min-w-0">
        <DossierLader
          key={gekozen?.id ?? "eigen"}
          huisId={huis.id}
          inzending={
            gekozen
              ? {
                  id: gekozen.id,
                  naam: bestandVan.get(gekozen.bestand_id)?.oorspronkelijke_naam ?? "dossier.pdf",
                  door: partijnaam(gekozen.partij_id),
                }
              : undefined
          }
          bestaand={{
            plannen: alsBestaand(plannen, gebouwen),
            gebouwen: gebouwen.map((g) => g.naam),
            verdiepingen: verdiepingen.map((v) => ({ gebouw: gebouwVan.get(v.gebouw_id) ?? "", naam: v.naam })),
          }}
        />
      </div>

      <Paneel titel="Eén plan toevoegen" id="toevoegen">
        <form action={voegPlanToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Veldenrij>
            <Veld naam="Titel" voor="titel">
              <Input id="titel" name="titel" required placeholder="Grondplan gelijkvloers" />
            </Veld>
            <Veld naam="Soort" voor="soort">
              <NativeSelect id="soort" name="soort" defaultValue="grondplan">
                {SOORTEN_PLAN.map((s) => (
                  <NativeSelectOption key={s} value={s}>
                    {PLANNAMEN[s]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Veld>
            <Veld naam="Gebouw" voor="gebouw_id">
              <NativeSelect id="gebouw_id" name="gebouw_id" defaultValue={gebouwen[0]?.id ?? ""}>
                {gebouwen.map((g) => (
                  <NativeSelectOption key={g.id} value={g.id}>
                    {g.naam}
                  </NativeSelectOption>
                ))}
                <NativeSelectOption value="">Hele project</NativeSelectOption>
              </NativeSelect>
            </Veld>
            <Veld naam="Verdieping" voor="verdieping_id">
              <NativeSelect id="verdieping_id" name="verdieping_id" defaultValue="">
                <NativeSelectOption value="">Geen</NativeSelectOption>
                {sorteerVerdiepingen(verdiepingen, gebouwen).map((v) => (
                  <NativeSelectOption key={v.id} value={v.id}>
                    {verdiepingNaam(v, gebouwen)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Veld>
          </Veldenrij>
          <Veld naam="Opmerking" voor="opmerking">
            <Input id="opmerking" name="opmerking" />
          </Veld>
          <Hulp>
            {verdiepingen.length === 0 ? (
              <>
                Een grondplan hoort bij een verdieping. Maak die eerst aan bij{" "}
                <Link href={huispad(huis.id, "/verdiepingen")} className="underline underline-offset-2">
                  Verdiepingen
                </Link>
                .
              </>
            ) : (
              "Bij een plan op een verdieping volgt het gebouw uit de verdieping."
            )}
          </Hulp>
          <Knoppenrij>
            <Button type="submit">Plan aanmaken</Button>
          </Knoppenrij>
        </form>
      </Paneel>
    </Pagina>
  );
}
