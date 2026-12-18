import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Keuzebalk, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Teruglink } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp, Tabelvoet } from "@/components/jandra/tabel";
import { buttonVariants } from "@/components/ui/button";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { huispad } from "@/lib/bouw/paden";
import { CATEGORIEKLEUREN, CATEGORIENAMEN, isVak, VAKKEN, VAKNAMEN, type Vak } from "@/lib/bouw/punten";
import { laadWensenlijst } from "@/lib/bouw/wensenlijst-laden";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { Wenstabel } from "@/components/bouw/wenstabel";

export const dynamic = "force-dynamic";

/** Voor wie de lijst van elk vakgebied is. */
const VOOR: Record<Vak, string> = {
  elektriciteit: "de elektricien en de domotica-installateur",
  sanitair: "de loodgieter en de verwarmingsinstallateur",
};

export default async function Wensenlijstpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ vak?: string }>;
}) {
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const gevraagd = (await searchParams).vak;
  const vak: Vak = isVak(gevraagd) ? gevraagd : "elektriciteit";
  const { lijst } = await laadWensenlijst(huis, vak);

  return (
    <Pagina breed>
      <Paginakop
        terug={<Teruglink href={huispad(huis.id, "/punten")}>Punten</Teruglink>}
        titel="Wensenlijst"
        onder={`Wat er per ruimte moet komen, voor ${VOOR[vak]}. Een download is een momentopname: de datum staat erop. Later dient dezelfde lijst om hun offertes te vergelijken.`}
      />

      <Keuzebalk
        wat="Vakgebieden"
        keuzes={VAKKEN.map((v) => ({ href: huispad(huis.id, `/punten/wensenlijst?vak=${v}`), naam: VAKNAMEN[v], actief: v === vak }))}
      />

      {lijst.aantal === 0 ? (
        <Paneel>
          <Leeg>
            Nog geen punten. Zet ze op het plan bij{" "}
            <Link href={huispad(huis.id, "/punten")} className="underline underline-offset-2">
              Punten
            </Link>
            .
          </Leeg>
        </Paneel>
      ) : (
        <>
          <Knoppenrij>
            <a className={buttonVariants()} href={`/api/bouw/wensenlijst/pdf?huis=${huis.id}&vak=${vak}`}>
              PDF downloaden
            </a>
            <a className={buttonVariants({ variant: "outline" })} href={`/api/bouw/wensenlijst/excel?huis=${huis.id}&vak=${vak}`}>
              Excel downloaden
            </a>
          </Knoppenrij>

          <Paneel titel="Totaal per soort" id="totaal">
            <Tabel>
              <Tabelkop>
                <Rij>
                  <Kopcel>Wat</Kopcel>
                  <Kopcel>Categorie</Kopcel>
                  <Kopcel getal>Aantal</Kopcel>
                </Rij>
              </Tabelkop>
              <Tabelromp>
                {lijst.totalen.map((regel) => (
                  <Rij key={regel.soort}>
                    <Cel>
                      {/* De kleur van de categorie, zoals op het plan. */}
                      <span
                        className="inline-block min-w-[2.6em] rounded px-1 py-px text-center text-[11px] font-bold text-white"
                        style={{ background: CATEGORIEKLEUREN[regel.categorie] }}
                      >
                        {regel.code}
                      </span>{" "}
                      {regel.naam}
                    </Cel>
                    <Cel>{CATEGORIENAMEN[regel.categorie]}</Cel>
                    <Cel getal>{regel.aantal}</Cel>
                  </Rij>
                ))}
              </Tabelromp>
              <Tabelvoet>
                <Rij>
                  <Cel>Totaal</Cel>
                  <Cel />
                  <Cel getal>{lijst.aantal}</Cel>
                </Rij>
              </Tabelvoet>
            </Tabel>
          </Paneel>

          <div className="oud min-w-0">
            <Wenstabel lijst={lijst} metVerdieping />
          </div>
        </>
      )}
    </Pagina>
  );
}
