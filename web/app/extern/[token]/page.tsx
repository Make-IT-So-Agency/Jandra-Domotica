import { Wenstabel } from "@/components/bouw/wenstabel";
import { Tijdlijn } from "@/components/bouw/tijdlijn";
import { leesbareGrootte } from "@/lib/bouw/bestanden";
import { euroBedrag } from "@/lib/bouw/geld";
import { betaaldOpVan } from "@/lib/bouw/geld-opslag";
import { leesHuis } from "@/lib/bouw/huizen";
import { korteDatum, vandaag } from "@/lib/bouw/kalender";
import { CATEGORIENAMEN_KEUZE } from "@/lib/bouw/keuzes";
import { lijstInzendingen, leesLink, type Inzending } from "@/lib/bouw/links";
import { leesBestanden, lijstGebouwen, lijstPartijen, lijstPlannen } from "@/lib/bouw/opslag";
import { VAKKEN, VAKNAMEN } from "@/lib/bouw/punten";
import { lijstKeuzes, lijstOpties, lijstPlanning } from "@/lib/bouw/regie-opslag";
import { PLANNAMEN, type Huis } from "@/lib/bouw/types";
import { laadWensenlijst } from "@/lib/bouw/wensenlijst-laden";
import { sorteerPlannen } from "@/lib/bouw/weergave";
import { STATUSNAMEN_OPLEVERPUNT, RONDENAMEN } from "@/lib/bouw/werf";
import { fotoUrls, laadPlaatsen, ruimtenaamIn } from "@/lib/bouw/werf-laden";
import { lijstOpleverpunten, lijstWerffotos } from "@/lib/bouw/werf-opslag";
import { datum, datumTijd } from "@/lib/format";

import { Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Tussenkop, Uitklap } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { meldHersteldActie } from "./acties";
import { GeldInzenden } from "./geld-inzenden";
import { Inzenden } from "./inzenden";

export const dynamic = "force-dynamic";

const INZENDSTATUS = { nieuw: "ontvangen", verwerkt: "ingelezen", genegeerd: "niet gebruikt" } as const;

/**
 * Wat een partij via haar persoonlijke link ziet: enkel wat die link mag, en
 * enkel van het huis van haar partij. Geen prijzen, geen adres, geen
 * opmerkingen uit de planning, geen beslissingslog in vrije tekst.
 */
export default async function Externepagina({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const [{ token }, { melding, soort }] = await Promise.all([params, searchParams]);
  const externe = await leesLink(token).catch(() => null);
  // leesLink las het huis al; React onthoudt het voor deze weergave.
  const huis = externe ? await leesHuis(externe.huisId).catch(() => null) : null;
  if (!externe || !huis) {
    return (
      <Pagina>
        <Paginakop titel="Deze link werkt niet" />
        <Paneel>
          <p className="text-sm">Deze link is verlopen, ingetrokken of onvolledig. Vraag een nieuwe aan bij wie hem stuurde.</p>
        </Paneel>
      </Pagina>
    );
  }

  const mag = (recht: (typeof externe.rechten)[number]) => externe.rechten.includes(recht);
  const partijen = await lijstPartijen(huis.id);
  const partijnamen = new Map(partijen.map((partij) => [partij.id, partij.naam]));
  const nu = vandaag();

  return (
    <Pagina breed>
      <Paginakop
        titel={externe.projectnaam ?? "Ons bouwproject"}
        onder={
          <span>
            Welkom, {externe.partijnaam}. Deze persoonlijke link werkt tot {datum(externe.vervaltOp)}. Deel hem niet: wie
            hem heeft, ziet wat jij hier ziet.
          </span>
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      {mag("oplevering") ? <Oplevering huisId={huis.id} token={token} partijId={externe.partijId} /> : null}
      {mag("inzenden") ? <Insturen huisId={huis.id} token={token} linkId={externe.linkId} /> : null}
      {mag("offertes") || mag("facturen") ? (
        <GeldInsturen
          huisId={huis.id}
          token={token}
          linkId={externe.linkId}
          soorten={[...(mag("offertes") ? (["offerte"] as const) : []), ...(mag("facturen") ? (["factuur"] as const) : [])]}
          vandaag={nu}
        />
      ) : null}
      {mag("plannen") ? <Plannen huisId={huis.id} token={token} /> : null}
      {mag("keuzes") ? <Keuzes huisId={huis.id} partijnamen={partijnamen} /> : null}
      {mag("planning") ? <Planning huisId={huis.id} partijnamen={partijnamen} vandaag={nu} /> : null}
      {mag("wensenlijst") ? <Wensenlijst huis={huis} token={token} /> : null}
    </Pagina>
  );
}

async function Insturen({ huisId, token, linkId }: { huisId: number; token: string; linkId: number }) {
  const eerder = await lijstInzendingen(huisId, { linkId, soorten: ["plan"] });
  const bestanden = new Map(
    (await leesBestanden(huisId, eerder.map((inzending) => inzending.bestand_id))).map((b) => [b.id, b]),
  );
  return (
    <Paneel titel="Insturen" id="insturen" uitleg="Een nieuw dossier of een plan, als PDF tot 50 MB. Het komt bij ons binnen; wij lezen het in.">
      <Inzenden token={token} />
      {eerder.length > 0 ? (
        <ul className="mt-3 flex list-disc flex-col gap-1 pl-5 text-sm">
          {eerder.map((inzending) => {
            const bestand = bestanden.get(inzending.bestand_id);
            return (
              <li key={inzending.id}>
                {datumTijd(inzending.created_at)}: {bestand?.oorspronkelijke_naam ?? "bestand"}
                {bestand?.grootte_bytes ? ` (${leesbareGrootte(bestand.grootte_bytes)})` : ""}
                <span className="text-xs text-muted-foreground"> · {INZENDSTATUS[inzending.status]}</span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </Paneel>
  );
}

/** Wat de partij over haar eigen offertes en facturen te zien krijgt: aangekomen, ingeboekt, betaald. Niet of een offerte gekozen werd. */
function geldstand(inzending: Inzending, betaald: Map<number, string | null>): string {
  if (inzending.status === "nieuw") return "ontvangen";
  if (inzending.status === "genegeerd") return "niet gebruikt";
  const betaaldOp = inzending.factuur_id ? betaald.get(inzending.factuur_id) : null;
  return betaaldOp ? `betaald op ${datum(betaaldOp)}` : "ingeboekt";
}

async function GeldInsturen({
  huisId,
  token,
  linkId,
  soorten,
  vandaag: nu,
}: {
  huisId: number;
  token: string;
  linkId: number;
  soorten: ("offerte" | "factuur")[];
  vandaag: string;
}) {
  const eerder = await lijstInzendingen(huisId, { linkId, soorten: ["offerte", "factuur"] });
  const betaald = await betaaldOpVan(
    huisId,
    eerder.flatMap((inzending) => (inzending.factuur_id ? [inzending.factuur_id] : [])),
  );
  const welke = soorten.length === 2 ? "Een offerte of factuur" : soorten[0] === "offerte" ? "Een offerte" : "Een factuur";
  return (
    <Paneel
      titel={soorten.length === 2 ? "Offertes en facturen" : soorten[0] === "offerte" ? "Offertes" : "Facturen"}
      id="offertes-en-facturen"
      uitleg={
        <>
          {welke} als PDF tot 20 MB, met het bedrag inclusief btw. Het komt bij ons binnen; wij boeken het in.
          {soorten.includes("factuur") ? " Zonder vervaldag rekenen we 30 dagen na de factuurdatum." : ""}
        </>
      }
    >
      <GeldInzenden token={token} soorten={soorten} vandaag={nu} />
      {eerder.length > 0 ? (
        <ul className="mt-3 flex list-disc flex-col gap-1 pl-5 text-sm">
          {eerder.map((inzending) => (
            <li key={inzending.id}>
              {datumTijd(inzending.created_at)}: {inzending.soort === "offerte" ? "offerte" : `factuur${inzending.nummer ? ` ${inzending.nummer}` : ""}`}
              {inzending.bedrag !== null ? ` van ${euroBedrag(inzending.bedrag)}` : ""}
              <span className="text-xs text-muted-foreground"> · {geldstand(inzending, betaald)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </Paneel>
  );
}

/**
 * De opleverpunten van deze partij, met hun foto's: wat nog te herstellen is,
 * wat wij nog moeten nakijken, en wat in orde is. Niets van andere partijen.
 */
async function Oplevering({ huisId, token, partijId }: { huisId: number; token: string; partijId: number }) {
  const [punten, plaatsen] = await Promise.all([lijstOpleverpunten(huisId, { partijId }), laadPlaatsen(huisId)]);
  if (punten.length === 0) return null;
  const fotos = await lijstWerffotos(huisId, { opleverpuntIds: punten.map((punt) => punt.id) });
  const [klein, groot] = await Promise.all([fotoUrls(huisId, fotos), fotoUrls(huisId, fotos, true)]);
  const ruimtenaam = ruimtenaamIn(plaatsen);
  const teDoen = punten.filter((punt) => punt.status === "open" || punt.status === "gemeld");
  const nakijken = punten.filter((punt) => punt.status === "hersteld");
  const inOrde = punten.filter((punt) => punt.status === "gecontroleerd");
  const actie = meldHersteldActie.bind(null, token);

  const Fotos = ({ puntId }: { puntId: number }) => {
    const eigen = fotos.filter((foto) => foto.opleverpunt_id === puntId);
    if (eigen.length === 0) return null;
    return (
      <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2">
        {eigen.map((foto) => (
          <li key={foto.id}>
            <a href={groot.get(foto.id) ?? klein.get(foto.id)} target="_blank" rel="noopener noreferrer" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={klein.get(foto.id)} alt={foto.onderschrift ?? "Foto van het punt"} loading="lazy" className="aspect-square w-full rounded-lg border bg-vlak object-cover" />
            </a>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <Paneel titel="Opleverpunten" id="oplevering" uitleg="Wat nog hersteld moet worden. Meld het als het in orde is; wij kijken het daarna na.">
      <div className="flex flex-col gap-3">
        {teDoen.length === 0 ? (
          <Leeg>Niets meer te herstellen. Dank je!</Leeg>
        ) : (
          <ol className="flex flex-col gap-3">
            {teDoen.map((punt) => (
              <li key={punt.id} className="flex flex-col gap-1 rounded-xl border bg-vlak p-3">
                <strong className="font-heading text-[0.95rem] leading-snug font-semibold">{punt.titel}</strong>
                <Hulp>{[ruimtenaam(punt.ruimte_id), RONDENAMEN[punt.ronde]].filter(Boolean).join(" · ")}</Hulp>
                {punt.omschrijving ? <p className="text-sm">{punt.omschrijving}</p> : null}
                {punt.herstelopmerking ? <Hulp>&quot;{punt.herstelopmerking}&quot;</Hulp> : null}
                <Fotos puntId={punt.id} />
                <form action={actie} className="mt-2 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="punt_id" value={punt.id} />
                  <Input
                    name="opmerking"
                    aria-label="Wat heb je gedaan"
                    placeholder="Wat heb je gedaan? (mag leeg)"
                    maxLength={1000}
                    className="w-auto flex-[1_1_220px]"
                  />
                  <Button type="submit">Hersteld</Button>
                </form>
              </li>
            ))}
          </ol>
        )}
        {nakijken.length > 0 ? (
          <>
            <h3 className="font-heading text-base font-semibold">Wij kijken het na</h3>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              {nakijken.map((punt) => (
                <li key={punt.id}>
                  {punt.titel}
                  {punt.hersteld_op ? <span className="text-xs text-muted-foreground"> · hersteld gemeld {datumTijd(punt.hersteld_op)}</span> : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {inOrde.length > 0 ? (
          <Uitklap
            titel={
              <>
                {STATUSNAMEN_OPLEVERPUNT.gecontroleerd}: {inOrde.length}
              </>
            }
          >
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              {inOrde.map((punt) => (
                <li key={punt.id}>{punt.titel}</li>
              ))}
            </ul>
          </Uitklap>
        ) : null}
      </div>
    </Paneel>
  );
}

async function Plannen({ huisId, token }: { huisId: number; token: string }) {
  const [plannen, gebouwen] = await Promise.all([lijstPlannen(huisId), lijstGebouwen(huisId)]);
  const metVersie = sorteerPlannen(
    plannen.filter((plan) => plan.versies.length > 0),
    gebouwen,
  );
  // Elk opgeladen bestand is een dossier met één of meer bladen.
  const dossiers = new Map<number, { labels: Set<string>; datum: string | null; bladen: number }>();
  for (const plan of metVersie) {
    for (const versie of plan.versies) {
      const dossier = dossiers.get(versie.bestand_id) ?? { labels: new Set<string>(), datum: null, bladen: 0 };
      dossier.labels.add(versie.label);
      dossier.datum = dossier.datum ?? versie.datum;
      dossier.bladen++;
      dossiers.set(versie.bestand_id, dossier);
    }
  }
  const gebouwnaam = (gebouwId: number | null) => gebouwen.find((gebouw) => gebouw.id === gebouwId)?.naam ?? "Hele project";

  return (
    <Paneel titel="Plannen" id="plannen">
      {metVersie.length === 0 ? (
        <Leeg>Nog geen plannen.</Leeg>
      ) : (
        <>
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Plan</Kopcel>
                <Kopcel>Gebouw</Kopcel>
                <Kopcel>Laatste versie</Kopcel>
                <Kopcel />
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {metVersie.map((plan) => {
                const laatste = plan.versies.at(-1)!;
                return (
                  <Rij key={plan.id}>
                    <Cel loopt>
                      {plan.titel}
                      <div className="text-xs text-muted-foreground">{PLANNAMEN[plan.soort]}</div>
                    </Cel>
                    <Cel>{gebouwnaam(plan.gebouw_id)}</Cel>
                    <Cel>
                      {laatste.label}
                      {laatste.datum ? <span className="text-xs text-muted-foreground"> · {datum(laatste.datum)}</span> : null}
                    </Cel>
                    <Cel smal>
                      <a
                        href={`/extern/${token}/bestand/${laatste.bestand_id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-primary underline underline-offset-2"
                      >
                        Openen
                      </a>
                    </Cel>
                  </Rij>
                );
              })}
            </Tabelromp>
          </Tabel>
          <Hulp className="mt-3">
            Openen toont het hele dossier waar dat blad in zit
            {dossiers.size > 1 ? ` (${dossiers.size} dossiers in totaal)` : ""}.
          </Hulp>
        </>
      )}
    </Paneel>
  );
}

async function Keuzes({ huisId, partijnamen }: { huisId: number; partijnamen: Map<number, string> }) {
  const [keuzes, opties] = await Promise.all([lijstKeuzes(huisId), lijstOpties(huisId)]);
  const beslist = keuzes.filter((keuze) => keuze.gekozen_optie_id !== null);
  const open = keuzes.filter((keuze) => keuze.gekozen_optie_id === null);
  return (
    <Paneel titel="Keuzes" id="keuzes">
      {beslist.length === 0 ? (
        <Leeg>Nog niets definitief gekozen.</Leeg>
      ) : (
        <Tabel>
          <Tabelkop>
            <Rij>
              <Kopcel>Wat</Kopcel>
              <Kopcel>Gekozen</Kopcel>
              <Kopcel>Leverancier</Kopcel>
            </Rij>
          </Tabelkop>
          <Tabelromp>
            {beslist.map((keuze) => {
              const optie = opties.find((o) => o.id === keuze.gekozen_optie_id);
              return (
                <Rij key={keuze.id}>
                  <Cel loopt>
                    {keuze.titel}
                    <div className="text-xs text-muted-foreground">{CATEGORIENAMEN_KEUZE[keuze.categorie]}</div>
                  </Cel>
                  <Cel loopt>
                    {optie?.kleur ? (
                      <span className="mr-1.5 inline-block size-3 rounded-full border align-[-1px]" style={{ background: optie.kleur }} aria-hidden="true" />
                    ) : null}
                    {optie?.naam ?? "—"}
                  </Cel>
                  <Cel>{optie?.leverancier_id ? (partijnamen.get(optie.leverancier_id) ?? "—") : "—"}</Cel>
                </Rij>
              );
            })}
          </Tabelromp>
        </Tabel>
      )}
      {open.length > 0 ? <Hulp className="mt-3">Nog te kiezen: {open.map((keuze) => keuze.titel).join(", ")}.</Hulp> : null}
    </Paneel>
  );
}

async function Planning({
  huisId,
  partijnamen,
  vandaag: nu,
}: {
  huisId: number;
  partijnamen: Map<number, string>;
  vandaag: string;
}) {
  const planning = await lijstPlanning(huisId);
  return (
    <Paneel titel="Planning" id="planning">
      {planning.length === 0 ? (
        <Leeg>Nog geen planning.</Leeg>
      ) : (
        <>
          {/* De tijdlijn tekent met haar eigen opmaak. */}
          <div className="oud min-w-0">
            <Tijdlijn
              items={planning.map((item) => ({ ...item, opmerking: null }))}
              partijnamen={partijnamen}
              deadlines={[]}
              vandaag={nu}
            />
          </div>
          <Hulp className="mt-3">Vandaag is {korteDatum(nu)}: de rode stippellijn.</Hulp>
        </>
      )}
    </Paneel>
  );
}

/** Per vakgebied een wensenlijst: elektriciteit en domotica, en sanitair en verwarming als er punten zijn. */
async function Wensenlijst({ huis, token }: { huis: Huis; token: string }) {
  const lijsten = await Promise.all(VAKKEN.map(async (vak) => ({ vak, lijst: (await laadWensenlijst(huis, vak)).lijst })));
  return (
    <>
      {lijsten
        .filter(({ vak, lijst }) => vak === "elektriciteit" || lijst.aantal > 0)
        .map(({ vak, lijst }) => (
          <section key={vak} className="flex min-w-0 flex-col gap-4">
            <Tussenkop>Wensenlijst {VAKNAMEN[vak].toLowerCase()}</Tussenkop>
            {lijst.aantal === 0 ? (
              <Paneel>
                <Leeg>Nog geen punten.</Leeg>
              </Paneel>
            ) : (
              <>
                <Knoppenrij>
                  <a className={buttonVariants()} href={`/extern/${token}/wensenlijst/pdf?vak=${vak}`}>
                    PDF downloaden
                  </a>
                  <a className={buttonVariants({ variant: "outline" })} href={`/extern/${token}/wensenlijst/excel?vak=${vak}`}>
                    Excel downloaden
                  </a>
                </Knoppenrij>
                <Wenstabel lijst={lijst} metVerdieping />
              </>
            )}
          </section>
        ))}
    </>
  );
}
