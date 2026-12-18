import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Tussenkop, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { lijstGebouwen, lijstVerdiepingen } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import type { Gebouw, Verdieping } from "@/lib/bouw/types";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import {
  verwijderGebouwActie,
  verwijderVerdiepingActie,
  voegVerdiepingToeActie,
  wijzigGebouwActie,
  wijzigVerdiepingActie,
} from "./acties";
import { Klapkaart, tekstlink } from "../../klapkaart";

export const dynamic = "force-dynamic";

/** Een getal in een invulveld, met een komma zoals iedereen het intikt. */
function veld(waarde: number | null): string {
  return waarde === null ? "" : String(waarde).replace(".", ",");
}

const GEBOUWLIJST = "gebouwnamen";

function Velden({
  verdieping,
  gebouw,
  voorvoegsel,
}: {
  verdieping?: Verdieping;
  gebouw: string;
  voorvoegsel: string;
}) {
  return (
    <>
      <Veldenrij kolommen={3}>
        <Veld naam="Naam" voor={`${voorvoegsel}-naam`}>
          <Input id={`${voorvoegsel}-naam`} name="naam" defaultValue={verdieping?.naam ?? ""} placeholder="Gelijkvloers" required />
        </Veld>
        <Veld naam="Gebouw" voor={`${voorvoegsel}-gebouw`}>
          <Input id={`${voorvoegsel}-gebouw`} name="gebouw" list={GEBOUWLIJST} defaultValue={gebouw} placeholder="Woning" maxLength={60} required />
        </Veld>
        <Veld naam="Volgorde" voor={`${voorvoegsel}-volgorde`}>
          <Input id={`${voorvoegsel}-volgorde`} name="volgorde" inputMode="numeric" defaultValue={veld(verdieping?.volgorde ?? null)} placeholder="0" />
        </Veld>
      </Veldenrij>
      <Veldenrij kolommen={3}>
        <Veld naam="Vloerpeil (m)" voor={`${voorvoegsel}-peil`}>
          <Input id={`${voorvoegsel}-peil`} name="vloerpeil_m" inputMode="decimal" defaultValue={veld(verdieping?.vloerpeil_m ?? null)} placeholder="0,00" />
        </Veld>
        <Veld naam="Verdiepingshoogte (m)" voor={`${voorvoegsel}-hoogte`}>
          <Input
            id={`${voorvoegsel}-hoogte`}
            name="verdiepingshoogte_m"
            inputMode="decimal"
            defaultValue={veld(verdieping?.verdiepingshoogte_m ?? null)}
            placeholder="2,95"
          />
        </Veld>
        <Veld naam="Plafondhoogte (m)" voor={`${voorvoegsel}-plafond`}>
          <Input id={`${voorvoegsel}-plafond`} name="plafondhoogte_m" inputMode="decimal" defaultValue={veld(verdieping?.plafondhoogte_m ?? null)} placeholder="2,60" />
        </Veld>
      </Veldenrij>
    </>
  );
}

function Gebouwbeheer({ huisId, gebouw, leeg }: { huisId: number; gebouw: Gebouw; leeg: boolean }) {
  return (
    <Klapkaart kop={<strong>{gebouw.naam} wijzigen</strong>}>
      <form action={wijzigGebouwActie.bind(null, huisId)} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={gebouw.id} />
        <Veldenrij>
          <Veld naam="Naam van het gebouw" voor={`g${gebouw.id}-naam`}>
            <Input id={`g${gebouw.id}-naam`} name="naam" defaultValue={gebouw.naam} maxLength={60} required />
          </Veld>
          <Veld naam="Volgorde" voor={`g${gebouw.id}-volgorde`}>
            <Input id={`g${gebouw.id}-volgorde`} name="volgorde" inputMode="numeric" defaultValue={veld(gebouw.volgorde)} />
          </Veld>
        </Veldenrij>
        <Knoppenrij>
          <Button type="submit">Bewaren</Button>
          {leeg ? (
            <Bevestigknop vraag={`${gebouw.naam} verwijderen?`} formAction={verwijderGebouwActie.bind(null, huisId)}>
              Gebouw verwijderen
            </Bevestigknop>
          ) : null}
        </Knoppenrij>
      </form>
    </Klapkaart>
  );
}

export default async function Verdiepingenpagina({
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
  let verdiepingen: Verdieping[];
  let gebouwen: Gebouw[];
  try {
    [verdiepingen, gebouwen] = await Promise.all([lijstVerdiepingen(huis.id), lijstGebouwen(huis.id)]);
  } catch (fout) {
    return (
      <Pagina>
        <Paginakop titel="Verdiepingen" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  return (
    <Pagina>
      <Paginakop
        titel="Verdiepingen"
        onder={
          <span>
            Elk grondplan hoort bij een verdieping, en elke verdieping bij een gebouw: de woning, een
            bijgebouw. Het peil is de hoogte van de afgewerkte vloer tegenover het nulpunt van de
            architect; de hoogtes dienen later voor het 3D-model. Het dossier inlezen bij{" "}
            <a href={huispad(huis.id, "/plannen")} className={tekstlink}>
              Plannen
            </a>{" "}
            vult ze in uit de plannen.
          </span>
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      <datalist id={GEBOUWLIJST}>
        {gebouwen.map((gebouw) => (
          <option key={gebouw.id} value={gebouw.naam} />
        ))}
      </datalist>

      {gebouwen.map((gebouw) => {
        const eigen = verdiepingen.filter((verdieping) => verdieping.gebouw_id === gebouw.id);
        return (
          <section key={gebouw.id} aria-label={gebouw.naam} className="flex flex-col gap-3">
            <Tussenkop>{gebouw.naam}</Tussenkop>
            {eigen.length === 0 ? (
              <Paneel>
                <Leeg>Nog geen verdiepingen in {gebouw.naam.toLowerCase()}.</Leeg>
              </Paneel>
            ) : (
              eigen.map((verdieping) => (
                <Paneel key={verdieping.id}>
                  <form action={wijzigVerdiepingActie.bind(null, huis.id)} className="flex flex-col gap-3">
                    <input type="hidden" name="id" value={verdieping.id} />
                    <Velden verdieping={verdieping} gebouw={gebouw.naam} voorvoegsel={`v${verdieping.id}`} />
                    <Knoppenrij>
                      <Button type="submit">Bewaren</Button>
                      <Bevestigknop
                        vraag={`${verdieping.naam} verwijderen? De ruimtes van deze verdieping verdwijnen mee.`}
                        formAction={verwijderVerdiepingActie.bind(null, huis.id)}
                      >
                        Verwijderen
                      </Bevestigknop>
                    </Knoppenrij>
                  </form>
                </Paneel>
              ))
            )}
            <Gebouwbeheer huisId={huis.id} gebouw={gebouw} leeg={eigen.length === 0} />
          </section>
        );
      })}

      <Paneel titel="Verdieping toevoegen">
        <form action={voegVerdiepingToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Velden gebouw={gebouwen[0]?.naam ?? "Woning"} voorvoegsel="nieuw" />
          <Hulp>Een nieuwe naam bij Gebouw maakt dat gebouw aan, bv. Bijgebouw.</Hulp>
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>
    </Pagina>
  );
}
