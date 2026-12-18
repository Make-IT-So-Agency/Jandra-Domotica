import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Tussenkop, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import { korteDatum, maandagVan, plusDagen, vandaag } from "@/lib/bouw/kalender";
import { openDeadlines } from "@/lib/bouw/keuzes";
import { lijstPartijen } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import {
  PLANNINGNAMEN,
  PLANNINGSTATUSNAMEN,
  SOORTEN_PLANNING,
  STATUSSEN_PLANNING,
  duurInDagen,
  groepeer,
  standVan,
  type Planningsitem,
} from "@/lib/bouw/planning";
import { lijstKeuzes, lijstPlanning } from "@/lib/bouw/regie-opslag";
import type { Partij } from "@/lib/bouw/types";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { Partijkeuze } from "../keuzes/velden";
import {
  schuifOpActie,
  verwijderPlanningActie,
  voegPlanningToeActie,
  voorbeeldplanningActie,
  wijzigPlanningActie,
} from "./acties";
import { Tijdlijn } from "@/components/bouw/tijdlijn";
import { tekstlink } from "../../klapkaart";

export const dynamic = "force-dynamic";

const STANDNAMEN = { klaar: "klaar", bezig: "bezig", te_laat: "te laat", gepland: "gepland" } as const;

function Itemvelden({
  item,
  fasen,
  partijen,
  voorvoegsel,
}: {
  item?: Planningsitem;
  fasen: Planningsitem[];
  partijen: Partij[];
  voorvoegsel: string;
}) {
  return (
    <>
      <Veldenrij kolommen={3}>
        <Veld naam="Soort" voor={`${voorvoegsel}-soort`}>
          <NativeSelect id={`${voorvoegsel}-soort`} name="soort" defaultValue={item?.soort ?? "taak"}>
            {SOORTEN_PLANNING.map((soort) => (
              <NativeSelectOption key={soort} value={soort}>
                {PLANNINGNAMEN[soort]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Veld>
        <Veld naam="Titel" voor={`${voorvoegsel}-titel`}>
          <Input id={`${voorvoegsel}-titel`} name="titel" defaultValue={item?.titel ?? ""} required placeholder="Metselwerk" />
        </Veld>
        <Veld naam="Hoort bij fase" voor={`${voorvoegsel}-fase`}>
          <NativeSelect id={`${voorvoegsel}-fase`} name="fase_id" defaultValue={item?.fase_id ?? ""}>
            <NativeSelectOption value="">—</NativeSelectOption>
            {fasen
              .filter((fase) => fase.id !== item?.id)
              .map((fase) => (
                <NativeSelectOption key={fase.id} value={fase.id}>
                  {fase.titel}
                </NativeSelectOption>
              ))}
          </NativeSelect>
        </Veld>
      </Veldenrij>
      <Veldenrij kolommen={3}>
        <Veld naam="Van" voor={`${voorvoegsel}-begin`}>
          <Input id={`${voorvoegsel}-begin`} name="begindatum" type="date" defaultValue={item?.begindatum ?? ""} required />
        </Veld>
        <Veld naam="Tot en met" voor={`${voorvoegsel}-einde`}>
          <Input id={`${voorvoegsel}-einde`} name="einddatum" type="date" defaultValue={item?.einddatum ?? ""} />
        </Veld>
        <Partijkeuze voorvoegsel={voorvoegsel} naam="partij_id" label="Wie" partijen={partijen} gekozen={item?.partij_id ?? null} />
      </Veldenrij>
      <div className="grid items-start gap-3 sm:grid-cols-2 breed:grid-cols-3">
        <Veld naam="Status" voor={`${voorvoegsel}-status`}>
          <NativeSelect id={`${voorvoegsel}-status`} name="status" defaultValue={item?.status ?? "gepland"}>
            {STATUSSEN_PLANNING.map((status) => (
              <NativeSelectOption key={status} value={status}>
                {PLANNINGSTATUSNAMEN[status]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Veld>
        <div className="breed:col-span-2">
          <Veld naam="Opmerking" voor={`${voorvoegsel}-opmerking`}>
            <Input id={`${voorvoegsel}-opmerking`} name="opmerking" defaultValue={item?.opmerking ?? ""} />
          </Veld>
        </div>
      </div>
    </>
  );
}

export default async function Planningspagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string; item?: string }>;
}) {
  const { melding, soort, item: gevraagd } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  let planning: Planningsitem[];
  let partijen: Partij[];
  let deadlines: ReturnType<typeof openDeadlines>;
  const nu = vandaag();
  try {
    const [items, p, keuzes] = await Promise.all([lijstPlanning(huis.id), lijstPartijen(huis.id), lijstKeuzes(huis.id)]);
    planning = items;
    partijen = p;
    deadlines = openDeadlines(keuzes, items, nu);
  } catch (fout) {
    return (
      <Pagina breed>
        <Paginakop titel="Planning" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  const partijnamen = new Map(partijen.map((partij) => [partij.id, partij.naam]));
  const fasen = planning.filter((item) => item.soort === "fase");
  const gekozenId = leesId(gevraagd ?? "");
  const gekozen = planning.find((item) => item.id === gekozenId) ?? null;
  // Een voorbeeld begint standaard de maandag over twee weken.
  const voorstel = plusDagen(maandagVan(nu), 14);

  return (
    <Pagina breed>
      <Paginakop
        titel="Planning"
        onder={
          <span>
            De fasen, taken en mijlpalen van de bouw, per aannemer. De deadlines van de{" "}
            <Link href={huispad(huis.id, "/keuzes")} className={tekstlink}>
              keuzes
            </Link>{" "}
            staan erbij: hangt een keuze aan een taak, dan volgt haar deadline uit de begindatum van die taak en de levertermijn.
          </span>
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      {planning.length === 0 ? (
        <Paneel>
          <form action={voorbeeldplanningActie.bind(null, huis.id)} className="flex flex-col gap-3">
            <Leeg>Nog geen planning.</Leeg>
            <p className="text-sm">
              Begin met een voorbeeld voor een nieuwbouw met losse aannemers, van de vergunningsaanvraag tot de
              voorlopige oplevering: zo&apos;n 15 maanden, met de wachttermijn na de vergunning erin. Elke datum pas je
              daarna aan.
            </p>
            <Veldenrij>
              <Veld naam="De vergunningsaanvraag vertrekt op" voor="voorbeeld-begin">
                <Input id="voorbeeld-begin" name="begindatum" type="date" defaultValue={voorstel} required />
              </Veld>
            </Veldenrij>
            <Knoppenrij>
              <Button type="submit">Maak een voorbeeldplanning</Button>
            </Knoppenrij>
          </form>
        </Paneel>
      ) : (
        // De tijdlijn tekent zelf en houdt haar eigen opmaak.
        <div className="oud">
          <Tijdlijn
            items={planning}
            partijnamen={partijnamen}
            deadlines={deadlines.map(({ keuze, deadline }) => ({
              id: keuze.id,
              titel: keuze.titel,
              datum: deadline.datum,
              href: huispad(huis.id, `/keuzes/${keuze.id}`),
            }))}
            vandaag={nu}
            planningpad={huispad(huis.id, "/planning")}
          />
        </div>
      )}

      {gekozen ? (
        <section id="wijzigen" className="scroll-mt-4 rounded-xl border bg-card p-4 shadow-xs breed:p-5">
          <h2 className="mb-3 font-heading text-lg leading-tight font-semibold">{gekozen.titel}</h2>
          <form action={wijzigPlanningActie.bind(null, huis.id)} className="flex flex-col gap-3">
            <input type="hidden" name="id" value={gekozen.id} />
            <Itemvelden item={gekozen} fasen={fasen} partijen={partijen} voorvoegsel="wijzig" />
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
              <Bevestigknop vraag={`${gekozen.titel} uit de planning halen?`} formAction={verwijderPlanningActie.bind(null, huis.id)}>
                Verwijderen
              </Bevestigknop>
              <Link className={buttonVariants({ variant: "outline" })} href={huispad(huis.id, "/planning")}>
                Sluiten
              </Link>
            </Knoppenrij>
          </form>
          <form action={schuifOpActie.bind(null, huis.id)} className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
            <input type="hidden" name="id" value={gekozen.id} />
            <label htmlFor="schuif-dagen">Loopt het uit? Schuif op met</label>
            <Input id="schuif-dagen" name="dagen" inputMode="numeric" placeholder="14" required className="w-20" />
            <span>dagen,</span>
            <NativeSelect name="bereik" defaultValue="en_later" aria-label="Wat opschuift" className="max-w-full">
              <NativeSelectOption value="en_later">samen met alles wat later begint</NativeSelectOption>
              <NativeSelectOption value="dit">enkel dit</NativeSelectOption>
            </NativeSelect>
            <Button type="submit" variant="outline">
              Opschuiven
            </Button>
          </form>
        </section>
      ) : null}

      {planning.length > 0 ? (
        <>
          <Tussenkop>Per fase</Tussenkop>
          {groepeer(planning).map((groep) => (
            <Paneel key={groep.fase?.id ?? "los"}>
              <h3 className="mb-2 font-heading text-base font-semibold">
                {groep.fase ? (
                  <Link href={huispad(huis.id, `/planning?item=${groep.fase.id}#wijzigen`)} className="underline-offset-4 hover:underline">
                    {groep.fase.titel}
                  </Link>
                ) : (
                  "Zonder fase"
                )}
                {groep.fase ? (
                  <span className="font-sans text-xs font-normal text-muted-foreground">
                    {" "}
                    · {korteDatum(groep.fase.begindatum, nu)}
                    {groep.fase.einddatum ? ` – ${korteDatum(groep.fase.einddatum, nu)}` : ""}
                  </span>
                ) : null}
              </h3>
              {groep.items.length === 0 ? (
                <Leeg>Geen taken.</Leeg>
              ) : (
                <Tabel>
                  <Tabelkop>
                    <Rij>
                      <Kopcel>Wat</Kopcel>
                      <Kopcel>Wanneer</Kopcel>
                      <Kopcel>Wie</Kopcel>
                      <Kopcel>Stand</Kopcel>
                    </Rij>
                  </Tabelkop>
                  <Tabelromp>
                    {groep.items.map((item) => {
                      const stand = standVan(item, nu);
                      return (
                        <Rij key={item.id}>
                          <Cel loopt className="min-w-44">
                            <Link href={huispad(huis.id, `/planning?item=${item.id}#wijzigen`)} className={tekstlink}>
                              {item.soort === "mijlpaal" ? "◆ " : ""}
                              {item.titel}
                            </Link>
                            {item.opmerking ? <div className="text-xs text-muted-foreground">{item.opmerking}</div> : null}
                          </Cel>
                          <Cel>
                            {korteDatum(item.begindatum, nu)}
                            {item.einddatum ? ` – ${korteDatum(item.einddatum, nu)}` : ""}
                            {item.soort !== "mijlpaal" ? <span className="text-xs text-muted-foreground"> · {duurInDagen(item)} d</span> : null}
                          </Cel>
                          <Cel>{item.partij_id ? partijnamen.get(item.partij_id) ?? "—" : "—"}</Cel>
                          <Cel>
                            {stand === "klaar" ? (
                              <Badge variant="secondary">{STANDNAMEN[stand]}</Badge>
                            ) : stand === "te_laat" ? (
                              <Badge variant="destructive">{STANDNAMEN[stand]}</Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">{STANDNAMEN[stand]}</span>
                            )}
                          </Cel>
                        </Rij>
                      );
                    })}
                  </Tabelromp>
                </Tabel>
              )}
            </Paneel>
          ))}
        </>
      ) : null}

      <Paneel titel="Toevoegen">
        <form action={voegPlanningToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Itemvelden fasen={fasen} partijen={partijen} voorvoegsel="nieuw" />
          <Hulp>Een mijlpaal heeft enkel een begindatum. Een fase hoort bij geen andere fase.</Hulp>
          <Knoppenrij>
            <Button type="submit">Toevoegen</Button>
          </Knoppenrij>
        </form>
      </Paneel>
    </Pagina>
  );
}
