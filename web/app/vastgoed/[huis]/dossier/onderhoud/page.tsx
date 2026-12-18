import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Uitklap, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { sleutelVan, id as leesId } from "@/lib/bouw/invoer";
import { dagenTekst, korteDatum, vandaag } from "@/lib/bouw/kalender";
import { STANDAARDONDERHOUD, intervalTekst, onderhoudsstand, type Onderhoud } from "@/lib/bouw/nazorg";
import { lijstBeurten, lijstOnderhoud } from "@/lib/bouw/nazorg-opslag";
import { lijstPartijen } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import type { Partij } from "@/lib/bouw/types";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { Vlag, zacht } from "../../geld/opmaak";
import { Partijkeuze } from "../../keuzes/velden";
import {
  beurtActie,
  verwijderBeurtActie,
  verwijderOnderhoudActie,
  voegOnderhoudToeActie,
  voegStandaardonderhoudToeActie,
  wijzigOnderhoudActie,
} from "../acties";
import { Dossiermenu } from "../dossiermenu";

export const dynamic = "force-dynamic";

const VLAG = { te_laat: "fout", binnenkort: "let-op", later: "" } as const;

function Onderhoudvelden({ onderhoud, partijen, voorvoegsel }: { onderhoud?: Onderhoud; partijen: Partij[]; voorvoegsel: string }) {
  return (
    <Veldenrij kolommen={3}>
      <Veld naam="Wat" voor={`${voorvoegsel}-wat`}>
        <Input id={`${voorvoegsel}-wat`} name="wat" defaultValue={onderhoud?.wat ?? ""} required maxLength={200} placeholder="Filters van de ventilatie vervangen" />
      </Veld>
      <Veld naam="Om de hoeveel maanden" voor={`${voorvoegsel}-interval`}>
        <Input
          id={`${voorvoegsel}-interval`}
          name="interval_maanden"
          type="number"
          min={1}
          max={240}
          defaultValue={onderhoud?.interval_maanden ?? 12}
          required
        />
      </Veld>
      <Partijkeuze voorvoegsel={voorvoegsel} naam="partij_id" label="Door" partijen={partijen} gekozen={onderhoud?.partij_id} />
    </Veldenrij>
  );
}

export default async function Onderhoudspagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string; onderhoud?: string }>;
}) {
  const { melding, soort, onderhoud: gevraagd } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const [onderhoud, beurten, partijen] = await Promise.all([
    lijstOnderhoud(huis.id),
    lijstBeurten(huis.id),
    lijstPartijen(huis.id),
  ]);
  const nu = vandaag();
  const partijnaam = (partijId: number | null) => partijen.find((p) => p.id === partijId)?.naam ?? null;
  const metStand = onderhoud
    .map((item) => ({ item, ...onderhoudsstand(item, nu) }))
    .sort((a, b) => Number(!a.item.laatst_gedaan) - Number(!b.item.laatst_gedaan) || a.volgende.localeCompare(b.volgende));
  const ontbrekend = STANDAARDONDERHOUD.filter((s) => !onderhoud.some((o) => sleutelVan(o.wat) === sleutelVan(s.wat)));
  const teWijzigen = onderhoud.find((o) => o.id === leesId(gevraagd ?? ""));
  const beurtenVan = (onderhoudId: number) => beurten.filter((beurt) => beurt.onderhoud_id === onderhoudId);

  return (
    <Pagina breed>
      <Paginakop
        titel="Onderhoud"
        onder="Wat regelmatig moet gebeuren, en wanneer het weer aan de beurt is. Noteer een beurt met één tik; de bot van Bouw herinnert een week vooraf en op de dag zelf."
      />

      <Dossiermenu huisId={huis.id} actief="/dossier/onderhoud" />
      <Urlmelding soort={soort} melding={melding} />

      {teWijzigen ? (
        <Paneel titel={teWijzigen.wat} id="wijzigen">
          <form action={wijzigOnderhoudActie.bind(null, huis.id)} className="flex flex-col gap-3">
            <input type="hidden" name="onderhoud_id" value={teWijzigen.id} />
            <Onderhoudvelden onderhoud={teWijzigen} partijen={partijen} voorvoegsel="wijzig" />
            <Veld naam="Opmerking" voor="wijzig-opmerking">
              <Input id="wijzig-opmerking" name="opmerking" defaultValue={teWijzigen.opmerking ?? ""} />
            </Veld>
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
              <Bevestigknop
                vraag={`${teWijzigen.wat} verwijderen, met alle beurten?`}
                formAction={verwijderOnderhoudActie.bind(null, huis.id)}
              >
                Verwijderen
              </Bevestigknop>
              <Link className={buttonVariants({ variant: "outline" })} href={huispad(huis.id, "/dossier/onderhoud")}>
                Sluiten
              </Link>
            </Knoppenrij>
          </form>
          {beurtenVan(teWijzigen.id).length > 0 ? (
            <div className="mt-4 flex flex-col gap-2 border-t pt-4">
              <h3 className="font-heading text-base font-semibold">Beurten</h3>
              <ul className="flex flex-col divide-y text-sm">
                {beurtenVan(teWijzigen.id).map((beurt) => (
                  <li key={beurt.id}>
                    <form action={verwijderBeurtActie.bind(null, huis.id)} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5">
                      <input type="hidden" name="beurt_id" value={beurt.id} />
                      <span>
                        {korteDatum(beurt.datum, nu)}
                        <span className={zacht}>{[beurt.door, beurt.opmerking].filter(Boolean).map((x) => ` · ${x}`)}</span>
                      </span>
                      <Bevestigknop vraag={`De beurt van ${korteDatum(beurt.datum, nu)} schrappen?`} variant="outline" size="sm">
                        Schrappen
                      </Bevestigknop>
                    </form>
                  </li>
                ))}
              </ul>
              <Hulp>Een beurt die bij het verkeerde onderhoud staat, schrap je hier. Laatst gedaan wordt dan weer de vorige beurt.</Hulp>
            </div>
          ) : null}
        </Paneel>
      ) : null}

      {onderhoud.length === 0 ? (
        <Paneel>
          <div className="flex flex-col items-start gap-2">
            <Leeg>Nog niets gepland.</Leeg>
            <form action={voegStandaardonderhoudToeActie.bind(null, huis.id)}>
              <Button type="submit">Begin met het gewone onderhoud</Button>
            </form>
            <Hulp>
              Ventilatiefilters, warmtepomp, rookmelders, dakgoten, sifons, siliconevoegen en zo verder (
              {STANDAARDONDERHOUD.length} in totaal). Wat je niet hebt, verwijder je.
            </Hulp>
          </div>
        </Paneel>
      ) : (
        <Paneel>
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Wat</Kopcel>
                <Kopcel>Hoe vaak</Kopcel>
                <Kopcel>Laatst</Kopcel>
                <Kopcel>Volgende keer</Kopcel>
                <Kopcel />
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {metStand.map(({ item, volgende, dagen, stand }) => {
                const eigen = beurtenVan(item.id);
                return (
                  <Rij key={item.id}>
                    <Cel loopt>
                      {item.wat}
                      {partijnaam(item.partij_id) || item.opmerking ? (
                        <div className={zacht}>{[partijnaam(item.partij_id), item.opmerking].filter(Boolean).join(" · ")}</div>
                      ) : null}
                    </Cel>
                    <Cel>{intervalTekst(item.interval_maanden)}</Cel>
                    <Cel>
                      {item.laatst_gedaan ? korteDatum(item.laatst_gedaan, nu) : <span className={zacht}>nog nooit</span>}
                      {eigen.length > 1 ? <div className={zacht}>{eigen.length} keer</div> : null}
                    </Cel>
                    <Cel>
                      {item.laatst_gedaan ? (
                        <span>
                          {korteDatum(volgende, nu)} <Vlag soort={VLAG[stand]}>{dagenTekst(dagen)}</Vlag>
                        </span>
                      ) : (
                        <span className={zacht}>na de eerste beurt</span>
                      )}
                    </Cel>
                    <Cel>
                      <form action={beurtActie.bind(null, huis.id)} className="flex items-center justify-end gap-2">
                        <input type="hidden" name="onderhoud_id" value={item.id} />
                        <Button type="submit" size="sm">
                          Vandaag gedaan
                        </Button>
                        <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={huispad(huis.id, `/dossier/onderhoud?onderhoud=${item.id}#wijzigen`)}>
                          Wijzigen
                        </Link>
                      </form>
                    </Cel>
                  </Rij>
                );
              })}
            </Tabelromp>
          </Tabel>
        </Paneel>
      )}

      {onderhoud.length > 0 ? (
        <Paneel>
          <Uitklap titel="Een beurt van een andere dag noteren">
            <form action={beurtActie.bind(null, huis.id)} className="flex flex-col gap-3">
              <Veldenrij kolommen={3}>
                <Veld naam="Wat" voor="beurt-onderhoud">
                  <NativeSelect id="beurt-onderhoud" name="onderhoud_id" required>
                    {onderhoud.map((item) => (
                      <NativeSelectOption key={item.id} value={item.id}>
                        {item.wat}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Veld>
                <Veld naam="Op" voor="beurt-datum">
                  <Input id="beurt-datum" name="datum" type="date" max={nu} defaultValue={nu} required />
                </Veld>
                <Veld naam="Opmerking" voor="beurt-opmerking">
                  <Input id="beurt-opmerking" name="opmerking" placeholder="Filter G4 en F7" />
                </Veld>
              </Veldenrij>
              <Button type="submit" className="self-start">
                Noteren
              </Button>
            </form>
          </Uitklap>
        </Paneel>
      ) : null}

      <Paneel titel="Onderhoud toevoegen">
        <form action={voegOnderhoudToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Onderhoudvelden partijen={partijen} voorvoegsel="nieuw" />
          <Veldenrij kolommen={3}>
            <Veld naam="Laatst gedaan" voor="nieuw-laatst">
              <Input id="nieuw-laatst" name="laatst_gedaan" type="date" max={nu} />
            </Veld>
          </Veldenrij>
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>

      {onderhoud.length > 0 && ontbrekend.length > 0 ? (
        <form action={voegStandaardonderhoudToeActie.bind(null, huis.id)} className={zacht}>
          Nog niet in de lijst: {ontbrekend.map((s) => s.wat).join(", ")}.{" "}
          <Button type="submit" variant="link" className="inline h-auto p-0 text-xs whitespace-normal">
            Zet ze erbij
          </Button>
        </form>
      ) : null}
    </Pagina>
  );
}
