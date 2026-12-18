import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import { korteDatum, vandaag } from "@/lib/bouw/kalender";
import { DOCUMENTNAMEN, DOCUMENTUITLEG, SOORTEN_DOCUMENT, type Dossierdocument } from "@/lib/bouw/nazorg";
import { lijstDocumenten } from "@/lib/bouw/nazorg-opslag";
import { lijstPartijen } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import type { Partij } from "@/lib/bouw/types";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { Documentveld } from "../geld/documentveld";
import { tekstlink, zacht } from "../geld/opmaak";
import { Partijkeuze } from "../keuzes/velden";
import { verwijderDocumentActie, voegDocumentToeActie, wijzigDocumentActie } from "./acties";
import { Dossiermenu } from "./dossiermenu";

export const dynamic = "force-dynamic";

/** Wat in elk woningdossier hoort; ontbreekt het, dan staat het bovenaan. */
const VERWACHT = ["as_built", "arei", "epb", "pid"] as const;

function Documentvelden({ document, partijen, voorvoegsel }: { document?: Dossierdocument; partijen: Partij[]; voorvoegsel: string }) {
  return (
    <>
      <Veldenrij kolommen={3}>
        <Veld naam="Wat" voor={`${voorvoegsel}-soort`}>
          <NativeSelect id={`${voorvoegsel}-soort`} name="soort" defaultValue={document?.soort ?? "handleiding"}>
            {SOORTEN_DOCUMENT.map((soort) => (
              <NativeSelectOption key={soort} value={soort}>
                {DOCUMENTNAMEN[soort]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Veld>
        <Veld naam="Titel" voor={`${voorvoegsel}-titel`}>
          <Input id={`${voorvoegsel}-titel`} name="titel" defaultValue={document?.titel ?? ""} required maxLength={200} placeholder="Handleiding warmtepomp" />
        </Veld>
        <Partijkeuze voorvoegsel={voorvoegsel} naam="partij_id" label="Van" partijen={partijen} gekozen={document?.partij_id} />
      </Veldenrij>
      <Veldenrij>
        <Veld naam="Datum" voor={`${voorvoegsel}-datum`}>
          <Input id={`${voorvoegsel}-datum`} name="datum" type="date" defaultValue={document?.datum ?? ""} />
        </Veld>
        <Veld naam="Opmerking" voor={`${voorvoegsel}-opmerking`}>
          <Input id={`${voorvoegsel}-opmerking`} name="opmerking" defaultValue={document?.opmerking ?? ""} />
        </Veld>
      </Veldenrij>
    </>
  );
}

export default async function Dossierpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string; document?: string }>;
}) {
  const { melding, soort, document: gevraagd } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const [documenten, partijen] = await Promise.all([lijstDocumenten(huis.id), lijstPartijen(huis.id)]);
  const nu = vandaag();
  const partijnaam = (partijId: number | null) => partijen.find((p) => p.id === partijId)?.naam ?? null;
  const ontbreekt = VERWACHT.filter((verwacht) => !documenten.some((d) => d.soort === verwacht));
  const teWijzigen = documenten.find((d) => d.id === leesId(gevraagd ?? ""));

  return (
    <Pagina>
      <Paginakop
        titel="Woningdossier"
        onder="Alles wat bij het huis hoort, voor nu en voor later: de plannen zoals er gebouwd is, de keuring van de elektriciteit, de EPB, het postinterventiedossier, handleidingen en garantiebewijzen."
      />

      <Dossiermenu huisId={huis.id} actief="/dossier" />
      <Urlmelding soort={soort} melding={melding} />

      {ontbreekt.length > 0 ? (
        <Melding soort="info">
          <p>
            <strong>Nog niet in het dossier</strong>
          </p>
          <ul className="my-1 flex list-disc flex-col gap-0.5 pl-5">
            {ontbreekt.map((soortDocument) => (
              <li key={soortDocument}>
                {DOCUMENTNAMEN[soortDocument]}
                {DOCUMENTUITLEG[soortDocument] ? <span className={zacht}>: {DOCUMENTUITLEG[soortDocument]}</span> : null}
              </li>
            ))}
          </ul>
          <Hulp>Die krijg je bij en na de oplevering, van de architect, de elektricien, de EPB-verslaggever en de veiligheidscoördinator.</Hulp>
        </Melding>
      ) : null}

      {teWijzigen ? (
        <Paneel titel={teWijzigen.titel} id="wijzigen">
          <form action={wijzigDocumentActie.bind(null, huis.id)} className="flex flex-col gap-3">
            <input type="hidden" name="document_id" value={teWijzigen.id} />
            <Documentvelden document={teWijzigen} partijen={partijen} voorvoegsel="wijzig" />
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
              <Bevestigknop
                vraag={`${teWijzigen.titel} uit het dossier halen, met de PDF?`}
                formAction={verwijderDocumentActie.bind(null, huis.id)}
              >
                Verwijderen
              </Bevestigknop>
              <Link className={buttonVariants({ variant: "outline" })} href={huispad(huis.id, "/dossier")}>
                Sluiten
              </Link>
            </Knoppenrij>
          </form>
        </Paneel>
      ) : null}

      {documenten.length === 0 ? (
        <Paneel>
          <Leeg>Het dossier is nog leeg.</Leeg>
        </Paneel>
      ) : (
        SOORTEN_DOCUMENT.filter((s) => documenten.some((d) => d.soort === s)).map((soortDocument) => (
          <Paneel key={soortDocument} titel={DOCUMENTNAMEN[soortDocument]}>
            <ul className="flex flex-col divide-y text-sm">
              {documenten
                .filter((d) => d.soort === soortDocument)
                .map((d) => (
                  <li key={d.id} className="py-2.5 wrap-anywhere first:pt-0 last:pb-0">
                    <a href={`/api/bouw/document/${d.bestand_id}?huis=${huis.id}`} target="_blank" rel="noopener noreferrer" className={tekstlink}>
                      {d.titel}
                    </a>
                    <span className={zacht}>
                      {[partijnaam(d.partij_id), d.datum ? korteDatum(d.datum, nu) : null, d.opmerking].filter(Boolean).map((x) => ` · ${x}`)}
                    </span>{" "}
                    <Link className={`${zacht} underline underline-offset-2`} href={huispad(huis.id, `/dossier?document=${d.id}#wijzigen`)}>
                      wijzigen
                    </Link>
                  </li>
                ))}
            </ul>
          </Paneel>
        ))
      )}

      <Paneel titel="Document toevoegen">
        <form action={voegDocumentToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Documentvelden partijen={partijen} voorvoegsel="nieuw" />
          <Documentveld huisId={huis.id} id="nieuw-pdf" label="PDF (tot 20 MB)" />
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>
      <Hulp>
        Een plan zoals er gebouwd is, zet je best ook bij{" "}
        <Link href={huispad(huis.id, "/plannen")} className={tekstlink}>
          Plannen
        </Link>{" "}
        als nieuwe versie: dan kan je het omzetten en vergelijken.
      </Hulp>
    </Pagina>
  );
}
