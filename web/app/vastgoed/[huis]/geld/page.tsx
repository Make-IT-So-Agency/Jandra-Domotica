import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Leeg, Pagina, Paginakop, Paneel, Tegel, Tegels, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp, Tabelvoet } from "@/components/jandra/tabel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  CATEGORIEEN_POST,
  CATEGORIENAMEN_POST,
  STANDAARDPOSTEN,
  euroBedrag,
  factuurWat,
  hoofdletter,
  kredietstand,
  openFacturen,
  postVoorstel,
  poststanden,
  totalen,
  type Offerte,
  type Poststand,
} from "@/lib/bouw/geld";
import { laadGeld, type Geldgegevens } from "@/lib/bouw/geld-laden";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { sleutelVan } from "@/lib/bouw/invoer";
import { dagenTekst, korteDatum, vandaag } from "@/lib/bouw/kalender";
import { euroRond, meerprijsTekst } from "@/lib/bouw/keuzes";
import { lijstInzendingen, type Inzending } from "@/lib/bouw/links";
import { huispad } from "@/lib/bouw/paden";
import { datumTijd } from "@/lib/format";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import {
  bewaarFinancieringActie,
  boekInzendingInActie,
  negeerGeldinzendingActie,
  voegPostToeActie,
  voegStandaardpostenToeActie,
} from "./acties";
import { Geen } from "./factuurlabel";
import { Geldmenu } from "./geldmenu";
import { Vlag, tekstlink, zacht } from "./opmaak";
import { Postvelden, bedragVeld } from "./velden";

export const dynamic = "force-dynamic";

const meervoud = (aantal: number, een: string, meer: string) => `${aantal} ${aantal === 1 ? een : meer}`;

function Posttabel({
  huisId,
  standen,
  offertes,
  partijnaam,
}: {
  huisId: number;
  standen: Poststand[];
  offertes: Offerte[];
  partijnaam: (id: number | null) => string | null;
}) {
  const som = totalen(standen, []);
  const open = standen.reduce((totaal, stand) => totaal + stand.open, 0);
  return (
    <Tabel>
      <Tabelkop>
        <Rij>
          <Kopcel>Post</Kopcel>
          <Kopcel getal>Raming</Kopcel>
          <Kopcel getal>Verwacht</Kopcel>
          <Kopcel getal>Gefactureerd</Kopcel>
          <Kopcel getal>Betaald</Kopcel>
          <Kopcel getal>Te betalen</Kopcel>
        </Rij>
      </Tabelkop>
      <Tabelromp>
        {standen.map((stand) => {
          const eigen = offertes.filter((offerte) => offerte.post_id === stand.post.id);
          const wie = partijnaam(stand.gekozen?.partij_id ?? stand.post.partij_id);
          return (
            <Rij key={stand.post.id}>
              <Cel>
                <Link href={huispad(huisId, `/geld/${stand.post.id}`)} className="font-semibold underline-offset-4 hover:underline">
                  {stand.post.naam}
                </Link>
                <div className={zacht}>
                  {stand.gekozen
                    ? `offerte gekozen${wie ? `: ${wie}` : ""}`
                    : eigen.length > 0
                      ? `${meervoud(eigen.length, "offerte", "offertes")}, nog niet gekozen`
                      : wie ?? "nog geen offerte"}
                </div>
              </Cel>
              <Cel getal>{stand.post.raming === null ? <Geen /> : euroRond(stand.post.raming)}</Cel>
              <Cel getal>
                {stand.verwacht === 0 && stand.post.raming === null ? <Geen /> : euroRond(stand.verwacht)}
                {stand.afwijking ? (
                  <div className="mt-0.5 flex justify-end">
                    <Vlag soort={stand.afwijking > 0 ? "let-op" : "goed"}>{meerprijsTekst(stand.afwijking)}</Vlag>
                  </div>
                ) : null}
              </Cel>
              <Cel getal>{stand.gefactureerd === 0 ? <Geen /> : euroRond(stand.gefactureerd)}</Cel>
              <Cel getal>{stand.betaald === 0 ? <Geen /> : euroRond(stand.betaald)}</Cel>
              <Cel getal>{stand.open === 0 ? <Geen /> : euroRond(stand.open)}</Cel>
            </Rij>
          );
        })}
      </Tabelromp>
      {standen.length > 1 ? (
        <Tabelvoet>
          <Rij>
            <Cel>
              <strong>Samen</strong>
            </Cel>
            <Cel getal>{euroRond(som.raming)}</Cel>
            <Cel getal>{euroRond(som.verwacht)}</Cel>
            <Cel getal>{euroRond(som.gefactureerd)}</Cel>
            <Cel getal>{euroRond(som.betaald)}</Cel>
            <Cel getal>{euroRond(open)}</Cel>
          </Rij>
        </Tabelvoet>
      ) : null}
    </Tabel>
  );
}

export default async function Geldpagina({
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
  let g: Geldgegevens;
  let inzendingen: Inzending[];
  try {
    [g, inzendingen] = await Promise.all([
      laadGeld(huis),
      lijstInzendingen(huis.id, { status: "nieuw", soorten: ["offerte", "factuur"] }),
    ]);
  } catch (fout) {
    return (
      <Pagina>
        <Paginakop titel="Geld" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  const nu = vandaag();
  const standen = poststanden(g.posten, g.offertes, g.meerwerken, g.facturen);
  const totaal = totalen(standen, g.facturen);
  const krediet = kredietstand(g.opnames, g.facturen, g.krediet, g.eigenInbreng);
  const open = openFacturen(g.facturen, nu);
  const teLaat = open.filter((item) => item.dagen < 0);
  const dringend = open.filter((item) => item.dagen <= 7);
  const partijnaam = (partijId: number | null) =>
    partijId === null ? null : (g.partijen.find((partij) => partij.id === partijId)?.naam ?? null);
  const ontbrekend = STANDAARDPOSTEN.filter((standaard) => !g.posten.some((post) => sleutelVan(post.naam) === sleutelVan(standaard.naam)));
  const groepen = CATEGORIEEN_POST.map((categorie) => ({
    categorie,
    standen: standen.filter((stand) => stand.post.categorie === categorie),
  })).filter((groep) => groep.standen.length > 0);
  const zonderPost = g.facturen.filter((factuur) => factuur.post_id === null);
  const verschil = totaal.verwacht - totaal.raming;

  return (
    <Pagina breed>
      <Paginakop
        titel="Geld"
        onder="Wat het huis kost: per post de raming, de offertes, de meer- en minwerken en de facturen. Alle bedragen zijn inclusief btw."
      />

      <Geldmenu huisId={huis.id} actief="posten" />
      <Urlmelding soort={soort} melding={melding} />

      {inzendingen.length > 0 ? (
        <Paneel titel="Ingestuurd via een link" id="inzendingen">
          <ul className="flex flex-col divide-y">
            {inzendingen.map((inzending) => {
              const soort = inzending.soort === "offerte" ? "offerte" : "factuur";
              const voorstel = postVoorstel(inzending.partij_id, soort, g.posten, g.offertes);
              return (
                <li key={inzending.id} className="flex flex-col gap-1.5 py-3 text-sm first:pt-0 last:pb-0">
                  <div>
                    {partijnaam(inzending.partij_id) ?? "Een partij"}:{" "}
                    <strong>
                      {soort === "offerte" ? "offerte" : `factuur${inzending.nummer ? ` ${inzending.nummer}` : ""}`}
                      {inzending.bedrag !== null ? ` van ${euroBedrag(inzending.bedrag)}` : ""}
                    </strong>
                    <span className={zacht}>
                      {inzending.datum ? ` · ${korteDatum(inzending.datum, nu)}` : ""}
                      {inzending.vervaldag ? ` · te betalen tegen ${korteDatum(inzending.vervaldag, nu)}` : ""} · ingestuurd{" "}
                      {datumTijd(inzending.created_at)}
                    </span>
                  </div>
                  {inzending.opmerking ? <div className={zacht}>&quot;{inzending.opmerking}&quot;</div> : null}
                  <form action={boekInzendingInActie.bind(null, huis.id)} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="inzending_id" value={inzending.id} />
                    <NativeSelect name="post_id" aria-label="Post" defaultValue={voorstel ?? ""} required={soort === "offerte"} className="max-w-full">
                      <NativeSelectOption value="">{soort === "offerte" ? "— kies de post —" : "— geen post —"}</NativeSelectOption>
                      {g.posten.map((post) => (
                        <NativeSelectOption key={post.id} value={post.id}>
                          {post.naam}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                    <Button type="submit">Inboeken als {soort}</Button>
                    <a
                      className={buttonVariants({ variant: "outline" })}
                      href={`/api/bouw/document/${inzending.bestand_id}?huis=${huis.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      PDF
                    </a>
                    <Bevestigknop
                      vraag="Deze inzending negeren? Het bestand wordt verwijderd."
                      formAction={negeerGeldinzendingActie.bind(null, huis.id)}
                      variant="outline"
                    >
                      Negeren
                    </Bevestigknop>
                  </form>
                </li>
              );
            })}
          </ul>
          {g.posten.length === 0 ? <Hulp className="mt-3">Maak eerst de posten aan: een offerte hoort altijd bij een post.</Hulp> : null}
        </Paneel>
      ) : null}

      {dringend.length > 0 ? (
        <Melding soort={teLaat.length > 0 ? "fout" : "let-op"}>
          <p>
            <strong>Te betalen</strong>
          </p>
          <ul className="my-1 flex list-disc flex-col gap-0.5 pl-5">
            {dringend.map(({ factuur, vervaldag, dagen }) => (
              <li key={factuur.id}>
                {hoofdletter(factuurWat(factuur, partijnaam(factuur.partij_id)))}:{" "}
                {dagen < 0 ? dagenTekst(dagen) : `betalen ${dagenTekst(dagen)}`} ({korteDatum(vervaldag, nu)})
              </li>
            ))}
          </ul>
          <p>
            <Link href={huispad(huis.id, "/geld/facturen")} className={tekstlink}>
              Naar de facturen
            </Link>
          </p>
        </Melding>
      ) : null}

      <Tegels kolommen={3}>
        <Tegel naam="Raming" waarde={euroRond(totaal.raming)}>
          <span>{g.posten.length === 0 ? "nog geen posten" : meervoud(g.posten.length, "post", "posten")}</span>
        </Tegel>
        <Tegel naam="Verwacht" waarde={euroRond(totaal.verwacht)}>
          <span>
            {totaal.raming === 0
              ? "uit offertes en facturen"
              : Math.round(verschil) === 0
                ? "zoals geraamd"
                : `${euroRond(Math.abs(verschil))} ${verschil > 0 ? "boven" : "onder"} de raming`}
          </span>
        </Tegel>
        <Tegel naam="Gefactureerd" waarde={euroRond(totaal.gefactureerd)}>
          <span>waarvan {euroRond(totaal.betaald)} betaald</span>
        </Tegel>
        <Tegel naam="Te betalen" waarde={euroRond(totaal.open)}>
          <span>
            {open.length === 0
              ? "niets open"
              : `${meervoud(open.length, "factuur", "facturen")}${teLaat.length > 0 ? `, ${teLaat.length} te laat` : ""}`}
          </span>
        </Tegel>
        <Tegel naam="Nog te factureren" waarde={euroRond(totaal.nogTeFactureren)} />
        <Tegel naam="Krediet" waarde={krediet.beschikbaar === null ? "—" : euroRond(krediet.beschikbaar)}>
          <span>{krediet.krediet === null ? "nog niet ingevuld" : `beschikbaar, van ${euroRond(krediet.krediet)}`}</span>
        </Tegel>
      </Tegels>

      {g.posten.length === 0 ? (
        <Paneel>
          <div className="flex flex-col items-start gap-2">
            <Leeg>Nog geen posten.</Leeg>
            <form action={voegStandaardpostenToeActie.bind(null, huis.id)}>
              <Button type="submit">Begin met de gewone posten</Button>
            </form>
            <Hulp>
              De architect, de studies, de vergunning, de ruwbouw, de technieken, de afwerking en de aansluitingen (
              {STANDAARDPOSTEN.length} in totaal). Daarna vul je per post een raming in. Wat je niet nodig hebt,
              verwijder je gewoon.
            </Hulp>
          </div>
        </Paneel>
      ) : (
        groepen.map((groep) => (
          <Paneel key={groep.categorie} titel={CATEGORIENAMEN_POST[groep.categorie]}>
            <Posttabel huisId={huis.id} standen={groep.standen} offertes={g.offertes} partijnaam={partijnaam} />
          </Paneel>
        ))
      )}

      {zonderPost.length > 0 ? (
        <Hulp>
          Daarnaast {meervoud(zonderPost.length, "factuur", "facturen")} zonder post (
          {euroRond(zonderPost.reduce((totaal, factuur) => totaal + factuur.bedrag, 0))}). Die tellen mee in de tegels.{" "}
          <Link href={huispad(huis.id, "/geld/facturen")} className={tekstlink}>
            Naar de facturen
          </Link>
        </Hulp>
      ) : null}

      <Hulp>
        Verwacht is de gekozen offerte met de aanvaarde meer- en minwerken, of zolang er niets gekozen is de raming.
        Wat al gefactureerd is, telt altijd.
      </Hulp>

      <Paneel titel="Post toevoegen">
        <form action={voegPostToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Postvelden partijen={g.partijen} planning={g.planning} voorvoegsel="nieuw" />
          <Hulp>Met een taak in de planning weet de kasplanning wanneer het geld nodig is.</Hulp>
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>

      {g.posten.length > 0 && ontbrekend.length > 0 ? (
        <form action={voegStandaardpostenToeActie.bind(null, huis.id)} className={zacht}>
          Nog niet in de lijst: {ontbrekend.map((standaard) => standaard.naam).join(", ")}.{" "}
          <Button type="submit" variant="link" className="inline h-auto p-0 text-xs whitespace-normal">
            Zet ze erbij
          </Button>
        </form>
      ) : null}

      <Paneel titel="Financiering" id="financiering">
        <form action={bewaarFinancieringActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Veldenrij>
            <Veld naam="Bouwkrediet (€)" voor="krediet">
              <Input id="krediet" name="krediet" inputMode="decimal" defaultValue={bedragVeld(g.krediet)} placeholder="300.000" />
            </Veld>
            <Veld naam="Eigen inbreng (€)" voor="eigen-inbreng">
              <Input
                id="eigen-inbreng"
                name="eigen_inbreng"
                inputMode="decimal"
                defaultValue={bedragVeld(g.eigenInbreng)}
                placeholder="80.000"
              />
            </Veld>
          </Veldenrij>
          <Hulp>
            De kasplanning laat eerst de eigen inbreng opgaan, dan het krediet. Wat je van het krediet opneemt, noteer je
            bij{" "}
            <Link href={huispad(huis.id, "/geld/facturen#krediet")} className={tekstlink}>
              Facturen
            </Link>
            .
          </Hulp>
          <Button type="submit" className="self-start">
            Bewaren
          </Button>
        </form>
      </Paneel>
    </Pagina>
  );
}
