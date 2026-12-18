import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Urlmelding } from "@/components/jandra/melding";
import { Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Veld, Veldenrij, Vinkveld } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import { lijstPartijen } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import {
  RONDES,
  RONDENAMEN,
  STAPNAMEN,
  STATUSNAMEN_OPLEVERPUNT,
  isRonde,
  opleverstand,
  stappenVoor,
  type Opleverpunt,
  type StatusOpleverpunt,
} from "@/lib/bouw/werf";
import { fotoUrls, laadPlaatsen, ruimtenaamIn } from "@/lib/bouw/werf-laden";
import { lijstOpleverpunten, lijstWerffotos } from "@/lib/bouw/werf-opslag";
import type { Partij } from "@/lib/bouw/types";
import { datumTijd } from "@/lib/format";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { Partijkeuze } from "../../keuzes/velden";
import {
  meldAllesActie,
  verwijderOpleverpuntActie,
  voegOpleverpuntToeActie,
  wijzigOpleverpuntActie,
  zetOpleverstapActie,
} from "../acties";
import { Galerij } from "../galerij";
import { Plaatskeuze } from "../plaatskeuze";
import { Werffotoknop } from "../werffotoknop";
import { Werfmenu } from "../werfmenu";

export const dynamic = "force-dynamic";

/** De kleur van het label per status: na te kijken valt op, in orde is groen. */
const VLAG: Record<StatusOpleverpunt, string> = {
  open: "",
  gemeld: "",
  hersteld: "border-let-op/40 bg-let-op-zacht text-let-op",
  gecontroleerd: "border-primary/30 bg-secondary text-foreground",
};
/** Wat eerst nagekeken moet worden, eerst. */
const VOLGORDE: Record<StatusOpleverpunt, number> = { hersteld: 0, open: 1, gemeld: 2, gecontroleerd: 3 };

function Puntvelden({ punt, partijen, voorvoegsel }: { punt?: Opleverpunt; partijen: Partij[]; voorvoegsel: string }) {
  return (
    <>
      <Veldenrij kolommen={3}>
        <Veld naam="Wat is er niet in orde" voor={`${voorvoegsel}-titel`}>
          <Input id={`${voorvoegsel}-titel`} name="titel" defaultValue={punt?.titel ?? ""} required maxLength={200} placeholder="Barst in de voeg naast de deur" />
        </Veld>
        <Partijkeuze
          voorvoegsel={voorvoegsel}
          naam="partij_id"
          label="Aannemer"
          partijen={partijen.filter((p) => p.soort === "aannemer" || p.soort === "leverancier" || p.id === punt?.partij_id)}
          gekozen={punt?.partij_id}
        />
        <Veld naam="Ronde" voor={`${voorvoegsel}-ronde`}>
          <NativeSelect id={`${voorvoegsel}-ronde`} name="ronde" defaultValue={punt?.ronde ?? "voorlopig"}>
            {RONDES.map((ronde) => (
              <NativeSelectOption key={ronde} value={ronde}>
                {RONDENAMEN[ronde]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Veld>
      </Veldenrij>
      <Veld naam="Meer uitleg" voor={`${voorvoegsel}-omschrijving`}>
        <Input id={`${voorvoegsel}-omschrijving`} name="omschrijving" defaultValue={punt?.omschrijving ?? ""} />
      </Veld>
    </>
  );
}

export default async function Opleveringpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string; partij?: string; ronde?: string; alles?: string; punt?: string }>;
}) {
  const { melding, soort, partij, ronde, alles, punt: gevraagd } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const [punten, partijen, plaatsen] = await Promise.all([
    lijstOpleverpunten(huis.id),
    lijstPartijen(huis.id),
    laadPlaatsen(huis.id),
  ]);
  const partijId = leesId(partij ?? "");
  const gekozenRonde = ronde && isRonde(ronde) ? ronde : null;
  const metAfgewerkt = alles === "ja";
  const getoond = punten
    .filter((p) => (partijId ? p.partij_id === partijId : true))
    .filter((p) => (gekozenRonde ? p.ronde === gekozenRonde : true))
    .filter((p) => metAfgewerkt || p.status !== "gecontroleerd")
    .sort((a, b) => VOLGORDE[a.status] - VOLGORDE[b.status] || a.id - b.id);
  const fotos = await lijstWerffotos(huis.id, { opleverpuntIds: getoond.map((p) => p.id) });
  const urls = await fotoUrls(huis.id, fotos);
  const ruimtenaam = ruimtenaamIn(plaatsen);
  const partijnaam = (id: number | null) => partijen.find((p) => p.id === id)?.naam ?? null;
  const stand = [...opleverstand(punten).entries()].sort(([a], [b]) => (partijnaam(a) ?? "~").localeCompare(partijnaam(b) ?? "~", "nl-BE"));
  const teWijzigen = punten.find((p) => p.id === leesId(gevraagd ?? ""));
  const query = [partijId ? `partij=${partijId}` : "", gekozenRonde ? `ronde=${gekozenRonde}` : "", metAfgewerkt ? "alles=ja" : ""]
    .filter(Boolean)
    .join("&");
  const hier = huispad(huis.id, `/werf/oplevering${query ? `?${query}` : ""}`);

  return (
    <Pagina breed>
      <Paginakop
        titel="Oplevering"
        onder="Wat een aannemer nog moet herstellen, per aannemer. Een punt is pas in orde als jullie het nagekeken hebben, niet als de aannemer zegt dat het hersteld is."
      />

      <Werfmenu huisId={huis.id} actief="/werf/oplevering" />
      <Urlmelding soort={soort} melding={melding} />

      {teWijzigen ? (
        <Paneel titel={teWijzigen.titel} id="wijzigen">
          <form action={wijzigOpleverpuntActie.bind(null, huis.id)} className="flex flex-col gap-3">
            <input type="hidden" name="punt_id" value={teWijzigen.id} />
            <Puntvelden punt={teWijzigen} partijen={partijen} voorvoegsel="wijzig" />
            <Plaatskeuze
              plaatsen={plaatsen}
              start={{ verdieping_id: teWijzigen.verdieping_id, ruimte_id: teWijzigen.ruimte_id, x_m: teWijzigen.x_m, y_m: teWijzigen.y_m }}
              voorvoegsel="wijzig-plaats"
            />
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
              <Bevestigknop
                vraag={`"${teWijzigen.titel}" verwijderen?`}
                formAction={verwijderOpleverpuntActie.bind(null, huis.id)}
              >
                Verwijderen
              </Bevestigknop>
              <Link className={buttonVariants({ variant: "outline" })} href={huispad(huis.id, "/werf/oplevering")}>
                Sluiten
              </Link>
            </Knoppenrij>
          </form>
        </Paneel>
      ) : null}

      {stand.length > 0 ? (
        <Paneel>
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Aannemer</Kopcel>
                <Kopcel getal>Open</Kopcel>
                <Kopcel getal>Gemeld</Kopcel>
                <Kopcel getal>Na te kijken</Kopcel>
                <Kopcel getal>In orde</Kopcel>
                <Kopcel smal />
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {stand.map(([id, cijfers]) => (
                <Rij key={id ?? "geen"}>
                  <Cel>
                    {id ? (
                      <Link href={huispad(huis.id, `/werf/oplevering?partij=${id}`)} className="font-medium underline underline-offset-2">
                        {partijnaam(id) ?? "?"}
                      </Link>
                    ) : (
                      "Zonder aannemer"
                    )}
                  </Cel>
                  <Cel getal>{cijfers.open}</Cel>
                  <Cel getal>{cijfers.gemeld}</Cel>
                  <Cel getal>
                    {cijfers.hersteld > 0 ? (
                      <Badge variant="outline" className="border-let-op/40 bg-let-op-zacht text-let-op">
                        {cijfers.hersteld}
                      </Badge>
                    ) : (
                      0
                    )}
                  </Cel>
                  <Cel getal>{cijfers.gecontroleerd}</Cel>
                  <Cel smal>
                    {id ? (
                      <form action={meldAllesActie.bind(null, huis.id)} className="flex items-center gap-2">
                        <input type="hidden" name="partij_id" value={id} />
                        <input type="hidden" name="terug" value={hier} />
                        <a className={buttonVariants({ variant: "outline", size: "sm" })} href={`/api/bouw/oplevering/${id}/pdf?huis=${huis.id}`}>
                          PDF
                        </a>
                        {cijfers.open > 0 ? (
                          <Button type="submit" variant="outline" size="sm" title="Als je de aannemer de lijst bezorgd hebt">
                            Alles gemeld
                          </Button>
                        ) : null}
                      </form>
                    ) : null}
                  </Cel>
                </Rij>
              ))}
            </Tabelromp>
          </Tabel>
        </Paneel>
      ) : null}

      <form method="get" className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <NativeSelect name="partij" defaultValue={partijId ?? ""} aria-label="Aannemer" className="min-w-44">
          <NativeSelectOption value="">alle aannemers</NativeSelectOption>
          {partijen.map((p) => (
            <NativeSelectOption key={p.id} value={p.id}>
              {p.naam}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect name="ronde" defaultValue={gekozenRonde ?? ""} aria-label="Ronde" className="min-w-44">
          <NativeSelectOption value="">alle rondes</NativeSelectOption>
          {RONDES.map((r) => (
            <NativeSelectOption key={r} value={r}>
              {RONDENAMEN[r]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Vinkveld name="alles" value="ja" defaultChecked={metAfgewerkt}>
          ook wat in orde is
        </Vinkveld>
        <Button type="submit" variant="outline">
          Toon
        </Button>
      </form>

      {getoond.length === 0 ? (
        <Paneel>
          <Leeg>{punten.length === 0 ? "Nog geen opleverpunten." : "Niets dat hier past."}</Leeg>
        </Paneel>
      ) : (
        <ol className="flex flex-col gap-3">
          {getoond.map((punt) => {
            const eigen = fotos.filter((f) => f.opleverpunt_id === punt.id);
            const stappen = stappenVoor(punt.status, "wij");
            return (
              <li key={punt.id} className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-xs breed:p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="font-heading text-base font-semibold">{punt.titel}</strong>{" "}
                    <Badge variant="outline" className={VLAG[punt.status]}>
                      {STATUSNAMEN_OPLEVERPUNT[punt.status]}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[partijnaam(punt.partij_id), ruimtenaam(punt.ruimte_id), RONDENAMEN[punt.ronde]].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {punt.omschrijving ? <p className="text-sm">{punt.omschrijving}</p> : null}
                {punt.herstelopmerking ? (
                  <p className="text-xs text-muted-foreground">
                    {punt.status === "hersteld" ? `${punt.hersteld_door ?? "De aannemer"}: ` : ""}&quot;{punt.herstelopmerking}&quot;
                  </p>
                ) : null}
                <p className="text-xs text-muted-foreground">
                  {[
                    punt.gemeld_op ? `gemeld ${datumTijd(punt.gemeld_op)}` : null,
                    punt.hersteld_op ? `hersteld ${datumTijd(punt.hersteld_op)}` : null,
                    punt.gecontroleerd_op ? `in orde ${datumTijd(punt.gecontroleerd_op)}${punt.gecontroleerd_door ? ` (${punt.gecontroleerd_door})` : ""}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {eigen.length > 0 ? <Galerij huisId={huis.id} fotos={eigen} urls={urls} ruimtenaam={ruimtenaam} /> : null}
                <form action={zetOpleverstapActie.bind(null, huis.id)} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="punt_id" value={punt.id} />
                  <input type="hidden" name="terug" value={hier} />
                  {stappen.includes("afkeuren") ? (
                    <Input name="opmerking" aria-label="Wat is er niet in orde" placeholder="Wat is er nog niet in orde?" className="w-auto flex-[1_1_220px]" />
                  ) : null}
                  {stappen.map((stap) => (
                    <Button
                      key={stap}
                      type="submit"
                      name="stap"
                      value={stap}
                      variant={stap === "goedkeuren" || (stap === "melden" && punt.status === "open") ? "default" : "outline"}
                    >
                      {STAPNAMEN[stap]}
                    </Button>
                  ))}
                  <Link className={buttonVariants({ variant: "outline" })} href={huispad(huis.id, `/werf/oplevering?punt=${punt.id}#wijzigen`)}>
                    Wijzigen
                  </Link>
                </form>
                <div>
                  <Werffotoknop
                    huisId={huis.id}
                    opleverpuntId={punt.id}
                    standaardRuimte={punt.ruimte_id}
                    compact
                    label="📷 Foto erbij"
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <Paneel titel="Opleverpunt toevoegen" id="toevoegen">
        <form action={voegOpleverpuntToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <input type="hidden" name="terug" value={hier} />
          <Puntvelden partijen={partijen} voorvoegsel="nieuw" />
          <Plaatskeuze plaatsen={plaatsen} start={{ verdieping_id: null, ruimte_id: null, x_m: null, y_m: null }} voorvoegsel="nieuw-plaats" />
          <Knoppenrij>
            <Button type="submit">Toevoegen</Button>
          </Knoppenrij>
        </form>
      </Paneel>
    </Pagina>
  );
}
