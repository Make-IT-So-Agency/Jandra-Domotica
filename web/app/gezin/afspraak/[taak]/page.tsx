import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding } from "@/components/jandra/melding";
import { Paginakop, Paneel, Teruglink, Veld } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  FASEN,
  FASENAMEN,
  FASEUITLEG,
  GEZIN,
  HOE_VAAK,
  HOE_VAAK_NAMEN,
  NVT,
  SAMEN,
  dagTekst,
  dragerOp,
  dragernaam,
  gepland,
  geschiedenis,
  keuzewaarde,
  perDomein,
  vandaag,
} from "@/lib/gezin/afspraak";
import { lijstDragers, lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { gezinslid } from "@/lib/toegang";

import { bewaarDragersActie, bewaarTaakActie } from "../acties";

import { Dossierblok } from "../../dossier";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Taak" };

export default async function Taakpagina({
  params,
  searchParams,
}: {
  params: Promise<{ taak: string }>;
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const hub = await leesHub();
  const [{ taak: taakId }, { melding, soort }] = await Promise.all([params, searchParams]);
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const [personen, taken] = await Promise.all([lijstPersonen(), lijstTaken()]);
  const taak = taken.find((kandidaat) => kandidaat.id === taakId);
  if (!taak) notFound();

  const rijen = await lijstDragers(taak.id);
  const dag = vandaag();
  const volwassenen = personen.filter((persoon) => persoon.soort === "volwassene");
  const domeinen = perDomein(taken).map((domein) => domein.naam);
  const regels = geschiedenis(rijen, taak.id, personen);

  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop terug={<Teruglink href={`${GEZIN}/afspraak`}>Afspraak</Teruglink>} titel={taak.naam} onder={`${taak.domein}${taak.actief ? "" : " · niet meer actief"}`} />

      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}

      <Paneel titel="Wie draagt wat" id="dragers">
        <form action={bewaarDragersActie} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={taak.id} />
          <div className="grid gap-3 sm:grid-cols-2">
            {FASEN.map((fase) => {
              const nu = dragerOp(rijen, taak.id, fase, dag);
              const straks = gepland(rijen, taak.id, fase, dag);
              // Ligt er al een wijziging vast, dan is dat de laatste stand: daar bouw je op verder.
              const stand = keuzewaarde(straks ?? nu);
              return (
                <Veld
                  key={fase}
                  naam={`${fase}. ${FASENAMEN[fase]}`}
                  voor={`fase-${fase}`}
                  uitleg={straks ? `nu ${dragernaam(nu, personen)}, vanaf ${dagTekst(straks.geldig_van)} ${dragernaam(straks, personen)}` : FASEUITLEG[fase]}
                >
                  <input type="hidden" name={`was-${fase}`} value={stand} />
                  <NativeSelect id={`fase-${fase}`} name={`fase-${fase}`} defaultValue={stand}>
                    {stand === "" ? <NativeSelectOption value="">— nog niet gekozen —</NativeSelectOption> : null}
                    {volwassenen.map((persoon) => (
                      <NativeSelectOption key={persoon.id} value={persoon.id}>
                        {persoon.naam}
                      </NativeSelectOption>
                    ))}
                    <NativeSelectOption value={SAMEN}>Samen</NativeSelectOption>
                    <NativeSelectOption value={NVT}>N.v.t.</NativeSelectOption>
                  </NativeSelect>
                </Veld>
              );
            })}
          </div>
          <div className="flex flex-wrap items-end gap-3 border-t pt-4">
            <div className="w-44">
              <Veld naam="Vanaf" voor="vanaf">
                <Input id="vanaf" name="vanaf" type="date" defaultValue={dag} required />
              </Veld>
            </div>
            <Button type="submit">Bewaren</Button>
            <p className="min-w-48 flex-1 pb-2 text-xs text-muted-foreground">De oude drager blijft bewaard tot de dag ervoor.</p>
          </div>
        </form>
      </Paneel>

      <Paneel titel="De taak" id="taak">
        <form action={bewaarTaakActie} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={taak.id} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Veld naam="Naam" voor="naam">
              <Input id="naam" name="naam" required maxLength={80} defaultValue={taak.naam} />
            </Veld>
            <Veld naam="Domein" voor="domein">
              <Input id="domein" name="domein" required maxLength={60} list="domeinen" defaultValue={taak.domein} />
              <datalist id="domeinen">
                {domeinen.map((domein) => (
                  <option key={domein} value={domein} />
                ))}
              </datalist>
            </Veld>
            <Veld naam="Stand" voor="actief">
              <NativeSelect id="actief" name="actief" defaultValue={taak.actief ? "ja" : "nee"}>
                <NativeSelectOption value="ja">Actief</NativeSelectOption>
                <NativeSelectOption value="nee">Niet meer actief</NativeSelectOption>
              </NativeSelect>
            </Veld>
          </div>
          <Veld naam="Hoe vaak komt dit werk terug" voor="hoe_vaak" uitleg="Voor de last per soort taak op de pagina Afspraak: wat elke dag terugkomt, weegt anders dan wat één keer per jaar speelt.">
            <NativeSelect id="hoe_vaak" name="hoe_vaak" defaultValue={taak.hoe_vaak ?? ""}>
              <NativeSelectOption value="">niet ingedeeld</NativeSelectOption>
              {HOE_VAAK.map((soort) => (
                <NativeSelectOption key={soort} value={soort}>
                  {HOE_VAAK_NAMEN[soort]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Veld>
          <Veld naam="Af is" voor="af_is" uitleg="In jullie eigen woorden. Zo weet wie uitvoert wat de ander verwacht.">
            <Textarea id="af_is" name="af_is" maxLength={500} defaultValue={taak.af_is ?? ""} placeholder="Wat is een goed resultaat voor deze taak?" />
          </Veld>
          <Button type="submit" className="self-start">
            Bewaren
          </Button>
        </form>
      </Paneel>

      <Dossierblok kijker={lid.persoon.id} soort="taak" id={taak.id} />

      <Paneel titel="Geschiedenis" id="geschiedenis">
        {regels.length === 0 ? (
          <p className="text-sm text-muted-foreground">Er is nog niets gewijzigd aan deze taak.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vanaf</TableHead>
                <TableHead>Fase</TableHead>
                <TableHead>Van</TableHead>
                <TableHead>Naar</TableHead>
                <TableHead>Door</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {regels.map((regel) => (
                <TableRow key={`${regel.fase}-${regel.vanaf}`}>
                  <TableCell>{dagTekst(regel.vanaf)}</TableCell>
                  <TableCell>{FASENAMEN[regel.fase]}</TableCell>
                  <TableCell>{regel.van}</TableCell>
                  <TableCell>{regel.naar}</TableCell>
                  <TableCell>{regel.door ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paneel>
    </div>
  );
}
