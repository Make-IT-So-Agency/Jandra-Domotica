import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Feiten, Hulp, Knoppenrij, Pagina, Paginakop, Paneel, Tegel, Tegels, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { euroBedrag, kredietstand, openFacturen, vervaldagVan, type Factuur } from "@/lib/bouw/geld";
import { laadGeld, type Geldgegevens } from "@/lib/bouw/geld-laden";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import { korteDatum, vandaag } from "@/lib/bouw/kalender";
import { euroRond } from "@/lib/bouw/keuzes";
import { huispad } from "@/lib/bouw/paden";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import {
  betaalActie,
  verwijderFactuurActie,
  verwijderKredietopnameActie,
  voegFactuurToeActie,
  voegKredietopnameToeActie,
  wijzigFactuurActie,
  zetDocumentActie,
} from "../acties";
import { Documentveld } from "../documentveld";
import { Factuurlabel, Pdflink } from "../factuurlabel";
import { Geldmenu } from "../geldmenu";
import { tekstlink, zacht } from "../opmaak";
import { Factuurvelden } from "../velden";

export const dynamic = "force-dynamic";

const pad = (huisId: number) => huispad(huisId, "/geld/facturen");

function Factuurtabel({
  huisId,
  facturen,
  g,
  nu,
}: {
  huisId: number;
  facturen: Factuur[];
  g: Geldgegevens;
  nu: string;
}) {
  const partijnaam = (partijId: number | null) =>
    partijId === null ? null : (g.partijen.find((partij) => partij.id === partijId)?.naam ?? null);
  const postnaam = (postId: number | null) => (postId === null ? null : (g.posten.find((post) => post.id === postId)?.naam ?? null));
  const vennootschap = (vennootschapId: string | null) =>
    vennootschapId === null ? null : (g.vennootschappen.find((v) => v.id === vennootschapId)?.naam ?? "een vennootschap");
  return (
    <Tabel>
      <Tabelkop>
        <Rij>
          <Kopcel>Van</Kopcel>
          <Kopcel>Post</Kopcel>
          <Kopcel getal>Bedrag</Kopcel>
          <Kopcel>Vervalt</Kopcel>
          <Kopcel>PDF</Kopcel>
          <Kopcel />
        </Rij>
      </Tabelkop>
      <Tabelromp>
        {facturen.map((factuur) => (
          <Rij key={factuur.id}>
            <Cel>
              {partijnaam(factuur.partij_id) ?? "Onbekend"}
              <div className={zacht}>
                {[factuur.nummer ? `nr. ${factuur.nummer}` : null, korteDatum(factuur.factuurdatum, nu), factuur.omschrijving]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </Cel>
            <Cel>
              {factuur.post_id ? (
                <Link href={huispad(huisId, `/geld/${factuur.post_id}`)} className={tekstlink}>
                  {postnaam(factuur.post_id)}
                </Link>
              ) : (
                <span className={zacht}>geen post</span>
              )}
              {factuur.vennootschap_id ? <div className={zacht}>ten laste van {vennootschap(factuur.vennootschap_id)}</div> : null}
            </Cel>
            <Cel getal>{euroBedrag(factuur.bedrag)}</Cel>
            <Cel>
              {factuur.bedrag > 0 ? `${korteDatum(vervaldagVan(factuur), nu)} ` : null}
              <Factuurlabel factuur={factuur} vandaag={nu} />
            </Cel>
            <Cel>
              <Pdflink huisId={huisId} bestandId={factuur.bestand_id} />
            </Cel>
            <Cel>
              <form action={betaalActie.bind(null, huisId)} className="flex items-center justify-end gap-2">
                <input type="hidden" name="id" value={factuur.id} />
                <input type="hidden" name="terug" value={pad(huisId)} />
                <Button type="submit" size="sm" variant={factuur.betaald_op ? "outline" : "default"}>
                  {factuur.betaald_op ? "Toch niet betaald" : factuur.bedrag < 0 ? "Verrekend" : "Betaald"}
                </Button>
                <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={`${pad(huisId)}?factuur=${factuur.id}#factuur`}>
                  Wijzigen
                </Link>
              </form>
            </Cel>
          </Rij>
        ))}
      </Tabelromp>
    </Tabel>
  );
}

export default async function Facturenpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string; factuur?: string }>;
}) {
  const { melding, soort, factuur: gekozen } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  let g: Geldgegevens;
  try {
    g = await laadGeld(huis);
  } catch (fout) {
    return (
      <Pagina>
        <Paginakop titel="Facturen" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  const nu = vandaag();
  const open = openFacturen(g.facturen, nu);
  const teBetalen = g.facturen
    .filter((factuur) => !factuur.betaald_op)
    .sort((a, b) => vervaldagVan(a).localeCompare(vervaldagVan(b)) || a.id - b.id);
  const betaald = g.facturen
    .filter((factuur) => factuur.betaald_op)
    .sort((a, b) => b.betaald_op!.localeCompare(a.betaald_op!) || b.id - a.id);
  const teLaat = open.filter((item) => item.dagen < 0);
  const creditnotas = teBetalen.filter((factuur) => factuur.bedrag < 0);
  const krediet = kredietstand(g.opnames, g.facturen, g.krediet, g.eigenInbreng);
  const teWijzigen = g.facturen.find((factuur) => factuur.id === leesId(gekozen ?? ""));
  const som = (facturen: { bedrag: number }[]) => facturen.reduce((totaal, factuur) => totaal + factuur.bedrag, 0);
  const factuurnaam = (factuur: Factuur) =>
    [factuur.nummer ? `nr. ${factuur.nummer}` : null, g.partijen.find((partij) => partij.id === factuur.partij_id)?.naam, euroBedrag(factuur.bedrag)]
      .filter(Boolean)
      .join(" · ");

  return (
    <Pagina breed>
      <Paginakop
        titel="Facturen"
        onder="Alle facturen van de bouw, met hun vervaldag. De bot van Bouw herinnert drie dagen ervoor, op de dag zelf en de dag erna."
      />

      <Geldmenu huisId={huis.id} actief="facturen" />
      <Urlmelding soort={soort} melding={melding} />

      <Tegels kolommen={4}>
        <Tegel naam="Te betalen" waarde={euroRond(som(teBetalen))}>
          <span>
            {open.length === 1 ? "1 factuur" : `${open.length} facturen`}
            {creditnotas.length > 0 ? `, min ${creditnotas.length === 1 ? "een creditnota" : `${creditnotas.length} creditnota's`}` : ""}
          </span>
        </Tegel>
        <Tegel naam="Te laat" waarde={teLaat.length}>
          <span>{teLaat.length > 0 ? euroRond(som(teLaat.map((item) => item.factuur))) : "niets"}</span>
        </Tegel>
        <Tegel naam="Betaald" waarde={euroRond(som(betaald))}>
          <span>{betaald.length === 1 ? "1 factuur" : `${betaald.length} facturen`}</span>
        </Tegel>
        <Tegel naam="Krediet opgenomen" waarde={euroRond(krediet.opgenomen)}>
          <span>{krediet.beschikbaar === null ? "krediet nog niet ingevuld" : `nog ${euroRond(krediet.beschikbaar)} beschikbaar`}</span>
        </Tegel>
      </Tegels>

      {teWijzigen ? (
        <Paneel titel={`Factuur ${factuurnaam(teWijzigen)}`} id="factuur">
          <form action={wijzigFactuurActie.bind(null, huis.id)} className="flex flex-col gap-3">
            <input type="hidden" name="id" value={teWijzigen.id} />
            <Factuurvelden
              huisId={huis.id}
              factuur={teWijzigen}
              posten={g.posten}
              partijen={g.partijen}
              vennootschappen={g.vennootschappen}
              voorvoegsel="wijzig"
            />
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
              <Bevestigknop vraag="Deze factuur verwijderen, met haar PDF?" formAction={verwijderFactuurActie.bind(null, huis.id)}>
                Verwijderen
              </Bevestigknop>
              <Link className={buttonVariants({ variant: "outline" })} href={pad(huis.id)}>
                Sluiten
              </Link>
            </Knoppenrij>
          </form>
          <form action={zetDocumentActie.bind(null, huis.id)} className="mt-4 flex flex-col gap-2 border-t pt-4">
            <input type="hidden" name="soort" value="factuur" />
            <input type="hidden" name="id" value={teWijzigen.id} />
            <input type="hidden" name="terug" value={pad(huis.id)} />
            <Documentveld
              huisId={huis.id}
              id="wijzig-pdf"
              label={teWijzigen.bestand_id ? "Een andere PDF" : "PDF van de factuur"}
            />
            <Button type="submit" variant="outline" className="self-start">
              PDF bewaren
            </Button>
          </form>
        </Paneel>
      ) : null}

      <Paneel titel="Te betalen">
        {teBetalen.length === 0 ? <Hulp>Niets open.</Hulp> : <Factuurtabel huisId={huis.id} facturen={teBetalen} g={g} nu={nu} />}
      </Paneel>

      <Paneel titel="Factuur toevoegen">
        <form action={voegFactuurToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <input type="hidden" name="terug" value={pad(huis.id)} />
          <Factuurvelden
            huisId={huis.id}
            posten={g.posten}
            partijen={g.partijen}
            vennootschappen={g.vennootschappen}
            voorvoegsel="nieuw"
          />
          <Hulp>
            Zonder vervaldag rekent de app 30 dagen na de factuurdatum. Een creditnota telt af van de post.
            {g.vennootschappen.length > 0 ? " Wat ten laste van een vennootschap valt, bv. een laadpaal, duid je aan bij Ten laste van." : ""}
          </Hulp>
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>

      {betaald.length > 0 ? (
        <Paneel titel="Betaald">
          <Factuurtabel huisId={huis.id} facturen={betaald} g={g} nu={nu} />
        </Paneel>
      ) : null}

      <Paneel titel="Bouwkrediet" id="krediet">
        <Feiten
          rijen={[
            [
              "Krediet",
              krediet.krediet === null ? (
                <Link href={huispad(huis.id, "/geld#financiering")} className={tekstlink}>
                  invullen
                </Link>
              ) : (
                euroBedrag(krediet.krediet)
              ),
            ],
            ["Opgenomen", euroBedrag(krediet.opgenomen)],
            ["Nog beschikbaar", krediet.beschikbaar === null ? "—" : euroBedrag(krediet.beschikbaar)],
            [
              "Uit eigen middelen betaald",
              <>
                {euroBedrag(krediet.eigenBetaald)}
                {krediet.eigenInbreng !== null ? <span className={`${zacht} font-normal`}> van {euroBedrag(krediet.eigenInbreng)} eigen inbreng</span> : null}
              </>,
            ],
          ]}
        />

        {g.opnames.length > 0 ? (
          <div className="mt-3">
            <Tabel>
              <Tabelkop>
                <Rij>
                  <Kopcel>Datum</Kopcel>
                  <Kopcel getal>Bedrag</Kopcel>
                  <Kopcel>Voor</Kopcel>
                  <Kopcel />
                </Rij>
              </Tabelkop>
              <Tabelromp>
                {g.opnames.map((opname) => {
                  const factuur = g.facturen.find((f) => f.id === opname.factuur_id);
                  return (
                    <Rij key={opname.id}>
                      <Cel>{korteDatum(opname.datum, nu)}</Cel>
                      <Cel getal>{euroBedrag(opname.bedrag)}</Cel>
                      <Cel>
                        {factuur ? factuurnaam(factuur) : "—"}
                        {opname.opmerking ? <div className={zacht}>{opname.opmerking}</div> : null}
                      </Cel>
                      <Cel>
                        <form action={verwijderKredietopnameActie.bind(null, huis.id)} className="flex justify-end">
                          <input type="hidden" name="id" value={opname.id} />
                          <Bevestigknop vraag="Deze opname verwijderen?" variant="outline" size="sm">
                            Verwijderen
                          </Bevestigknop>
                        </form>
                      </Cel>
                    </Rij>
                  );
                })}
              </Tabelromp>
            </Tabel>
          </div>
        ) : null}

        <form action={voegKredietopnameToeActie.bind(null, huis.id)} className="mt-4 flex flex-col gap-3 border-t pt-4">
          <Veldenrij kolommen={3}>
            <Veld naam="Opgenomen op" voor="opname-datum">
              <Input id="opname-datum" name="datum" type="date" defaultValue={nu} required />
            </Veld>
            <Veld naam="Bedrag (€)" voor="opname-bedrag">
              <Input id="opname-bedrag" name="bedrag" inputMode="decimal" required placeholder="25.000" />
            </Veld>
            <Veld naam="Voor factuur" voor="opname-factuur">
              <NativeSelect id="opname-factuur" name="factuur_id" defaultValue="">
                <NativeSelectOption value="">—</NativeSelectOption>
                {g.facturen
                  .filter((factuur) => factuur.bedrag > 0)
                  .map((factuur) => (
                    <NativeSelectOption key={factuur.id} value={factuur.id}>
                      {factuurnaam(factuur)}
                    </NativeSelectOption>
                  ))}
              </NativeSelect>
            </Veld>
          </Veldenrij>
          <Veld naam="Opmerking" voor="opname-opmerking">
            <Input id="opname-opmerking" name="opmerking" placeholder="Schijf 3" />
          </Veld>
          <Button type="submit" className="self-start">
            Opname noteren
          </Button>
        </form>
      </Paneel>
    </Pagina>
  );
}
