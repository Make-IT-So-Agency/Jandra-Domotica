import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding } from "@/components/jandra/melding";
import { Paginakop, Paneel, Tegel, Tussenkop, Veld } from "@/components/jandra/paneel";
import { Dragerlabel } from "@/components/jandra/persoonsteken";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DENKFASEN,
  FASEN,
  FASENAMEN,
  FASEUITLEG,
  GEZIN,
  HOE_VAAK_NAMEN,
  dagTekst,
  dragerOp,
  dragerkleur,
  dragernaam,
  gepland,
  lastPerSoort,
  perDomein,
  telling,
  vandaag,
  type Drager,
  type Persoon,
  type Taak,
} from "@/lib/gezin/afspraak";
import { lijstDragers, lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { gezinslid } from "@/lib/toegang";

import { voegTaakToeActie } from "./acties";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Afspraak" };

/** Eén vakje: wie de fase vandaag draagt, en wat er al vastligt voor later. */
function Vakje({ taak, fase, rijen, personen, dag }: { taak: Taak; fase: (typeof FASEN)[number]; rijen: Drager[]; personen: Persoon[]; dag: string }) {
  const nu = dragerOp(rijen, taak.id, fase, dag);
  const straks = gepland(rijen, taak.id, fase, dag);
  const kleur = nu ? dragerkleur(nu, personen) : "";
  return (
    <>
      {nu ? <Dragerlabel naam={dragernaam(nu, personen)} kleur={kleur === "jan" || kleur === "sandra" ? kleur : null} /> : <span className="text-muted-foreground">—</span>}
      {straks ? (
        <div className="mt-0.5 text-xs text-muted-foreground">
          vanaf {dagTekst(straks.geldig_van)}: {dragernaam(straks, personen)}
        </div>
      ) : null}
    </>
  );
}

export default async function Afspraakpagina({
  searchParams,
}: {
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const hub = await leesHub();
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const [personen, alleTaken, rijen] = await Promise.all([lijstPersonen(), lijstTaken(), lijstDragers()]);
  const dag = vandaag();
  const taken = alleTaken.filter((taak) => taak.actief);
  const gestopt = alleTaken.filter((taak) => !taak.actief);
  const domeinen = perDomein(taken);
  const denkwerk = telling(taken, rijen, personen, dag);
  const uitvoeren = telling(taken, rijen, personen, dag, [5]);
  const vakjes = taken.length * DENKFASEN.length - denkwerk.nvt;
  const last = lastPerSoort(taken, rijen, personen, dag);

  const hulp = "text-xs text-muted-foreground";

  return (
    <div className="ui flex max-w-[980px] flex-col gap-4 pt-4">
      <Paginakop titel="Afspraak" onder="Wie welke taak draagt, per fase. De telling gaat over de eerste vier fasen: het denkwerk dat je niet ziet." />

      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}

      <div className="grid grid-cols-2 gap-3 breed:grid-cols-3">
        {denkwerk.perPersoon.map(({ persoon, aantal }) => (
          <Tegel key={persoon.id} naam={persoon.naam} waarde={aantal} kleur={persoon.kleur}>
            <span>van {vakjes} vakjes</span>
            <span>voert alleen uit: {uitvoeren.perPersoon.find((rij) => rij.persoon.id === persoon.id)?.aantal ?? 0}</span>
          </Tegel>
        ))}
        <Tegel naam="Samen" waarde={denkwerk.samen}>
          <span>van {vakjes} vakjes</span>
          <span>voeren samen uit: {uitvoeren.samen}</span>
        </Tegel>
      </div>

      {last.length > 0 ? (
        <Paneel titel="De last per soort taak" id="last" uitleg="Dezelfde telling van het denkwerk, maar per hoe vaak het werk terugkomt. Een vakje bij iets van elke dag weegt anders dan een bij iets van één keer per jaar.">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Komt terug</TableHead>
                <TableHead scope="col" className="text-right">
                  Taken
                </TableHead>
                {denkwerk.perPersoon.map(({ persoon }) => (
                  <TableHead scope="col" key={persoon.id} className="text-right">
                    {persoon.naam}
                  </TableHead>
                ))}
                <TableHead scope="col" className="text-right">
                  Samen
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {last.map((regel) => (
                <TableRow key={regel.soort ?? "geen"}>
                  <TableHead scope="row">{regel.soort ? HOE_VAAK_NAMEN[regel.soort] : "Niet ingedeeld"}</TableHead>
                  <TableCell className="text-right tabular-nums">{regel.taken}</TableCell>
                  {regel.telling.perPersoon.map(({ persoon, aantal }) => (
                    <TableCell key={persoon.id} className="text-right tabular-nums">
                      {aantal}
                    </TableCell>
                  ))}
                  <TableCell className="text-right tabular-nums">{regel.telling.samen}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className={`${hulp} mt-3`}>De cijfers zijn vakjes van het denkwerk (fase 1 tot 4). Hoe vaak een taak terugkomt, pas je aan op de pagina van de taak.</p>
        </Paneel>
      ) : null}

      {domeinen.length === 0 ? (
        <Paneel>
          <p className="text-sm text-muted-foreground">Er zijn nog geen taken. Voeg er hieronder een toe.</p>
        </Paneel>
      ) : null}

      {domeinen.map((domein) => (
        <Paneel key={domein.naam} titel={domein.naam} id={`domein-${domein.naam.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>
          {/* Op een breed scherm een tabel; op een gsm per taak een blokje, zonder zijwaarts schuiven. */}
          <div className="hidden breed:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Taak</TableHead>
                  {FASEN.map((fase) => (
                    <TableHead key={fase} title={FASEUITLEG[fase]}>
                      {fase}. {FASENAMEN[fase]}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {domein.taken.map((taak) => (
                  <TableRow key={taak.id}>
                    <TableCell className="font-semibold whitespace-normal">
                      <Link href={`${GEZIN}/afspraak/${taak.id}`} className="underline-offset-4 hover:underline">
                        {taak.naam}
                      </Link>
                    </TableCell>
                    {FASEN.map((fase) => (
                      <TableCell key={fase} className="align-top whitespace-normal">
                        <Vakje taak={taak} fase={fase} rijen={rijen} personen={personen} dag={dag} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="flex flex-col divide-y breed:hidden">
            {domein.taken.map((taak) => (
              <li key={taak.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <Link href={`${GEZIN}/afspraak/${taak.id}`} className="font-heading text-[0.95rem] font-semibold underline-offset-4 hover:underline">
                  {taak.naam}
                </Link>
                <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-xs">
                  {FASEN.map((fase) => (
                    <div key={fase} className="contents">
                      <dt className="text-muted-foreground">
                        {fase}. {FASENAMEN[fase]}
                      </dt>
                      <dd className="m-0">
                        <Vakje taak={taak} fase={fase} rijen={rijen} personen={personen} dag={dag} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </Paneel>
      ))}

      <dl className="grid gap-x-6 gap-y-2 px-1 text-xs sm:grid-cols-2">
        {FASEN.map((fase) => (
          <div key={fase}>
            <dt className="font-semibold">
              {fase}. {FASENAMEN[fase]}
            </dt>
            <dd className="m-0 text-muted-foreground">{FASEUITLEG[fase]}</dd>
          </div>
        ))}
      </dl>

      {gestopt.length > 0 ? (
        <>
          <Tussenkop>Niet meer actief</Tussenkop>
          <ul className="flex flex-col gap-1 px-1 text-sm">
            {gestopt.map((taak) => (
              <li key={taak.id}>
                <Link href={`${GEZIN}/afspraak/${taak.id}`} className="font-medium underline underline-offset-2">
                  {taak.naam}
                </Link>{" "}
                <span className="text-muted-foreground">· {taak.domein}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <Paneel titel="Een taak toevoegen" id="toevoegen">
        <form action={voegTaakToeActie} className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Veld naam="Naam" voor="naam">
              <Input id="naam" name="naam" required maxLength={80} placeholder="Zwemles opvolgen" />
            </Veld>
            <Veld naam="Domein" voor="domein" uitleg="Kies een bestaand domein, of typ een nieuw.">
              <Input id="domein" name="domein" required maxLength={60} list="domeinen" defaultValue={domeinen[0]?.naam ?? ""} />
              <datalist id="domeinen">
                {domeinen.map((domein) => (
                  <option key={domein.naam} value={domein.naam} />
                ))}
              </datalist>
            </Veld>
          </div>
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>
    </div>
  );
}
