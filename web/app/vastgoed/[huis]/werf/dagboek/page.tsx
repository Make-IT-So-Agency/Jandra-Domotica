import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Urlmelding } from "@/components/jandra/melding";
import { Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Uitklap, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { datum as leesDatum } from "@/lib/bouw/invoer";
import { vandaag } from "@/lib/bouw/kalender";
import { huispad } from "@/lib/bouw/paden";
import { dagVan, dagkop } from "@/lib/bouw/werf";
import { fotoUrls, laadPlaatsen, ruimtenaamIn } from "@/lib/bouw/werf-laden";
import { lijstDagboek, lijstWerffotos, type Dagboekdag } from "@/lib/bouw/werf-opslag";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { verwijderDagboekActie, voegDagboekToeActie, wijzigDagboekActie } from "../acties";
import { Galerij } from "../galerij";
import { Werffotoknop } from "../werffotoknop";
import { Werfmenu } from "../werfmenu";

export const dynamic = "force-dynamic";

const PER_PAGINA = 15;

function Dagvelden({ dag, voorvoegsel, nu }: { dag?: Dagboekdag; voorvoegsel: string; nu: string }) {
  return (
    <>
      <Veldenrij kolommen={3}>
        <Veld naam="Dag" voor={`${voorvoegsel}-datum`}>
          <Input id={`${voorvoegsel}-datum`} name="datum" type="date" max={nu} defaultValue={dag?.datum ?? nu} required />
        </Veld>
        <Veld naam="Weer" voor={`${voorvoegsel}-weer`}>
          <Input id={`${voorvoegsel}-weer`} name="weer" defaultValue={dag?.weer ?? ""} placeholder="droog, 14 °C" />
        </Veld>
        <Veld naam="Wie was er" voor={`${voorvoegsel}-aanwezig`}>
          <Input id={`${voorvoegsel}-aanwezig`} name="aanwezig" defaultValue={dag?.aanwezig ?? ""} placeholder="metsers (3), elektricien" />
        </Veld>
      </Veldenrij>
      <Veld naam="Wat er gebeurde" voor={`${voorvoegsel}-tekst`}>
        <Textarea
          id={`${voorvoegsel}-tekst`}
          name="tekst"
          rows={4}
          defaultValue={dag?.tekst ?? ""}
          required
          placeholder="Bekisting voor de kelder geplaatst; de pomp voor de bemaling draait."
        />
      </Veld>
    </>
  );
}

export default async function Dagboekpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string; voor?: string }>;
}) {
  const { melding, soort, voor } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const voorDag = leesDatum(voor ?? "");
  const [dagen, fotos, plaatsen] = await Promise.all([lijstDagboek(huis.id), lijstWerffotos(huis.id), laadPlaatsen(huis.id)]);
  const nu = vandaag();
  const reeks = dagen.filter((dag) => !voorDag || dag.datum < voorDag);
  const getoond = reeks.slice(0, PER_PAGINA);

  // De foto's van een dag: die bij deze dag gezet werden, en die op die dag genomen werden.
  const fotosVan = (dag: Dagboekdag) =>
    fotos
      .filter((foto) => foto.dagboek_id === dag.id || (foto.dagboek_id === null && dagVan(foto.genomen_op) === dag.datum))
      .sort((a, b) => a.genomen_op.localeCompare(b.genomen_op));
  const urls = await fotoUrls(huis.id, getoond.flatMap(fotosVan));
  const ruimtenaam = ruimtenaamIn(plaatsen);

  return (
    <Pagina breed>
      <Paginakop titel="Werfdagboek" onder="Per dag wat er gebeurde, wie er was en het weer. De foto's van die dag komen er vanzelf bij." />

      <Werfmenu huisId={huis.id} actief="/werf/dagboek" />
      <Urlmelding soort={soort} melding={melding} />

      <Paneel>
        {/* Zoals Uitklap, maar open zolang het dagboek leeg is. */}
        <details className="group/uitklap" open={dagen.length === 0}>
          <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span className="transition-transform group-open/uitklap:rotate-90" aria-hidden="true">
              ›
            </span>
            Een dag toevoegen
          </summary>
          <form action={voegDagboekToeActie.bind(null, huis.id)} className="mt-2 flex flex-col gap-3">
            <Dagvelden voorvoegsel="nieuw" nu={nu} />
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
            </Knoppenrij>
          </form>
        </details>
      </Paneel>

      {getoond.length === 0 ? (
        <Paneel>
          <Leeg>Het dagboek is nog leeg.</Leeg>
        </Paneel>
      ) : (
        <ol className="flex flex-col gap-4">
          {getoond.map((dag) => {
            const eigen = fotosVan(dag);
            return (
              <li key={dag.id} id={`dag-${dag.id}`} className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-xs breed:p-5">
                <div>
                  <h2 className="font-heading text-lg leading-tight font-semibold">{dagkop(dag.datum, nu)}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[dag.weer, dag.aanwezig ? `aanwezig: ${dag.aanwezig}` : null, dag.door].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <p className="text-sm whitespace-pre-wrap">{dag.tekst}</p>
                {eigen.length > 0 ? <Galerij huisId={huis.id} fotos={eigen} urls={urls} ruimtenaam={ruimtenaam} /> : null}
                <Knoppenrij>
                  <Werffotoknop huisId={huis.id} dagboekId={dag.id} compact label="📷 Foto's bij deze dag" />
                </Knoppenrij>
                <Uitklap titel="Wijzigen">
                  <form action={wijzigDagboekActie.bind(null, huis.id)} className="flex flex-col gap-3">
                    <input type="hidden" name="dag_id" value={dag.id} />
                    <Dagvelden dag={dag} voorvoegsel={`dag-${dag.id}`} nu={nu} />
                    <Knoppenrij>
                      <Button type="submit">Bewaren</Button>
                      <Bevestigknop
                        vraag="Deze dag uit het dagboek halen? De foto's blijven."
                        formAction={verwijderDagboekActie.bind(null, huis.id)}
                      >
                        Verwijderen
                      </Bevestigknop>
                    </Knoppenrij>
                  </form>
                </Uitklap>
              </li>
            );
          })}
        </ol>
      )}

      {reeks.length > PER_PAGINA ? (
        <p className="text-sm">
          <Link href={huispad(huis.id, `/werf/dagboek?voor=${getoond.at(-1)!.datum}`)} className="font-medium underline underline-offset-2">
            Oudere dagen →
          </Link>
        </p>
      ) : null}
      {voorDag ? (
        <p className="text-sm">
          <Link href={huispad(huis.id, "/werf/dagboek")} className="font-medium underline underline-offset-2">
            ← De laatste dagen
          </Link>
        </p>
      ) : null}
    </Pagina>
  );
}
