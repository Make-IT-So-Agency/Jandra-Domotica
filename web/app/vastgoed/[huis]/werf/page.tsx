import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Leeg, Pagina, Paginakop, Paneel } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { datum as leesDatum, id as leesId } from "@/lib/bouw/invoer";
import { vandaag } from "@/lib/bouw/kalender";
import { huispad } from "@/lib/bouw/paden";
import { dagkop, perDag } from "@/lib/bouw/werf";
import { fotoUrls, laadPlaatsen, ruimtenaamIn, type Plaatsverdieping } from "@/lib/bouw/werf-laden";
import { lijstWerffotos, type Werffoto } from "@/lib/bouw/werf-opslag";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { Galerij } from "./galerij";
import { Werffotoknop } from "./werffotoknop";
import { Werfmenu } from "./werfmenu";

export const dynamic = "force-dynamic";

/** Zoveel dagen met foto's per pagina: op een gsm is dat al veel scrollen. */
const DAGEN_PER_PAGINA = 10;

export default async function Werfpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string; ruimte?: string; voor?: string }>;
}) {
  const { melding, soort, ruimte, voor } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const ruimteId = leesId(ruimte ?? "");
  const voorDag = leesDatum(voor ?? "");
  let plaatsen: Plaatsverdieping[];
  let fotos: Werffoto[];
  try {
    [plaatsen, fotos] = await Promise.all([laadPlaatsen(huis.id), lijstWerffotos(huis.id, ruimteId ? { ruimteId } : {})]);
  } catch (fout) {
    return (
      <Pagina breed>
        <Paginakop titel="Werf" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  const nu = vandaag();
  const dagen = perDag(fotos).filter((dag) => !voorDag || dag.dag < voorDag);
  const getoond = dagen.slice(0, DAGEN_PER_PAGINA);
  const urls = await fotoUrls(huis.id, getoond.flatMap((dag) => dag.fotos));
  const ruimtenaam = ruimtenaamIn(plaatsen);
  const groepen = plaatsen.map((plaats) => ({
    id: plaats.id,
    naam: plaats.naam,
    ruimtes: plaats.ruimtes.map((r) => ({ id: r.id, naam: r.naam })),
  }));
  const filter = (extra: string) =>
    huispad(huis.id, `/werf?${[ruimteId ? `ruimte=${ruimteId}` : "", extra].filter(Boolean).join("&")}`);

  return (
    <Pagina breed>
      <Paginakop
        titel="Werf"
        onder="Foto's van de werf, per dag en per ruimte. Neem ze vóór alles dichtgaat: later wil je weten waar de leidingen in de muur en de vloer zitten."
      />

      <Werfmenu huisId={huis.id} actief="/werf" />
      <Urlmelding soort={soort} melding={melding} />

      <Werffotoknop huisId={huis.id} groepen={groepen} standaardRuimte={ruimteId} />

      <form method="get" className="flex flex-wrap items-center gap-2">
        <label htmlFor="filter-ruimte" className="text-xs text-muted-foreground">
          Toon
        </label>
        <NativeSelect id="filter-ruimte" name="ruimte" defaultValue={ruimteId ?? ""} className="min-w-44">
          <NativeSelectOption value="">alle foto&apos;s</NativeSelectOption>
          {groepen
            .filter((groep) => groep.ruimtes.length > 0)
            .map((groep) => (
              <NativeSelectOptGroup key={groep.id} label={groep.naam}>
                {groep.ruimtes.map((r) => (
                  <NativeSelectOption key={r.id} value={r.id}>
                    {r.naam}
                  </NativeSelectOption>
                ))}
              </NativeSelectOptGroup>
            ))}
        </NativeSelect>
        <Button type="submit" variant="outline">
          Toon
        </Button>
      </form>

      {getoond.length === 0 ? (
        <Paneel>
          <Leeg>{ruimteId ? `Nog geen foto's van ${ruimtenaam(ruimteId) ?? "deze ruimte"}.` : "Nog geen foto's."}</Leeg>
        </Paneel>
      ) : (
        getoond.map((dag) => (
          <section key={dag.dag} className="flex flex-col gap-2">
            <h2 className="mt-2 font-heading text-lg leading-tight font-semibold">
              {dagkop(dag.dag, nu)}{" "}
              <span className="font-sans text-xs font-normal text-muted-foreground">{dag.fotos.length === 1 ? "1 foto" : `${dag.fotos.length} foto's`}</span>
            </h2>
            <Galerij huisId={huis.id} fotos={dag.fotos} urls={urls} ruimtenaam={ruimtenaam} />
          </section>
        ))
      )}

      {dagen.length > DAGEN_PER_PAGINA ? (
        <p className="text-sm">
          <Link href={filter(`voor=${getoond.at(-1)!.dag}`)} className="font-medium underline underline-offset-2">
            Oudere foto&apos;s →
          </Link>
        </p>
      ) : null}
      {voorDag ? (
        <p className="text-sm">
          <Link href={filter("")} className="font-medium underline underline-offset-2">
            ← De laatste foto&apos;s
          </Link>
        </p>
      ) : null}
    </Pagina>
  );
}
