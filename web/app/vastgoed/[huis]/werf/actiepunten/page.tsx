import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Pagina, Paginakop, Paneel, Uitklap, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import { dagenTekst, dagenTussen, korteDatum, vandaag } from "@/lib/bouw/kalender";
import { dringendheid } from "@/lib/bouw/keuzes";
import { lijstPartijen } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import type { Actiepunt } from "@/lib/bouw/werf";
import { lijstActiepunten } from "@/lib/bouw/werf-opslag";
import type { Partij } from "@/lib/bouw/types";
import { datumTijd } from "@/lib/format";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { Partijkeuze } from "../../keuzes/velden";
import { verwijderActiepuntActie, voegActiepuntToeActie, wijzigActiepuntActie, zetActiepuntActie } from "../acties";
import { Werfmenu } from "../werfmenu";

export const dynamic = "force-dynamic";

const VLAG = { te_laat: "fout", week: "let-op", maand: "", later: "" } as const;

function Puntvelden({ punt, partijen, voorvoegsel }: { punt?: Actiepunt; partijen: Partij[]; voorvoegsel: string }) {
  return (
    <>
      <Veldenrij kolommen={3}>
        <Veld naam="Wat" voor={`${voorvoegsel}-titel`}>
          <Input id={`${voorvoegsel}-titel`} name="titel" defaultValue={punt?.titel ?? ""} required placeholder="Stelling afbreken" />
        </Veld>
        <Partijkeuze voorvoegsel={voorvoegsel} naam="partij_id" label="Wie" partijen={partijen} gekozen={punt?.partij_id} />
        <Veld naam="Tegen" voor={`${voorvoegsel}-deadline`}>
          <Input id={`${voorvoegsel}-deadline`} name="deadline" type="date" defaultValue={punt?.deadline ?? ""} />
        </Veld>
      </Veldenrij>
      <Veld naam="Meer uitleg" voor={`${voorvoegsel}-omschrijving`}>
        <Input id={`${voorvoegsel}-omschrijving`} name="omschrijving" defaultValue={punt?.omschrijving ?? ""} />
      </Veld>
    </>
  );
}

export default async function Actiepuntenpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string; punt?: string }>;
}) {
  const { melding, soort, punt: gevraagd } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const [punten, partijen] = await Promise.all([lijstActiepunten(huis.id), lijstPartijen(huis.id)]);
  const nu = vandaag();
  const partijnaam = (partijId: number | null) => partijen.find((p) => p.id === partijId)?.naam ?? null;
  const open = punten
    .filter((punt) => punt.status === "open")
    .sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") || a.id - b.id);
  const klaar = punten.filter((punt) => punt.status === "klaar").sort((a, b) => (b.klaar_op ?? "").localeCompare(a.klaar_op ?? ""));
  const teWijzigen = punten.find((punt) => punt.id === leesId(gevraagd ?? ""));

  return (
    <Pagina breed>
      <Paginakop
        titel="Actiepunten"
        onder="Wat er moet gebeuren, door wie en tegen wanneer: uit de werfvergadering, of wat je zelf opmerkt. De bot van Bouw herinnert de dag ervoor."
      />

      <Werfmenu huisId={huis.id} actief="/werf/actiepunten" />
      <Urlmelding soort={soort} melding={melding} />

      {teWijzigen ? (
        <Paneel titel={teWijzigen.titel} id="wijzigen">
          <form action={wijzigActiepuntActie.bind(null, huis.id)} className="flex flex-col gap-3">
            <input type="hidden" name="punt_id" value={teWijzigen.id} />
            <Puntvelden punt={teWijzigen} partijen={partijen} voorvoegsel="wijzig" />
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
              <Bevestigknop vraag={`"${teWijzigen.titel}" verwijderen?`} formAction={verwijderActiepuntActie.bind(null, huis.id)}>
                Verwijderen
              </Bevestigknop>
              <Link className={buttonVariants({ variant: "outline" })} href={huispad(huis.id, "/werf/actiepunten")}>
                Sluiten
              </Link>
            </Knoppenrij>
          </form>
        </Paneel>
      ) : null}

      <Paneel titel="Open" id="open">
        {open.length === 0 ? (
          <Hulp>Niets open.</Hulp>
        ) : (
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Wat</Kopcel>
                <Kopcel>Wie</Kopcel>
                <Kopcel>Tegen</Kopcel>
                <Kopcel smal />
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {open.map((punt) => {
                const dagen = punt.deadline ? dagenTussen(nu, punt.deadline) : null;
                const vlag = dagen === null ? "" : VLAG[dringendheid(dagen)];
                return (
                  <Rij key={punt.id}>
                    <Cel loopt className="min-w-40">
                      {punt.titel}
                      {punt.omschrijving ? <div className="text-xs text-muted-foreground">{punt.omschrijving}</div> : null}
                    </Cel>
                    <Cel>{partijnaam(punt.partij_id) ?? "—"}</Cel>
                    <Cel>
                      {punt.deadline && dagen !== null ? (
                        <span className="inline-flex items-center gap-1.5">
                          {korteDatum(punt.deadline, nu)}{" "}
                          {vlag === "fout" ? (
                            <Badge variant="destructive">{dagenTekst(dagen)}</Badge>
                          ) : vlag === "let-op" ? (
                            <Badge variant="outline" className="border-let-op/40 bg-let-op-zacht text-let-op">
                              {dagenTekst(dagen)}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">{dagenTekst(dagen)}</span>
                          )}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">geen datum</span>
                      )}
                    </Cel>
                    <Cel smal>
                      <form action={zetActiepuntActie.bind(null, huis.id)} className="flex items-center gap-2">
                        <input type="hidden" name="punt_id" value={punt.id} />
                        <input type="hidden" name="klaar" value="ja" />
                        <Button type="submit" size="sm">
                          Klaar
                        </Button>
                        <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={huispad(huis.id, `/werf/actiepunten?punt=${punt.id}#wijzigen`)}>
                          Wijzigen
                        </Link>
                      </form>
                    </Cel>
                  </Rij>
                );
              })}
            </Tabelromp>
          </Tabel>
        )}
      </Paneel>

      <Paneel titel="Actiepunt toevoegen" id="toevoegen">
        <form action={voegActiepuntToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Puntvelden partijen={partijen} voorvoegsel="nieuw" />
          <Knoppenrij>
            <Button type="submit">Toevoegen</Button>
          </Knoppenrij>
        </form>
      </Paneel>

      {klaar.length > 0 ? (
        <Uitklap
          titel={
            <>
              <strong>Klaar</strong> <span className="text-xs font-normal">({klaar.length})</span>
            </>
          }
        >
          <ul className="flex flex-col gap-1.5 px-1 text-sm">
            {klaar.map((punt) => (
              <li key={punt.id}>
                <form action={zetActiepuntActie.bind(null, huis.id)} className="inline">
                  <input type="hidden" name="punt_id" value={punt.id} />
                  <input type="hidden" name="klaar" value="nee" />
                  {punt.titel}
                  {partijnaam(punt.partij_id) ? <span className="text-xs text-muted-foreground"> · {partijnaam(punt.partij_id)}</span> : null}
                  {punt.klaar_op ? <span className="text-xs text-muted-foreground"> · klaar {datumTijd(punt.klaar_op)}</span> : null}{" "}
                  <Button type="submit" variant="link" size="sm" className="h-auto p-0 align-baseline">
                    terug open
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </Uitklap>
      ) : null}
    </Pagina>
  );
}
