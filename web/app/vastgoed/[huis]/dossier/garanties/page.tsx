import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import { dagenTekst, korteDatum, vandaag } from "@/lib/bouw/kalender";
import { GARANTIEDUREN, garantiestand, type Dossierdocument, type Garantie } from "@/lib/bouw/nazorg";
import { lijstDocumenten, lijstGaranties } from "@/lib/bouw/nazorg-opslag";
import { lijstPartijen } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import type { Partij } from "@/lib/bouw/types";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { Vlag, zacht } from "../../geld/opmaak";
import { Partijkeuze } from "../../keuzes/velden";
import { verwijderGarantieActie, voegGarantieToeActie, wijzigGarantieActie } from "../acties";
import { Dossiermenu } from "../dossiermenu";

export const dynamic = "force-dynamic";

const VLAG = { loopt: "goed", vervalt: "let-op", vervallen: "" } as const;

function Garantievelden({
  garantie,
  partijen,
  documenten,
  voorvoegsel,
}: {
  garantie?: Garantie;
  partijen: Partij[];
  documenten: Dossierdocument[];
  voorvoegsel: string;
}) {
  return (
    <>
      <Veldenrij kolommen={3}>
        <Veld naam="Waarop" voor={`${voorvoegsel}-wat`}>
          <Input id={`${voorvoegsel}-wat`} name="wat" defaultValue={garantie?.wat ?? ""} required maxLength={200} placeholder="Warmtepomp" />
        </Veld>
        <Partijkeuze voorvoegsel={voorvoegsel} naam="partij_id" label="Van" partijen={partijen} gekozen={garantie?.partij_id} />
        <Veld naam="Vanaf" voor={`${voorvoegsel}-begin`}>
          <Input id={`${voorvoegsel}-begin`} name="begin" type="date" defaultValue={garantie?.begin ?? ""} required />
        </Veld>
      </Veldenrij>
      <Veldenrij kolommen={3}>
        <Veld naam="Hoe lang (maanden)" voor={`${voorvoegsel}-duur`}>
          <Input
            id={`${voorvoegsel}-duur`}
            name="duur_maanden"
            type="number"
            min={1}
            max={600}
            list="garantieduren"
            defaultValue={garantie?.duur_maanden ?? 24}
            required
          />
        </Veld>
        <Veld naam="Garantiebewijs" voor={`${voorvoegsel}-document`}>
          <NativeSelect id={`${voorvoegsel}-document`} name="document_id" defaultValue={garantie?.document_id ?? ""}>
            <NativeSelectOption value="">—</NativeSelectOption>
            {documenten.map((d) => (
              <NativeSelectOption key={d.id} value={d.id}>
                {d.titel}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Veld>
        <Veld naam="Opmerking" voor={`${voorvoegsel}-opmerking`}>
          <Input id={`${voorvoegsel}-opmerking`} name="opmerking" defaultValue={garantie?.opmerking ?? ""} />
        </Veld>
      </Veldenrij>
    </>
  );
}

export default async function Garantiepagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string; garantie?: string }>;
}) {
  const { melding, soort, garantie: gevraagd } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const [garanties, partijen, documenten] = await Promise.all([
    lijstGaranties(huis.id),
    lijstPartijen(huis.id),
    lijstDocumenten(huis.id),
  ]);
  const nu = vandaag();
  const partijnaam = (partijId: number | null) => partijen.find((p) => p.id === partijId)?.naam ?? null;
  const metStand = garanties
    .map((garantie) => ({ garantie, ...garantiestand(garantie, nu) }))
    .sort((a, b) => a.einde.localeCompare(b.einde));
  const teWijzigen = garanties.find((g) => g.id === leesId(gevraagd ?? ""));

  return (
    <Pagina>
      <Paginakop
        titel="Garanties"
        onder="Tot wanneer wie garantie geeft. De bot van Bouw verwittigt twee maanden, een maand en een week voor een garantie afloopt: dan kan je nog melden wat niet in orde is."
      />

      <Dossiermenu huisId={huis.id} actief="/dossier/garanties" />
      <Urlmelding soort={soort} melding={melding} />

      <datalist id="garantieduren">
        {GARANTIEDUREN.map((duur) => (
          <option key={duur.maanden} value={duur.maanden}>
            {duur.naam}
          </option>
        ))}
      </datalist>

      {teWijzigen ? (
        <Paneel titel={teWijzigen.wat} id="wijzigen">
          <form action={wijzigGarantieActie.bind(null, huis.id)} className="flex flex-col gap-3">
            <input type="hidden" name="garantie_id" value={teWijzigen.id} />
            <Garantievelden garantie={teWijzigen} partijen={partijen} documenten={documenten} voorvoegsel="wijzig" />
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
              <Bevestigknop
                vraag={`De garantie op ${teWijzigen.wat} verwijderen?`}
                formAction={verwijderGarantieActie.bind(null, huis.id)}
              >
                Verwijderen
              </Bevestigknop>
              <Link className={buttonVariants({ variant: "outline" })} href={huispad(huis.id, "/dossier/garanties")}>
                Sluiten
              </Link>
            </Knoppenrij>
          </form>
        </Paneel>
      ) : null}

      <Paneel>
        {metStand.length === 0 ? (
          <Leeg>Nog geen garanties.</Leeg>
        ) : (
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Waarop</Kopcel>
                <Kopcel>Van</Kopcel>
                <Kopcel>Tot</Kopcel>
                <Kopcel />
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {metStand.map(({ garantie, einde, dagen, stand }) => {
                const bewijs = documenten.find((d) => d.id === garantie.document_id);
                return (
                  <Rij key={garantie.id}>
                    <Cel loopt>
                      {garantie.wat}
                      {garantie.opmerking ? <div className={zacht}>{garantie.opmerking}</div> : null}
                    </Cel>
                    <Cel>{partijnaam(garantie.partij_id) ?? "—"}</Cel>
                    <Cel>
                      <span>
                        {korteDatum(einde, nu)} <Vlag soort={VLAG[stand]}>{stand === "vervallen" ? "afgelopen" : dagenTekst(dagen)}</Vlag>
                      </span>
                    </Cel>
                    <Cel>
                      <div className="flex items-center justify-end gap-2">
                        {bewijs ? (
                          <a
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                            href={`/api/bouw/document/${bewijs.bestand_id}?huis=${huis.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Bewijs
                          </a>
                        ) : null}
                        <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={huispad(huis.id, `/dossier/garanties?garantie=${garantie.id}#wijzigen`)}>
                          Wijzigen
                        </Link>
                      </div>
                    </Cel>
                  </Rij>
                );
              })}
            </Tabelromp>
          </Tabel>
        )}
      </Paneel>

      <Paneel titel="Garantie toevoegen">
        <form action={voegGarantieToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Garantievelden partijen={partijen} documenten={documenten} voorvoegsel="nieuw" />
          <Hulp>
            Een product heeft wettelijk 2 jaar garantie (24 maanden); voor de ruwbouw geldt de tienjarige
            aansprakelijkheid van aannemer en architect (120 maanden), vanaf de aanvaarding.
          </Hulp>
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>
    </Pagina>
  );
}
