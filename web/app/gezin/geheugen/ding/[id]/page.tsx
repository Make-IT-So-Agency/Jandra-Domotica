import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { GeenToegang } from "@/components/geen-toegang";
import { Lock, X } from "lucide-react";
import { Kaartlijst, Kaartrij } from "@/components/jandra/kaartrij";
import { Melding } from "@/components/jandra/melding";
import { Fiche, Paginakop, Paneel, Teruglink, Veld } from "@/components/jandra/paneel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import { GEHEUGEN, magSamenvoegen, ondertitel, verbandGeldt } from "@/lib/gezin/geheugen";
import { lijstDingen, lijstKaarten, opgeganeDingen, priveKaarten, verbandenVan, zoekDing } from "@/lib/gezin/geheugen-opslag";
import { lijstPersonen } from "@/lib/gezin/opslag";
import { gezinslid } from "@/lib/toegang";

import {
  bewaarDingActie,
  maakLosActie,
  voegBijnaamToeActie,
  voegSamenActie,
  voegVerbandToeActie,
  wisBijnaamActie,
  wisDingActie,
  wisVerbandActie,
} from "../../acties";

import { Dossierblok } from "../../../dossier";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ding" };

export default async function Dingpagina({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const hub = await leesHub();
  const [{ id }, { melding, soort }] = await Promise.all([params, searchParams]);
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const ding = await zoekDing(lid.persoon.id, id);
  if (!ding) notFound();

  const dag = vandaag();
  const [personen, kaarten, alleDingen, verbanden, opgegaan, doel] = await Promise.all([
    lijstPersonen(),
    lijstKaarten(lid.persoon.id, { ding: ding.id, ookVoorbij: true }),
    lijstDingen(lid.persoon.id),
    verbandenVan(lid.persoon.id, ding.id),
    opgeganeDingen(lid.persoon.id, ding.id),
    ding.samengevoegd_met ? zoekDing(lid.persoon.id, ding.samengevoegd_met) : null,
  ]);
  const prive = await priveKaarten(kaarten);
  const anderen = alleDingen.filter((ander) => ander.id !== ding.id);
  const doelen = anderen.filter((ander) => magSamenvoegen(ding, ander) === null);

  const hulp = "text-sm text-muted-foreground";
  const link = "font-semibold underline underline-offset-2";
  const kruis = (wat: string) => (
    <Button type="submit" variant="ghost" size="icon-xs" className="rounded-full" aria-label={wat} title={wat}>
      <X aria-hidden="true" />
    </Button>
  );

  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop
        terug={<Teruglink href={`${GEHEUGEN}?toon=dingen`}>Dingen</Teruglink>}
        titel={ding.naam}
        onder={
          <>
            {ding.prive ? (
              <Badge variant="outline" className="border-let-op/40 bg-let-op-zacht text-let-op">
                <Lock aria-hidden="true" />
                enkel voor jou
              </Badge>
            ) : null}
            <span>ding{ding.soort ? `: ${ding.soort}` : ""}</span>
          </>
        }
      />

      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}

      {doel ? (
        <form action={maakLosActie}>
          <input type="hidden" name="id" value={ding.id} />
          <Melding
            soort="let-op"
            actie={
              <Button type="submit" variant="outline" size="sm">
                Weer losmaken
              </Button>
            }
          >
            Dit ding is opgegaan in{" "}
            <Link href={`${GEHEUGEN}/ding/${doel.id}`} className={link}>
              {doel.naam}
            </Link>
            : zijn kaarten tellen daar mee.
          </Melding>
        </form>
      ) : null}

      {doel ? null : <Dossierblok kijker={lid.persoon.id} soort="ding" id={ding.id} />}

      <Paneel titel="Kaarten" id="kaarten">
        {kaarten.length === 0 ? (
          <p className={hulp}>Geen enkele kaart gaat hierover.</p>
        ) : (
          <Kaartlijst plat>
            {kaarten.map((kaart) => (
              <Kaartrij plat key={kaart.id} titel={kaart.titel} href={`${GEHEUGEN}/kaart/${kaart.id}`} onder={`${ondertitel(kaart, personen, dag, hub.De)}${prive.has(kaart.id) ? " · enkel voor jou" : ""}`} />
            ))}
          </Kaartlijst>
        )}
      </Paneel>

      <Paneel titel="Naam en bijnamen" id="naam-kop">
        <div className="flex flex-col gap-4">
          <form action={bewaarDingActie} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <input type="hidden" name="id" value={ding.id} />
            <Veld naam="Naam" voor="naam">
              <Input id="naam" name="naam" required maxLength={80} defaultValue={ding.naam} />
            </Veld>
            <Veld naam="Soort" voor="soort">
              <Input id="soort" name="soort" maxLength={40} defaultValue={ding.soort ?? ""} placeholder="kind, school, auto, dokter…" />
            </Veld>
            <Button type="submit">Bewaren</Button>
          </form>
          {ding.bijnamen.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {ding.bijnamen.map((bijnaam) => (
                <Fiche
                  key={bijnaam}
                  weg={
                    <form action={wisBijnaamActie} className="flex">
                      <input type="hidden" name="id" value={ding.id} />
                      <input type="hidden" name="naam" value={bijnaam} />
                      {kruis(`Bijnaam ${bijnaam} wissen`)}
                    </form>
                  }
                >
                  {bijnaam}
                </Fiche>
              ))}
            </ul>
          ) : null}
          <form action={voegBijnaamToeActie} className="flex flex-wrap gap-2">
            <input type="hidden" name="id" value={ding.id} />
            <Input name="naam" maxLength={80} placeholder="Een andere naam voor hetzelfde" aria-label="Bijnaam" required className="min-w-40 flex-1" />
            <Button type="submit" variant="outline">
              Bijnaam toevoegen
            </Button>
          </form>
        </div>
      </Paneel>

      <Paneel titel="Verbanden" id="verbanden">
        <div className="flex flex-col gap-4">
          {verbanden.length === 0 ? <p className={hulp}>Nog geen verband met een ander ding.</p> : null}
          {verbanden.length > 0 ? (
            <ul className="flex flex-col divide-y">
              {verbanden.map(({ verband, ander, richting }) => (
                <li key={verband.id} className={cn("flex items-center justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0", !verbandGeldt(verband, dag) && "text-muted-foreground line-through")}>
                  <span>
                    {richting === "naar" ? (
                      <>
                        {ding.naam} is {verband.soort}{" "}
                        <Link href={`${GEHEUGEN}/ding/${ander.id}`} className={link}>
                          {ander.naam}
                        </Link>
                      </>
                    ) : (
                      <>
                        <Link href={`${GEHEUGEN}/ding/${ander.id}`} className={link}>
                          {ander.naam}
                        </Link>{" "}
                        is {verband.soort} {ding.naam}
                      </>
                    )}
                    {verband.geldig_van ? ` · vanaf ${dagTekst(verband.geldig_van)}` : ""}
                    {verband.geldig_tot ? ` · tot en met ${dagTekst(verband.geldig_tot)}` : ""}
                  </span>
                  <form action={wisVerbandActie} className="flex">
                    <input type="hidden" name="id" value={ding.id} />
                    <input type="hidden" name="verband" value={verband.id} />
                    {kruis("Verband wissen")}
                  </form>
                </li>
              ))}
            </ul>
          ) : null}
          {anderen.length > 0 ? (
            <form action={voegVerbandToeActie} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={ding.id} />
              <div className="grid grid-cols-2 gap-3 breed:grid-cols-4">
                <Veld naam={`${ding.naam} is`} voor="verband">
                  <Input id="verband" name="verband" required maxLength={60} placeholder="juf van" />
                </Veld>
                <Veld naam="Van wie of wat" voor="naar">
                  <NativeSelect id="naar" name="naar" required defaultValue="">
                    <NativeSelectOption value="" disabled>
                      kies een ding
                    </NativeSelectOption>
                    {anderen.map((ander) => (
                      <NativeSelectOption key={ander.id} value={ander.id}>
                        {ander.naam}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Veld>
                <Veld naam="Vanaf" voor="geldig_van">
                  <Input id="geldig_van" name="geldig_van" type="date" />
                </Veld>
                <Veld naam="Tot en met" voor="geldig_tot">
                  <Input id="geldig_tot" name="geldig_tot" type="date" />
                </Veld>
              </div>
              <Button type="submit" variant="outline" className="self-start">
                Verband toevoegen
              </Button>
            </form>
          ) : null}
        </div>
      </Paneel>

      <Paneel titel="Samenvoegen" id="samenvoegen">
        <div className="flex flex-col gap-3">
          {opgegaan.length > 0 ? (
            <ul className="flex flex-col divide-y">
              {opgegaan.map((deel) => (
                <li key={deel.id} className="flex items-center justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0">
                  <span>{deel.naam} is hierin opgegaan</span>
                  <form action={maakLosActie}>
                    <input type="hidden" name="id" value={deel.id} />
                    <Button type="submit" variant="outline" size="sm">
                      Losmaken
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          ) : null}
          {ding.samengevoegd_met ? (
            <p className={hulp}>Dit ding is zelf al samengevoegd.</p>
          ) : doelen.length === 0 ? (
            <p className={hulp}>Er is geen ander ding waarin dit kan opgaan.</p>
          ) : (
            <form action={voegSamenActie} className="flex flex-col gap-2">
              <input type="hidden" name="id" value={ding.id} />
              <div className="flex flex-wrap gap-2">
                <NativeSelect name="doel" required defaultValue="" aria-label="Het ding waarin dit opgaat" className="min-w-48 flex-1">
                  <NativeSelectOption value="" disabled>
                    {ding.naam} is hetzelfde als…
                  </NativeSelectOption>
                  {doelen.map((ander) => (
                    <NativeSelectOption key={ander.id} value={ander.id}>
                      {ander.naam}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <Button type="submit" variant="outline">
                  Samenvoegen
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">De kaarten tellen dan bij het andere ding. Je kan het altijd terugdraaien.</p>
            </form>
          )}
        </div>
      </Paneel>

      <Paneel titel="Wissen" id="wissen" uitleg="Een ding wissen kan enkel als er geen kaart meer over gaat. De kaarten zelf wis je op hun eigen pagina.">
        <form action={wisDingActie}>
          <input type="hidden" name="id" value={ding.id} />
          <Button type="submit" variant="destructive">
            Ding wissen
          </Button>
        </form>
      </Paneel>
    </div>
  );
}
