import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding } from "@/components/jandra/melding";
import { Leeg, Pagina, Paginakop, Paneel } from "@/components/jandra/paneel";
import { laadDrie, type Driegegevens } from "@/lib/bouw/drie/laden";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id } from "@/lib/bouw/invoer";
import { heeftOnderdeel } from "@/lib/bouw/onderdelen";
import { huispad } from "@/lib/bouw/paden";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { DrieLader } from "./drie-lader";

export const dynamic = "force-dynamic";

export default async function Driepagina({ params, searchParams }: { params: Promise<{ huis: string }>; searchParams: Promise<{ beeld?: string }> }) {
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  // Vanuit Ruimtes: een beeld dat meteen open moet.
  const beeldId = id((await searchParams).beeld ?? "");
  let gegevens: Driegegevens;
  try {
    gegevens = await laadDrie(huis.id, ik.email, {
      metAdres: Boolean(huis.adres?.trim() || huis.perceel),
      metKeuzes: heeftOnderdeel(huis.soort, "keuzes"),
    });
  } catch (fout) {
    return (
      <Pagina>
        <Paginakop titel="3D" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  const metRuimtes = gegevens.verdiepingen.filter((v) => v.ruimtes.length > 0);
  const zonderMuren = metRuimtes.filter((v) => !v.metMuren);

  return (
    // De 3D-pagina gebruikt de volle breedte van het venster; zie .drie-pagina in globals.css.
    <div className="ui drie-pagina flex flex-col gap-4 pt-4">
      <Paginakop
        titel="3D"
        onder={
          <span>
            Het huis uit de omgezette grondplannen
            {heeftOnderdeel(huis.soort, "keuzes") ? (
              <>
                , met de materialen uit de{" "}
                <Link href={huispad(huis.id, "/keuzes")} className="underline underline-offset-2">
                  keuzes
                </Link>
              </>
            ) : null}
            .
          </span>
        }
      />

      {metRuimtes.length === 0 ? (
        <Paneel className="max-w-[760px]">
          <Leeg>
            Nog niets om te tonen. Zet eerst een grondplan om bij{" "}
            <Link href={huispad(huis.id, "/plannen")} className="underline underline-offset-2">
              Plannen
            </Link>
            .
          </Leeg>
        </Paneel>
      ) : (
        <>
          {zonderMuren.length > 0 ? (
            <Melding soort="let-op">
              {zonderMuren.map((v) => v.naam).join(", ")} {zonderMuren.length === 1 ? "heeft" : "hebben"} nog geen muren:
              die komen bij het omzetten mee sinds deze versie van de app. Zet{" "}
              {zonderMuren.map((v, i) => (
                <span key={v.id}>
                  {i > 0 ? ", " : ""}
                  {v.grondplanId ? (
                    <Link href={huispad(huis.id, `/plannen/${v.grondplanId}/omzetten`)} className="underline underline-offset-2">
                      {v.naam.toLowerCase()}
                    </Link>
                  ) : (
                    v.naam.toLowerCase()
                  )}
                </span>
              ))}{" "}
              opnieuw om en bevestig.
            </Melding>
          ) : null}
          <div className="oud min-w-0">
            <DrieLader huisId={huis.id} gegevens={gegevens} beeldId={beeldId} />
          </div>
        </>
      )}
    </div>
  );
}
