import {
  EENHEIDNAMEN,
  PATROONNAMEN,
  euroRond,
  meerprijsTekst,
  type Eenheid,
  type Optie,
  type Optieprijs,
  type Voorkeur,
} from "@/lib/bouw/keuzes";
import type { Partij } from "@/lib/bouw/types";

import { Staalbeeld } from "@/components/bouw/staal";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Hulp, Knoppenrij, Uitklap } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  beslisActie,
  verwijderFotoActie,
  verwijderOptieActie,
  voorkeurActie,
  wijzigOptieActie,
  zetBasisActie,
} from "../acties";
import { Vlag, tekstlink } from "../../geld/opmaak";
import { Optievelden } from "../velden";
import { Fotoknop } from "./fotoknop";

/** Eén optie van een keuze: foto, prijs, meerprijs, wie ze verkiest, en wat je ermee kan. */
export function Optiekaart({
  huisId,
  optie,
  keuze,
  prijs,
  fans,
  foto,
  referentie,
  mijnVoorkeur,
  leverancier,
  heeftBasis,
  aantalOpties,
  partijen,
}: {
  huisId: number;
  optie: Optie;
  keuze: { gekozen_optie_id: number | null; eenheid: Eenheid };
  prijs: Optieprijs | undefined;
  fans: Voorkeur[];
  /** Een ondertekende URL, of null. */
  foto: string | null;
  /** De foto in het echt, zoals een huis met deze steen: een ondertekende URL, of null. */
  referentie: string | null;
  mijnVoorkeur: number | null;
  leverancier: string | null;
  heeftBasis: boolean;
  aantalOpties: number;
  partijen: Partij[];
}) {
  return (
    <article
      className={cn(
        "flex min-w-0 flex-col gap-1.5 rounded-xl border bg-card p-4 text-sm shadow-xs",
        optie.id === keuze.gekozen_optie_id && "border-primary ring-1 ring-primary",
      )}
    >
      {foto ? (
        <a href={foto} target="_blank" rel="noreferrer" className="block aspect-4/3 overflow-hidden rounded-lg bg-vlak">
          <img src={foto} alt={optie.naam} loading="lazy" className="size-full object-cover" />
        </a>
      ) : optie.kleur || optie.patroon ? (
        // Het patroon zoals in 3D, op schaal: een baksteen met zijn voeg, een parketvloer.
        // Het staal heeft zijn eigen opmaak: daarbinnen geldt de oude stijl.
        <div className="oud">
          <Staalbeeld
            materiaal={{ kleur: optie.kleur ?? "#cccccc", foto: null, patroon: optie.patroon, voegkleur: optie.voegkleur }}
            className="optie-foto kleurstaal"
          />
        </div>
      ) : null}
      {referentie ? (
        <a href={referentie} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-2 text-[0.85rem] underline-offset-2 hover:underline">
          <img src={referentie} alt={`${optie.naam} in het echt`} loading="lazy" className="h-[54px] w-[72px] rounded-md object-cover" />
          <span>In het echt</span>
        </a>
      ) : null}
      <h3 className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-heading text-base font-semibold">
        {optie.naam}{" "}
        {optie.id === keuze.gekozen_optie_id ? <Vlag soort="goed">Gekozen</Vlag> : null}
        {optie.basis ? <Vlag>Basis</Vlag> : null}
      </h3>
      {leverancier ? <Hulp>{leverancier}</Hulp> : null}
      {optie.patroon ? <Hulp>{PATROONNAMEN[optie.patroon]} in 3D</Hulp> : null}
      <p>
        {optie.prijs === null ? (
          <span className="text-xs text-muted-foreground">Nog geen prijs</span>
        ) : (
          <>
            {euroRond(optie.prijs)} {keuze.eenheid === "totaal" ? "" : EENHEIDNAMEN[keuze.eenheid]}
            {keuze.eenheid !== "totaal" && prijs?.kost !== null && prijs?.kost !== undefined ? (
              <span className="text-xs text-muted-foreground"> · {euroRond(prijs.kost)} in totaal</span>
            ) : null}
          </>
        )}
      </p>
      {prijs?.meerprijs !== null && prijs?.meerprijs !== undefined && aantalOpties > 1 ? (
        <p className={prijs.isReferentie ? "text-xs text-muted-foreground" : "font-semibold"}>
          {prijs.isReferentie
            ? heeftBasis
              ? "De basis"
              : "De goedkoopste"
            : `${meerprijsTekst(prijs.meerprijs)} tegenover ${heeftBasis ? "de basis" : "de goedkoopste"}`}
        </p>
      ) : null}
      {optie.opmerking ? <Hulp>{optie.opmerking}</Hulp> : null}
      {optie.url ? (
        <p>
          <a href={optie.url} target="_blank" rel="noreferrer" className={tekstlink}>
            Productpagina
          </a>
        </p>
      ) : null}
      <p className="flex min-h-4 flex-wrap gap-1.5 text-destructive">
        {fans.length > 0 ? fans.map((voorkeur) => <span key={voorkeur.wie}>♥ {voorkeur.naam}</span>) : null}
      </p>

      <form className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={optie.id} />
        <Button type="submit" variant="outline" size="sm" formAction={voorkeurActie.bind(null, huisId)}>
          {mijnVoorkeur === optie.id ? "Niet meer mijn voorkeur" : "Mijn voorkeur"}
        </Button>
        {optie.id !== keuze.gekozen_optie_id ? (
          <Bevestigknop
            vraag={`${optie.naam} definitief kiezen? Het komt in het beslissingslog.`}
            formAction={beslisActie.bind(null, huisId)}
            variant="default"
            size="sm"
          >
            Kies deze
          </Bevestigknop>
        ) : null}
        <Button type="submit" variant="outline" size="sm" formAction={zetBasisActie.bind(null, huisId)}>
          {optie.basis ? "Geen basis" : "Basis"}
        </Button>
      </form>

      <Fotoknop huisId={huisId} optieId={optie.id} heeftFoto={!!optie.foto_bestand_id} />

      <Uitklap titel="Wijzigen">
        <form action={wijzigOptieActie.bind(null, huisId)} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={optie.id} />
          <Optievelden optie={optie} eenheid={keuze.eenheid} partijen={partijen} voorvoegsel={`o${optie.id}`} />
          <Knoppenrij>
            <Button type="submit" size="sm">
              Bewaren
            </Button>
            {optie.foto_bestand_id ? (
              <Button type="submit" variant="outline" size="sm" formAction={verwijderFotoActie.bind(null, huisId)} formNoValidate>
                Foto weghalen
              </Button>
            ) : null}
            <Bevestigknop vraag={`${optie.naam} verwijderen?`} formAction={verwijderOptieActie.bind(null, huisId)} size="sm">
              Verwijderen
            </Bevestigknop>
          </Knoppenrij>
        </form>
      </Uitklap>
    </article>
  );
}
