import Link from "next/link";

import { Melding } from "@/components/jandra/melding";
import { Leeg, Pagina, Paginakop, Paneel, Tegel, Tegels, Tussenkop, Uitklap, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp, Tabelvoet } from "@/components/jandra/tabel";
import { Button, buttonVariants } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { datum, datumTijd, euro, kwh, tariefPerKwh } from "@/lib/format";
import { mailStaatAan } from "@/lib/mail";
import { periodeKeuzes } from "@/lib/periods";
import { bereidRapportVoor, type RapportVoorbereiding } from "@/lib/reports";
import {
  magRapportenMaken,
  magVennootschapZien,
  zichtbareVennootschappen,
} from "@/lib/rollen";
import { db } from "@/lib/supabase";
import { vereistGebruiker } from "@/lib/toegang";
import type { Vennootschap } from "@/lib/types";

import { maakRapport, verstuurRapportNu, verwijderRapport } from "./acties";
import { PeriodeKiezer } from "./periode-kiezer";
import { VerstuurKnop } from "./verstuur-knop";
import { periodeUitFormulier } from "./periode";

export const dynamic = "force-dynamic";

/** Een opsomming in een melding. */
const OPSOMMING = "mt-1 flex list-disc flex-col gap-1 pl-5";

interface BewaardRapportRij {
  id: string;
  reference: string;
  period_start: string;
  period_end: string;
  period_kind: string | null;
  session_count: number;
  total_kwh: number;
  total_incl_vat: number;
  generated_at: string;
  emailed_at: string | null;
  emailed_to: string | null;
  companies: { name: string; email: string | null } | null;
}

export default async function Rapportenpagina({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const ik = await vereistGebruiker();
  const params = await searchParams;
  const nu = new Date();

  const magMaken = magRapportenMaken(ik);
  // Eén keer bepalen in plaats van per rij: het is een serverinstelling.
  const mailAan = mailStaatAan();
  const beperking = zichtbareVennootschappen(ik);

  let vennQuery = db().from("companies").select("*").eq("is_active", true).order("name");
  let archiefQuery = db()
    .from("reports")
    .select(
      "id, reference, period_start, period_end, period_kind, session_count, " +
        "total_kwh, total_incl_vat, generated_at, emailed_at, emailed_to, companies(name, email)",
    )
    .order("generated_at", { ascending: false })
    .limit(50);

  // Wie geen hoofdbeheerder is, ziet enkel de eigen vennootschap. De filtering
  // gebeurt in de databankvraag zelf, niet pas bij het tonen.
  if (beperking !== null) {
    if (beperking.length === 0) {
      return (
        <Pagina breed>
          <Paginakop titel="Rapporten" />
          <Melding soort="let-op">
            Je bent nog aan geen vennootschap gekoppeld. Vraag dat aan de hoofdbeheerder.
          </Melding>
        </Pagina>
      );
    }
    vennQuery = vennQuery.in("id", beperking);
    archiefQuery = archiefQuery.in("company_id", beperking);
  }

  const [vennResultaat, archiefResultaat] = await Promise.all([vennQuery, archiefQuery]);

  const vennootschappen = (vennResultaat.data ?? []) as Vennootschap[];
  const archief = (archiefResultaat.data ?? []) as unknown as BewaardRapportRij[];

  const gekozenVennootschap = params.vennootschap ?? "";
  const keuzes = periodeKeuzes(nu);
  const vorigKwartaal = keuzes.filter((keuze) => keuze.groep === "Kwartaal")[1];
  const gekozenPeriode = params.periode ?? vorigKwartaal.waarde;

  let voorbeeld: RapportVoorbereiding | null = null;
  let voorbeeldFout: string | null = null;

  if (magMaken && gekozenVennootschap) {
    if (!magVennootschapZien(ik, gekozenVennootschap)) {
      voorbeeldFout = "Je hebt geen toegang tot deze vennootschap.";
    } else {
      try {
        const periode = periodeUitFormulier({
          periode: params.periode ?? (params.periodesoort ? "" : gekozenPeriode),
          soort: params.periodesoort,
          jaar: params.jaar,
          maand: params.maand,
          kwartaal: params.kwartaal,
          van: params.van ?? "",
          tot: params.tot ?? "",
        });
        voorbeeld = await bereidRapportVoor(gekozenVennootschap, periode);
      } catch (fout) {
        voorbeeldFout = fout instanceof Error ? fout.message : "Voorbeeld maken mislukt.";
      }
    }
  }

  return (
    <Pagina breed>
      <Paginakop
        titel="Rapporten"
        onder={
          magMaken
            ? "Kies een vennootschap en een periode. Je ziet meteen wat er doorgerekend wordt; pas als je op bewaren klikt, wordt het rapport definitief vastgelegd met PDF en Excel."
            : "De rapporten van je vennootschap, met de PDF en de Excel om te downloaden. Nieuwe rapporten worden door de hoofdbeheerder opgemaakt."
        }
      />

      {params.melding ? (
        <Melding soort={params.soort === "fout" ? "fout" : params.soort === "goed" ? "goed" : "info"}>
          {params.melding}
        </Melding>
      ) : null}

      {magMaken && vennootschappen.length === 0 ? (
        <Melding soort="let-op">
          Voeg eerst een vennootschap toe bij{" "}
          <Link href="/laadpalen/vennootschappen" className="font-medium underline underline-offset-2">
            Vennootschappen
          </Link>
          .
        </Melding>
      ) : null}

      {magMaken ? (
        /* Een gewoon GET-formulier: de keuze staat in het adres, dus je kan een
           voorbeeld gerust delen of opslaan als favoriet. */
        <Paneel>
          <form method="get" className="flex flex-col gap-3">
            <Veldenrij>
              <Veld naam="Vennootschap" voor="vennootschap">
                <NativeSelect
                  id="vennootschap"
                  name="vennootschap"
                  defaultValue={gekozenVennootschap}
                >
                  <NativeSelectOption value="">— kies —</NativeSelectOption>
                  {vennootschappen.map((vennootschap) => (
                    <NativeSelectOption key={vennootschap.id} value={vennootschap.id}>
                      {vennootschap.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Veld>
              <PeriodeKiezer
                opties={keuzes}
                gekozen={gekozenPeriode}
                van={params.van ?? ""}
                tot={params.tot ?? ""}
              />
            </Veldenrij>

            <Button type="submit" className="self-start">
              Voorbeeld tonen
            </Button>
          </form>
        </Paneel>
      ) : null}

      {voorbeeldFout ? <Melding soort="fout">{voorbeeldFout}</Melding> : null}

      {voorbeeld ? <Voorbeeld voorbereiding={voorbeeld} params={params} /> : null}

      <Paneel titel="Bewaarde rapporten" id="bewaard">
        {archief.length === 0 ? (
          <Leeg>Nog geen rapporten bewaard.</Leeg>
        ) : (
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Referentie</Kopcel>
                <Kopcel>Vennootschap</Kopcel>
                <Kopcel>Periode</Kopcel>
                <Kopcel getal>Sessies</Kopcel>
                <Kopcel getal>kWh</Kopcel>
                <Kopcel getal>Totaal</Kopcel>
                <Kopcel>Downloaden</Kopcel>
                {magMaken ? <Kopcel /> : null}
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {archief.map((rapport) => (
                <Rij key={rapport.id}>
                  <Cel>
                    <strong>{rapport.reference}</strong>
                    <div className="text-xs text-muted-foreground">{datumTijd(rapport.generated_at)}</div>
                    <Verzending
                      verstuurdOp={rapport.emailed_at}
                      verstuurdNaar={rapport.emailed_to}
                      soort={rapport.period_kind}
                    />
                  </Cel>
                  <Cel>{rapport.companies?.name ?? "—"}</Cel>
                  <Cel>
                    {datum(rapport.period_start)} – {datum(rapport.period_end)}
                  </Cel>
                  <Cel getal>{rapport.session_count}</Cel>
                  <Cel getal>{kwh(rapport.total_kwh)}</Cel>
                  <Cel getal>{euro(rapport.total_incl_vat)}</Cel>
                  <Cel>
                    <div className="flex items-center gap-2">
                      <a className={buttonVariants({ variant: "outline", size: "sm" })} href={`/api/rapporten/${rapport.id}/pdf`}>
                        PDF
                      </a>
                      <a className={buttonVariants({ variant: "outline", size: "sm" })} href={`/api/rapporten/${rapport.id}/excel`}>
                        Excel
                      </a>
                    </div>
                  </Cel>
                  {magMaken ? (
                    <Cel>
                      {/* Onder elkaar: zo blijft de cel zo smal als de breedste knop. */}
                      <div className="flex flex-col items-stretch gap-1.5">
                        <VerstuurKnop
                          id={rapport.id}
                          referentie={rapport.reference}
                          adres={rapport.companies?.email ?? null}
                          verstuurdOp={rapport.emailed_at}
                          mailStaatAan={mailAan}
                          actie={verstuurRapportNu}
                        />
                        <form action={verwijderRapport} className="flex flex-col">
                          <input type="hidden" name="id" value={rapport.id} />
                          <Button variant="destructive" size="sm" type="submit">
                            Verwijderen
                          </Button>
                        </form>
                      </div>
                    </Cel>
                  ) : null}
                </Rij>
              ))}
            </Tabelromp>
          </Tabel>
        )}
      </Paneel>
    </Pagina>
  );
}

function Voorbeeld({
  voorbereiding,
  params,
}: {
  voorbereiding: RapportVoorbereiding;
  params: Record<string, string | undefined>;
}) {
  const klaar = voorbereiding.blokkades.length === 0;

  return (
    <section className="flex flex-col gap-4">
      <Tussenkop>
        Voorbeeld · {voorbereiding.vennootschap.name} · {voorbereiding.periode.label}
      </Tussenkop>

      {voorbereiding.blokkades.length > 0 ? (
        <Melding soort="fout">
          <p>
            <strong>Dit rapport kan nog niet gemaakt worden</strong>
          </p>
          <ul className={OPSOMMING}>
            {voorbereiding.blokkades.map((blokkade) => (
              <li key={blokkade}>{blokkade}</li>
            ))}
          </ul>
        </Melding>
      ) : null}

      {voorbereiding.waarschuwingen.length > 0 ? (
        <Melding soort="let-op">
          <p>
            <strong>Even nakijken</strong>
          </p>
          <ul className={OPSOMMING}>
            {voorbereiding.waarschuwingen.map((waarschuwing) => (
              <li key={waarschuwing}>{waarschuwing}</li>
            ))}
          </ul>
        </Melding>
      ) : null}

      <Tegels kolommen={4}>
        <Tegel naam="Sessies" waarde={voorbereiding.totalen.aantal_sessies} />
        <Tegel naam="Geladen" waarde={kwh(voorbereiding.totalen.kwh)} />
        <Tegel naam="Excl. btw" waarde={euro(voorbereiding.totalen.excl_btw)}>
          <span>btw {euro(voorbereiding.totalen.btw)}</span>
        </Tegel>
        <Tegel naam="Terug te betalen" waarde={euro(voorbereiding.totalen.incl_btw)} />
      </Tegels>

      {voorbereiding.regels.length > 0 ? (
        <Paneel>
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Gestart</Kopcel>
                <Kopcel>Laadpaal</Kopcel>
                <Kopcel getal>kWh</Kopcel>
                <Kopcel getal>Tarief</Kopcel>
                <Kopcel getal>Excl. btw</Kopcel>
                <Kopcel getal>Btw</Kopcel>
                <Kopcel getal>Incl. btw</Kopcel>
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {voorbereiding.regels.map((regel) => (
                <Rij key={regel.sessie_id}>
                  <Cel>{datumTijd(regel.gestart)}</Cel>
                  <Cel>{regel.laadpaal}</Cel>
                  <Cel getal>{kwh(regel.kwh)}</Cel>
                  <Cel getal>{tariefPerKwh(regel.tarief_per_kwh)}</Cel>
                  <Cel getal>{euro(regel.bedrag_excl_btw)}</Cel>
                  <Cel getal>{euro(regel.btw_bedrag)}</Cel>
                  <Cel getal>{euro(regel.bedrag_incl_btw)}</Cel>
                </Rij>
              ))}
            </Tabelromp>
            <Tabelvoet>
              <Rij>
                {/* Twee kolommen breed, zodat elk totaal onder zijn eigen kolom staat. */}
                <Cel colSpan={2}>Totaal</Cel>
                <Cel getal>{kwh(voorbereiding.totalen.kwh)}</Cel>
                <Cel />
                <Cel getal>{euro(voorbereiding.totalen.excl_btw)}</Cel>
                <Cel getal>{euro(voorbereiding.totalen.btw)}</Cel>
                <Cel getal>{euro(voorbereiding.totalen.incl_btw)}</Cel>
              </Rij>
            </Tabelvoet>
          </Tabel>
        </Paneel>
      ) : null}

      {voorbereiding.overgeslagen.length > 0 ? (
        <Paneel>
          <Uitklap titel={<>{voorbereiding.overgeslagen.length} sessie(s) niet meegeteld — waarom?</>}>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              {voorbereiding.overgeslagen.map((item) => (
                <li key={item.omschrijving + item.reden}>
                  {item.omschrijving}: {item.reden}
                </li>
              ))}
            </ul>
          </Uitklap>
        </Paneel>
      ) : null}

      {klaar ? (
        <form action={maakRapport}>
          <input type="hidden" name="vennootschap" value={voorbereiding.vennootschap.id} />
          <input type="hidden" name="periode" value={params.periode ?? ""} />
          <input type="hidden" name="periodesoort" value={params.periodesoort ?? ""} />
          <input type="hidden" name="jaar" value={params.jaar ?? ""} />
          <input type="hidden" name="maand" value={params.maand ?? ""} />
          <input type="hidden" name="kwartaal" value={params.kwartaal ?? ""} />
          <input type="hidden" name="van" value={params.van ?? ""} />
          <input type="hidden" name="tot" value={params.tot ?? ""} />
          <Button type="submit">Rapport bewaren</Button>
        </form>
      ) : null}
    </section>
  );
}

/**
 * Wat er met de mail van dit rapport gebeurd is.
 *
 * Alleen bij een kwartaalrapport staat er iets als het níet verstuurd is: dat
 * is het enige soort dat vanzelf de deur uit gaat, en dan is "niet verstuurd"
 * iets om te zien. Bij een maandrapport zou diezelfde regel suggereren dat er
 * iets misging terwijl er nooit post voorzien was.
 */
function Verzending({
  verstuurdOp,
  verstuurdNaar,
  soort,
}: {
  verstuurdOp: string | null;
  verstuurdNaar: string | null;
  soort: string | null;
}) {
  if (verstuurdOp) {
    return (
      // Mag afbreken: een e-mailadres en een datum op één regel rekken anders de tabel uit.
      <div className="max-w-[30ch] text-xs whitespace-normal text-primary">
        Verstuurd naar {verstuurdNaar ?? "onbekend adres"} op {datum(verstuurdOp)}
      </div>
    );
  }
  if (soort === "quarter") {
    return <div className="max-w-[30ch] text-xs whitespace-normal text-let-op">Niet verstuurd</div>;
  }
  return null;
}
