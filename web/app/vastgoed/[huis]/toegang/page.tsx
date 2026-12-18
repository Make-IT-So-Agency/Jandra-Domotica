import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Leeg, Pagina, Paginakop, Paneel, Tussenkop } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Badge } from "@/components/ui/badge";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { plusDagen, vandaag } from "@/lib/bouw/kalender";
import { korteNaam } from "@/lib/bouw/keuzes";
import { RECHTNAMEN, STANDAARD_GELDIG_DAGEN, standVanLink } from "@/lib/bouw/linkregels";
import { lijstInzendingen, lijstLinks, type Inzending, type Link as Toegangslink } from "@/lib/bouw/links";
import { rechtenBinnenSoort, rechtenVoorSoort } from "@/lib/bouw/onderdelen";
import { lijstPartijen } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import type { Partij } from "@/lib/bouw/types";
import { datum, datumTijd } from "@/lib/format";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { trekLinkInActie } from "./acties";
import { NieuweLink } from "./nieuwe-link";
import { tekstlink } from "../../klapkaart";

export const dynamic = "force-dynamic";

const STANDNAMEN = { actief: "actief", verlopen: "verlopen", ingetrokken: "ingetrokken" } as const;

export default async function Toegangspagina({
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
  let links: Toegangslink[];
  let partijen: Partij[];
  let inzendingen: Inzending[];
  try {
    [links, partijen, inzendingen] = await Promise.all([
      lijstLinks(huis.id),
      lijstPartijen(huis.id),
      lijstInzendingen(huis.id),
    ]);
  } catch (fout) {
    return (
      <Pagina breed>
        <Paginakop titel="Toegang" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  const nu = new Date();
  const naam = (partijId: number) => partijen.find((partij) => partij.id === partijId)?.naam ?? "Verwijderde partij";

  return (
    <Pagina breed>
      <Paginakop
        titel="Toegang"
        onder={
          <span>
            Een persoonlijke link voor de architect, de aannemers en de leveranciers: zonder account, met een vervaldatum,
            en enkel wat je aanvinkt. Wat ze insturen, wacht tot jullie het verwerken: een dossier bij{" "}
            <Link href={huispad(huis.id, "/plannen#inzendingen")} className={tekstlink}>
              Plannen
            </Link>
            , een offerte of factuur bij{" "}
            <Link href={huispad(huis.id, "/geld#inzendingen")} className={tekstlink}>
              Geld
            </Link>
            .
          </span>
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      {links.length > 0 ? (
        <Paneel>
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Voor</Kopcel>
                <Kopcel>Mag</Kopcel>
                <Kopcel>Werkt tot</Kopcel>
                <Kopcel>Laatst gebruikt</Kopcel>
                <Kopcel>Ingestuurd</Kopcel>
                <Kopcel smal />
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {links.map((link) => {
                const stand = standVanLink(link, nu);
                return (
                  <Rij key={link.id}>
                    <Cel>
                      {naam(link.partij_id)}{" "}
                      <Badge variant={stand === "actief" ? "secondary" : "outline"} className="align-middle">
                        {STANDNAMEN[stand]}
                      </Badge>
                    </Cel>
                    <Cel loopt className="min-w-56">
                      {rechtenBinnenSoort(link.rechten, huis.soort).map((recht) => RECHTNAMEN[recht]).join("; ")}
                    </Cel>
                    <Cel>{stand === "ingetrokken" ? `ingetrokken op ${datum(link.ingetrokken_op)}` : datum(link.vervalt_op)}</Cel>
                    <Cel>{link.laatst_gebruikt_op ? datumTijd(link.laatst_gebruikt_op) : "nog niet"}</Cel>
                    <Cel>{inzendingen.filter((inzending) => inzending.link_id === link.id).length}</Cel>
                    <Cel smal>
                      {stand === "actief" ? (
                        <form action={trekLinkInActie.bind(null, huis.id)}>
                          <input type="hidden" name="id" value={link.id} />
                          <Bevestigknop vraag={`De link van ${naam(link.partij_id)} intrekken? Hij werkt dan meteen niet meer.`} size="sm">
                            Intrekken
                          </Bevestigknop>
                        </form>
                      ) : null}
                    </Cel>
                  </Rij>
                );
              })}
            </Tabelromp>
          </Tabel>
        </Paneel>
      ) : (
        <Paneel>
          <Leeg>Nog geen links.</Leeg>
        </Paneel>
      )}

      <Tussenkop>Nieuwe link</Tussenkop>
      <NieuweLink
        huisId={huis.id}
        mogelijk={rechtenVoorSoort(huis.soort)}
        partijen={partijen.map((partij) => ({
          id: partij.id,
          naam: partij.naam,
          soort: partij.soort,
          email: partij.email,
          contactpersoon: partij.contactpersoon,
        }))}
        vervaldatum={plusDagen(vandaag(), STANDAARD_GELDIG_DAGEN)}
        afzender={korteNaam(ik.naam, ik.email)}
      />

      <Hulp>
        De app bewaart van een link enkel een vingerafdruk (SHA-256), nooit de link zelf. Een link toont nooit prijzen,
        het adres of de opmerkingen in de planning.
      </Hulp>
    </Pagina>
  );
}
