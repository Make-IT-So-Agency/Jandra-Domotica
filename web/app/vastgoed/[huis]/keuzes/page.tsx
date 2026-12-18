import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Leeg, Pagina, Paginakop, Paneel, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { dagenTekst, dagenTussen, korteDatum, vandaag } from "@/lib/bouw/kalender";
import {
  CATEGORIEEN_KEUZE,
  CATEGORIENAMEN_KEUZE,
  EENHEDEN,
  EENHEIDNAMEN,
  STANDAARDKEUZES,
  deadlineVan,
  dringendheid,
  euroRond,
  hoeveelheidVan,
  meerprijzen,
  type Keuze,
  type Optie,
  type Voorkeur,
} from "@/lib/bouw/keuzes";
import { sleutelVan } from "@/lib/bouw/invoer";
import { lijstRuimtes } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import { lijstKeuzes, lijstOpties, lijstPlanning, lijstVoorkeuren } from "@/lib/bouw/regie-opslag";
import type { Planningsitem } from "@/lib/bouw/planning";
import type { Ruimte } from "@/lib/bouw/types";
import { datumTijd } from "@/lib/format";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { Vlag, tekstlink, zacht } from "../geld/opmaak";
import { voegKeuzeToeActie, voegStandaardkeuzesToeActie } from "./acties";
import { Planningskeuze } from "./velden";

export const dynamic = "force-dynamic";

const VLAG = { te_laat: "fout", week: "let-op", maand: "", later: "" } as const;

/** "€ 3.080 – € 3.600", of één bedrag, of niets. */
function prijsbereik(kosten: (number | null)[]): string {
  const bekend = kosten.filter((kost): kost is number => kost !== null);
  if (bekend.length === 0) return "";
  const laagste = Math.min(...bekend);
  const hoogste = Math.max(...bekend);
  return laagste === hoogste ? euroRond(laagste) : `${euroRond(laagste)} – ${euroRond(hoogste)}`;
}

export default async function Keuzespagina({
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
  let keuzes: Keuze[];
  let opties: Optie[];
  let voorkeuren: Voorkeur[];
  let planning: Planningsitem[];
  let ruimtes: Ruimte[];
  try {
    [keuzes, opties, voorkeuren, planning, ruimtes] = await Promise.all([
      lijstKeuzes(huis.id),
      lijstOpties(huis.id),
      lijstVoorkeuren(huis.id),
      lijstPlanning(huis.id),
      lijstRuimtes(huis.id),
    ]);
  } catch (fout) {
    return (
      <Pagina>
        <Paginakop titel="Keuzes" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  const nu = vandaag();
  const oppervlakte = new Map(ruimtes.map((ruimte) => [ruimte.id, ruimte.oppervlakte_m2]));
  const perKeuze = (keuze: Keuze) => {
    const eigen = opties.filter((optie) => optie.keuze_id === keuze.id);
    const hoeveelheid = hoeveelheidVan(
      keuze,
      keuze.ruimte_ids.flatMap((ruimteId) => (oppervlakte.has(ruimteId) ? [oppervlakte.get(ruimteId)!] : [])),
    );
    return { eigen, prijzen: meerprijzen(eigen, hoeveelheid.waarde) };
  };

  const open = keuzes
    .filter((keuze) => keuze.gekozen_optie_id === null)
    .map((keuze) => ({ keuze, deadline: deadlineVan(keuze, planning) }))
    .sort(
      (a, b) =>
        (a.deadline?.datum ?? "9999").localeCompare(b.deadline?.datum ?? "9999") ||
        a.keuze.titel.localeCompare(b.keuze.titel, "nl-BE"),
    );
  const beslist = keuzes
    .filter((keuze) => keuze.gekozen_optie_id !== null)
    .sort((a, b) => (b.beslist_op ?? "").localeCompare(a.beslist_op ?? ""));
  const ontbrekend = STANDAARDKEUZES.filter(
    (standaard) => !keuzes.some((keuze) => sleutelVan(keuze.titel) === sleutelVan(standaard.titel)),
  );

  return (
    <Pagina breed>
      <Paginakop
        titel="Keuzes"
        onder={
          <span>
            Wat we nog moeten kiezen, met de opties, onze voorkeur en de meerprijs. Een definitieve keuze komt in het{" "}
            <Link href={huispad(huis.id, "/beslissingen")} className={tekstlink}>
              beslissingslog
            </Link>
            .
          </span>
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      {keuzes.length === 0 ? (
        <Paneel>
          <div className="flex flex-col items-start gap-2">
            <Leeg>Nog geen keuzes.</Leeg>
            <form action={voegStandaardkeuzesToeActie.bind(null, huis.id)}>
              <Button type="submit">Begin met de gewone keuzes</Button>
            </form>
            <Hulp>
              Gevelsteen, dakbedekking, ramen, vloeren, keuken, warmtepomp en zo verder ({STANDAARDKEUZES.length} in
              totaal). Wat je niet nodig hebt, verwijder je gewoon.
            </Hulp>
          </div>
        </Paneel>
      ) : null}

      {open.length > 0 ? (
        <Paneel titel="Te beslissen">
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Keuze</Kopcel>
                <Kopcel>Beslissen tegen</Kopcel>
                <Kopcel>Opties</Kopcel>
                <Kopcel>Voorkeur</Kopcel>
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {open.map(({ keuze, deadline }) => {
                const { eigen, prijzen } = perKeuze(keuze);
                const resterend = deadline ? dagenTussen(nu, deadline.datum) : null;
                const vlag = resterend === null ? "" : VLAG[dringendheid(resterend)];
                const keuzeVoorkeuren = voorkeuren.filter((voorkeur) => voorkeur.keuze_id === keuze.id);
                return (
                  <Rij key={keuze.id}>
                    <Cel>
                      <Link href={huispad(huis.id, `/keuzes/${keuze.id}`)} className="font-semibold underline-offset-4 hover:underline">
                        {keuze.titel}
                      </Link>
                      <div className={zacht}>{CATEGORIENAMEN_KEUZE[keuze.categorie]}</div>
                    </Cel>
                    <Cel>
                      {deadline && resterend !== null ? (
                        <>
                          <span>
                            {korteDatum(deadline.datum, nu)}{" "}
                            {vlag ? <Vlag soort={vlag}>{dagenTekst(resterend)}</Vlag> : <span className={zacht}>{dagenTekst(resterend)}</span>}
                          </span>
                          {deadline.bron === "planning" ? <div className={zacht}>volgt uit de planning</div> : null}
                        </>
                      ) : (
                        <span className={zacht}>geen deadline</span>
                      )}
                    </Cel>
                    <Cel>
                      {eigen.length === 0 ? (
                        <span className={zacht}>nog geen</span>
                      ) : (
                        <>
                          {eigen.length}
                          <span className={zacht}> · {prijsbereik(eigen.map((optie) => prijzen.get(optie.id)?.kost ?? null))}</span>
                        </>
                      )}
                    </Cel>
                    <Cel loopt>
                      {keuzeVoorkeuren.length === 0
                        ? "—"
                        : keuzeVoorkeuren
                            .map((voorkeur) => `${voorkeur.naam}: ${eigen.find((optie) => optie.id === voorkeur.optie_id)?.naam ?? "?"}`)
                            .join(" · ")}
                    </Cel>
                  </Rij>
                );
              })}
            </Tabelromp>
          </Tabel>
        </Paneel>
      ) : null}

      {beslist.length > 0 ? (
        <Paneel titel="Beslist">
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Keuze</Kopcel>
                <Kopcel>Gekozen</Kopcel>
                <Kopcel getal>Kost</Kopcel>
                <Kopcel>Beslist</Kopcel>
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {beslist.map((keuze) => {
                const { eigen, prijzen } = perKeuze(keuze);
                const gekozen = eigen.find((optie) => optie.id === keuze.gekozen_optie_id);
                const prijs = gekozen ? prijzen.get(gekozen.id) : undefined;
                return (
                  <Rij key={keuze.id}>
                    <Cel>
                      <Link href={huispad(huis.id, `/keuzes/${keuze.id}`)} className="font-semibold underline-offset-4 hover:underline">
                        {keuze.titel}
                      </Link>
                    </Cel>
                    <Cel loopt>{gekozen?.naam ?? "—"}</Cel>
                    <Cel getal>{prijs?.kost !== null && prijs?.kost !== undefined ? euroRond(prijs.kost) : "—"}</Cel>
                    <Cel>
                      {datumTijd(keuze.beslist_op)}
                      {keuze.beslist_door ? <span className={zacht}> · {keuze.beslist_door}</span> : null}
                    </Cel>
                  </Rij>
                );
              })}
            </Tabelromp>
          </Tabel>
        </Paneel>
      ) : null}

      <Paneel titel="Keuze toevoegen">
        <form action={voegKeuzeToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Veldenrij kolommen={3}>
            <Veld naam="Titel" voor="nieuw-titel">
              <Input id="nieuw-titel" name="titel" required placeholder="Gevelsteen" />
            </Veld>
            <Veld naam="Categorie" voor="nieuw-categorie">
              <NativeSelect id="nieuw-categorie" name="categorie" defaultValue="andere">
                {CATEGORIEEN_KEUZE.map((categorie) => (
                  <NativeSelectOption key={categorie} value={categorie}>
                    {CATEGORIENAMEN_KEUZE[categorie]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Veld>
            <Veld naam="Prijs van een optie" voor="nieuw-eenheid">
              <NativeSelect id="nieuw-eenheid" name="eenheid" defaultValue="totaal">
                {EENHEDEN.map((eenheid) => (
                  <NativeSelectOption key={eenheid} value={eenheid}>
                    {EENHEIDNAMEN[eenheid]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Veld>
          </Veldenrij>
          <Veldenrij kolommen={3}>
            <Veld naam="Beslissen tegen" voor="nieuw-deadline">
              <Input id="nieuw-deadline" name="deadline" type="date" />
            </Veld>
            <Planningskeuze voorvoegsel="nieuw" planning={planning} />
            <Veld naam="Levertermijn (weken)" voor="nieuw-levertermijn">
              <Input id="nieuw-levertermijn" name="levertermijn_weken" inputMode="numeric" placeholder="12" />
            </Veld>
          </Veldenrij>
          <Hulp>
            Zonder datum volgt de deadline uit de taak die het nodig heeft: haar begin, min de levertermijn en een week om
            te bestellen.
          </Hulp>
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>

      {keuzes.length > 0 && ontbrekend.length > 0 ? (
        <form action={voegStandaardkeuzesToeActie.bind(null, huis.id)} className={zacht}>
          Nog niet in de lijst: {ontbrekend.map((standaard) => standaard.titel).join(", ")}.{" "}
          <Button type="submit" variant="link" className="inline h-auto p-0 text-xs whitespace-normal">
            Zet ze erbij
          </Button>
        </form>
      ) : null}
    </Pagina>
  );
}
