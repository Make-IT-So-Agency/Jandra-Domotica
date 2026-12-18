import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { vandaag } from "@/lib/bouw/kalender";
import { huispad } from "@/lib/bouw/paden";
import { lijstBeslissingen, type Bouwbeslissing } from "@/lib/bouw/regie-opslag";
import { datum } from "@/lib/format";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { verwijderBeslissingActie, voegBeslissingToeActie } from "./acties";
import { tekstlink } from "../../klapkaart";

export const dynamic = "force-dynamic";

export default async function Beslissingenpagina({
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
  let beslissingen: Bouwbeslissing[];
  try {
    beslissingen = await lijstBeslissingen(huis.id);
  } catch (fout) {
    return (
      <Pagina breed>
        <Paginakop titel="Beslissingen" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  return (
    <Pagina breed>
      <Paginakop
        titel="Beslissingen"
        onder={
          <span>
            Wat we wanneer beslist hebben. Een definitieve{" "}
            <Link href={huispad(huis.id, "/keuzes")} className={tekstlink}>
              keuze
            </Link>{" "}
            schrijft hier zelf een regel bij; andere beslissingen, zoals geen kelder of systeem D, zet je er met de hand bij.
          </span>
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      {beslissingen.length === 0 ? (
        <Paneel>
          <Leeg>Nog geen beslissingen.</Leeg>
        </Paneel>
      ) : (
        <Paneel>
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Datum</Kopcel>
                <Kopcel>Onderwerp</Kopcel>
                <Kopcel>Beslissing</Kopcel>
                <Kopcel>Door</Kopcel>
                <Kopcel smal />
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {beslissingen.map((beslissing) => (
                <Rij key={beslissing.id}>
                  <Cel>{datum(beslissing.datum)}</Cel>
                  <Cel loopt className="min-w-36">
                    {beslissing.keuze_id ? (
                      <Link href={huispad(huis.id, `/keuzes/${beslissing.keuze_id}`)} className={tekstlink}>
                        {beslissing.onderwerp}
                      </Link>
                    ) : (
                      beslissing.onderwerp
                    )}
                  </Cel>
                  <Cel loopt className="min-w-56">
                    {beslissing.beslissing}
                  </Cel>
                  <Cel>{beslissing.door ?? "—"}</Cel>
                  <Cel smal>
                    {beslissing.keuze_id === null ? (
                      <form action={verwijderBeslissingActie.bind(null, huis.id)}>
                        <input type="hidden" name="id" value={beslissing.id} />
                        <Bevestigknop vraag="Deze beslissing uit het log halen?" variant="outline" size="sm">
                          Verwijderen
                        </Bevestigknop>
                      </form>
                    ) : null}
                  </Cel>
                </Rij>
              ))}
            </Tabelromp>
          </Tabel>
        </Paneel>
      )}

      <Paneel titel="Beslissing toevoegen">
        <form action={voegBeslissingToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Veldenrij kolommen={3}>
            <Veld naam="Datum" voor="beslissing-datum">
              <Input id="beslissing-datum" name="datum" type="date" defaultValue={vandaag()} />
            </Veld>
            <Veld naam="Onderwerp" voor="beslissing-onderwerp">
              <Input id="beslissing-onderwerp" name="onderwerp" required placeholder="Kelder" />
            </Veld>
            <Veld naam="Beslissing" voor="beslissing-tekst">
              <Input id="beslissing-tekst" name="beslissing" required placeholder="Geen kelder, wel een berging naast de garage" />
            </Veld>
          </Veldenrij>
          <Knoppenrij>
            <Button type="submit">Toevoegen</Button>
          </Knoppenrij>
        </form>
      </Paneel>
    </Pagina>
  );
}
