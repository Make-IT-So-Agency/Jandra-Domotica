import Link from "next/link";
import { notFound } from "next/navigation";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Teruglink, Uitklap, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { leesbareGrootte } from "@/lib/bouw/bestanden";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import {
  leesBestanden,
  leesPlan,
  lijstGebouwen,
  lijstOmzettingen,
  lijstPlanbestanden,
  lijstVerdiepingen,
} from "@/lib/bouw/opslag";
import { WERKWIJZE } from "@/lib/bouw/omzetting/pijplijn";
import { huispad } from "@/lib/bouw/paden";
import { PLANNAMEN, SOORTEN_PLAN, hoortBijVerdieping } from "@/lib/bouw/types";
import { sorteerVerdiepingen, verdiepingNaam, volgendLabel } from "@/lib/bouw/weergave";
import { datum, datumTijd } from "@/lib/format";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { downloadVersieActie, verwijderPlanActie, verwijderVersieActie, wijzigPlanActie } from "../acties";
import { NieuweVersie } from "./nieuwe-versie";
import { ViewerLader } from "./viewer-lader";

export const dynamic = "force-dynamic";

export default async function Plandetail({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string; id: string }>;
  searchParams: Promise<{ versie?: string; melding?: string; soort?: string }>;
}) {
  const [{ id }, { versie: gekozen, melding, soort }] = await Promise.all([params, searchParams]);
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const planId = leesId(id);
  if (!planId) notFound();
  const plan = await leesPlan(huis.id, planId);
  if (!plan) notFound();

  const [verdiepingen, gebouwen, bestanden, allePdfs, omzettingen] = await Promise.all([
    lijstVerdiepingen(huis.id),
    lijstGebouwen(huis.id),
    leesBestanden(huis.id, [...new Set(plan.versies.map((v) => v.bestand_id))]),
    lijstPlanbestanden(huis.id),
    lijstOmzettingen(plan.versies.map((v) => v.id)),
  ]);
  const omzettingVan = new Map(omzettingen.map((o) => [o.planversie_id, o]));
  /** Omgezet met oudere regels: opnieuw omzetten geeft wat de app nu meer leest. */
  const oud = (versieId: number) => (omzettingVan.get(versieId)?.werkwijze ?? WERKWIJZE) < WERKWIJZE;
  const bestandVan = new Map(bestanden.map((b) => [b.id, b]));
  const verdieping = verdiepingen.find((v) => v.id === plan.verdieping_id);
  const gebouw = gebouwen.find((g) => g.id === plan.gebouw_id);

  const getoond = plan.versies.find((v) => String(v.id) === gekozen) ?? plan.versies.at(-1);

  return (
    <Pagina breed>
      <Paginakop
        terug={<Teruglink href={huispad(huis.id, "/plannen")}>Plannen</Teruglink>}
        titel={plan.titel}
        onder={
          <span>
            {PLANNAMEN[plan.soort]}
            {gebouw && gebouwen.length > 1 ? ` · ${gebouw.naam}` : ""}
            {verdieping ? ` · ${verdieping.naam}` : ""}
            {plan.bladcode ? ` · ${plan.bladcode}` : ""}
            {plan.opmerking ? ` · ${plan.opmerking}` : ""}
          </span>
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      {hoortBijVerdieping(plan.soort) && !plan.verdieping_id ? (
        <Melding soort="let-op">
          Dit {PLANNAMEN[plan.soort].toLowerCase()} hangt nog aan geen verdieping. Kies er een hieronder bij
          &laquo;Plan wijzigen&raquo;.
        </Melding>
      ) : null}

      {getoond ? (
        <section aria-label="Plan bekijken" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
            <strong className="font-semibold">{getoond.label}</strong>
            <span className="text-xs text-muted-foreground">
              {getoond.datum ? `${datum(getoond.datum)} · ` : ""}blad {getoond.pagina}
              {omzettingVan.has(getoond.id)
                ? ` · ruimtes bevestigd op ${datumTijd(omzettingVan.get(getoond.id)!.bevestigd_op)}${oud(getoond.id) ? ", met oudere regels" : ""}`
                : ""}
            </span>
            {plan.soort === "grondplan" ? (
              <Link className={buttonVariants({ className: "ml-auto" })} href={huispad(huis.id, `/plannen/${plan.id}/omzetten?versie=${getoond.id}`)}>
                {omzettingVan.has(getoond.id) ? (oud(getoond.id) ? "Opnieuw omzetten" : "Ruimtes nakijken") : "Omzetten naar ruimtes"}
              </Link>
            ) : null}
            {plan.soort === "grondplan" && plan.verdieping_id && omzettingVan.has(getoond.id) ? (
              <Link className={buttonVariants({ variant: "outline" })} href={huispad(huis.id, `/3d/verbeteren?verdieping=${plan.verdieping_id}`)}>
                Muren, ramen en deuren verbeteren
              </Link>
            ) : null}
          </div>
          <div className="oud min-w-0">
            <ViewerLader
              key={getoond.id}
              huisId={huis.id}
              versieId={getoond.id}
              bestandId={getoond.bestand_id}
              pagina={getoond.pagina}
            />
          </div>
        </section>
      ) : (
        <Paneel>
          <Leeg>Dit plan heeft nog geen versie. Laad hieronder de PDF van de architect op.</Leeg>
        </Paneel>
      )}

      {plan.versies.length > 0 ? (
        <Paneel titel="Versies" id="versies">
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Versie</Kopcel>
                <Kopcel>Datum</Kopcel>
                <Kopcel getal>Blad</Kopcel>
                <Kopcel>Bestand</Kopcel>
                <Kopcel>Opgeladen</Kopcel>
                {plan.soort === "grondplan" ? <Kopcel>Ruimtes</Kopcel> : null}
                <Kopcel smal />
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {[...plan.versies].reverse().map((versie) => {
                const bestand = bestandVan.get(versie.bestand_id);
                return (
                  <Rij key={versie.id}>
                    <Cel>
                      {versie.id === getoond?.id ? (
                        <strong>{versie.label}</strong>
                      ) : (
                        <Link href={huispad(huis.id, `/plannen/${plan.id}?versie=${versie.id}`)} className="font-medium underline underline-offset-2">
                          {versie.label}
                        </Link>
                      )}
                    </Cel>
                    <Cel>{versie.datum ? datum(versie.datum) : "—"}</Cel>
                    <Cel getal>{versie.pagina}</Cel>
                    <Cel>
                      {bestand
                        ? `${bestand.oorspronkelijke_naam}${bestand.grootte_bytes ? ` · ${leesbareGrootte(bestand.grootte_bytes)}` : ""}`
                        : "—"}
                    </Cel>
                    <Cel>{datumTijd(versie.created_at)}</Cel>
                    {plan.soort === "grondplan" ? (
                      <Cel>
                        <Link href={huispad(huis.id, `/plannen/${plan.id}/omzetten?versie=${versie.id}`)} className="underline underline-offset-2">
                          {omzettingVan.has(versie.id) ? (oud(versie.id) ? "opnieuw omzetten" : "bevestigd") : "omzetten"}
                        </Link>
                      </Cel>
                    ) : null}
                    <Cel smal>
                      <div className="flex items-center gap-2">
                        <form action={downloadVersieActie.bind(null, huis.id)}>
                          <input type="hidden" name="versie_id" value={versie.id} />
                          <Button type="submit" variant="outline" size="sm">
                            Downloaden
                          </Button>
                        </form>
                        <form action={verwijderVersieActie.bind(null, huis.id)}>
                          <input type="hidden" name="versie_id" value={versie.id} />
                          <input type="hidden" name="plan_id" value={plan.id} />
                          <Bevestigknop vraag={`Versie ${versie.label} verwijderen?`} size="sm">
                            Verwijderen
                          </Bevestigknop>
                        </form>
                      </div>
                    </Cel>
                  </Rij>
                );
              })}
            </Tabelromp>
          </Tabel>
        </Paneel>
      ) : null}

      {/* De titel "Nieuwe versie" staat in het paneel van NieuweVersie zelf. */}
      <NieuweVersie
        huisId={huis.id}
        planId={plan.id}
        voorstelLabel={volgendLabel(plan.versies.map((v) => v.label))}
        bestaandePdfs={allePdfs.map((b) => ({
          id: b.id,
          naam: b.oorspronkelijke_naam,
          opgeladen: datumTijd(b.created_at),
        }))}
      />

      <Paneel>
        <Uitklap titel="Plan wijzigen of verwijderen">
          <form action={wijzigPlanActie.bind(null, huis.id)} className="flex flex-col gap-3">
            <input type="hidden" name="id" value={plan.id} />
            <Veldenrij>
              <Veld naam="Titel" voor="titel">
                <Input id="titel" name="titel" defaultValue={plan.titel} required />
              </Veld>
              <Veld naam="Soort" voor="soort">
                <NativeSelect id="soort" name="soort" defaultValue={plan.soort}>
                  {SOORTEN_PLAN.map((s) => (
                    <NativeSelectOption key={s} value={s}>
                      {PLANNAMEN[s]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Veld>
              <Veld naam="Gebouw" voor="gebouw_id">
                <NativeSelect id="gebouw_id" name="gebouw_id" defaultValue={plan.gebouw_id ?? ""}>
                  {gebouwen.map((g) => (
                    <NativeSelectOption key={g.id} value={g.id}>
                      {g.naam}
                    </NativeSelectOption>
                  ))}
                  <NativeSelectOption value="">Hele project</NativeSelectOption>
                </NativeSelect>
              </Veld>
              <Veld naam="Verdieping" voor="verdieping_id">
                <NativeSelect id="verdieping_id" name="verdieping_id" defaultValue={plan.verdieping_id ?? ""}>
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
              <Input id="opmerking" name="opmerking" defaultValue={plan.opmerking ?? ""} />
            </Veld>
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
              <Bevestigknop
                vraag={`"${plan.titel}" en alle versies verwijderen? Dat kan niet ongedaan gemaakt worden.`}
                formAction={verwijderPlanActie.bind(null, huis.id)}
              >
                Plan en alle versies verwijderen
              </Bevestigknop>
            </Knoppenrij>
          </form>
        </Uitklap>
      </Paneel>
    </Pagina>
  );
}
