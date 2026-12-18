import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding } from "@/components/jandra/melding";
import { Hulp, Leeg, Pagina, Paginakop, Paneel, Tegel, Tegels } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { kasplanning, poststanden } from "@/lib/bouw/geld";
import { laadGeld, type Geldgegevens } from "@/lib/bouw/geld-laden";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { maandnaam, vandaag } from "@/lib/bouw/kalender";
import { euroRond } from "@/lib/bouw/keuzes";
import { huispad } from "@/lib/bouw/paden";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { Geen } from "../factuurlabel";
import { Geldmenu } from "../geldmenu";
import { tekstlink } from "../opmaak";
import { Kasgrafiek } from "./kasgrafiek";

export const dynamic = "force-dynamic";

const maandTekst = (maand: string) => `${maandnaam(`${maand}-01`)} ${maand.slice(0, 4)}`;

export default async function Kasplanningpagina({ params }: { params: Promise<{ huis: string }> }) {
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  let g: Geldgegevens;
  try {
    g = await laadGeld(huis);
  } catch (fout) {
    return (
      <Pagina>
        <Paginakop titel="Kasplanning" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  const nu = vandaag();
  const standen = poststanden(g.posten, g.offertes, g.meerwerken, g.facturen);
  const { maanden, ongepland } = kasplanning(standen, g.facturen, g.planning, nu, g.eigenInbreng);
  const zonderTaak = standen.filter(
    (stand) => stand.nogTeFactureren > 0 && !g.planning.some((item) => item.id === stand.post.planning_id),
  );
  const totaal = maanden.at(-1)?.cumulatief ?? 0;
  const nodig = totaal + ongepland;
  const middelen = (g.krediet ?? 0) + (g.eigenInbreng ?? 0);
  const kredietVol = g.krediet !== null ? maanden.find((maand) => maand.cumulatief - (g.eigenInbreng ?? 0) > g.krediet!) : undefined;

  return (
    <Pagina breed>
      <Paginakop
        titel="Kasplanning"
        onder="Wanneer het geld nodig is: per maand wat betaald is, wat vervalt, en wat volgens de planning nog komt. Wat nog gefactureerd moet worden, spreidt de app over de maanden van de taak van de post."
      />

      <Geldmenu huisId={huis.id} actief="kasplanning" />

      {maanden.length === 0 ? (
        <Paneel>
          <div className="flex flex-col gap-2">
            <Leeg>Nog niets te plannen.</Leeg>
            <Hulp>
              Vul bij{" "}
              <Link href={huispad(huis.id, "/geld")} className={tekstlink}>
                de posten
              </Link>{" "}
              een raming in en koppel elke post aan een taak in de{" "}
              <Link href={huispad(huis.id, "/planning")} className={tekstlink}>
                planning
              </Link>
              . Facturen komen er vanzelf bij.
            </Hulp>
          </div>
        </Paneel>
      ) : (
        <>
          <Tegels kolommen={3}>
            <Tegel naam="Nog nodig" waarde={euroRond(nodig - maanden.reduce((som, maand) => som + maand.betaald, 0))}>
              <span>te betalen en gepland</span>
            </Tegel>
            <Tegel naam="Alles samen" waarde={euroRond(nodig)}>
              <span>
                {middelen > 0
                  ? nodig > middelen
                    ? `${euroRond(nodig - middelen)} meer dan krediet en eigen inbreng`
                    : `binnen krediet en eigen inbreng (${euroRond(middelen)})`
                  : "krediet en eigen inbreng nog niet ingevuld"}
              </span>
            </Tegel>
            <Tegel naam="Zonder datum" waarde={euroRond(ongepland)}>
              <span>{zonderTaak.length === 1 ? "1 post zonder taak" : `${zonderTaak.length} posten zonder taak`}</span>
            </Tegel>
          </Tegels>

          {kredietVol ? <Melding soort="let-op">Volgens deze planning is het krediet op in {maandTekst(kredietVol.maand)}.</Melding> : null}

          {/* De grafiek heeft haar eigen opmaak: daarbinnen geldt de oude stijl. */}
          <div className="oud min-w-0">
            <Kasgrafiek maanden={maanden} vandaag={nu} />
          </div>

          <Paneel>
            <Tabel>
              <Tabelkop>
                <Rij>
                  <Kopcel>Maand</Kopcel>
                  <Kopcel getal>Betaald</Kopcel>
                  <Kopcel getal>Te betalen</Kopcel>
                  <Kopcel getal>Gepland</Kopcel>
                  <Kopcel getal>Samen tot dan</Kopcel>
                  <Kopcel getal>Uit het krediet</Kopcel>
                </Rij>
              </Tabelkop>
              <Tabelromp>
                {maanden.map((maand) => (
                  <Rij key={maand.maand} className={maand.maand === nu.slice(0, 7) ? "font-semibold" : undefined}>
                    <Cel>{maandTekst(maand.maand)}</Cel>
                    <Cel getal>{maand.betaald === 0 ? <Geen /> : euroRond(maand.betaald)}</Cel>
                    <Cel getal>{maand.teBetalen === 0 ? <Geen /> : euroRond(maand.teBetalen)}</Cel>
                    <Cel getal>{maand.gepland === 0 ? <Geen /> : euroRond(maand.gepland)}</Cel>
                    <Cel getal>{euroRond(maand.cumulatief)}</Cel>
                    <Cel getal>{maand.uitKrediet === 0 ? <Geen /> : euroRond(maand.uitKrediet)}</Cel>
                  </Rij>
                ))}
              </Tabelromp>
            </Tabel>
            <Hulp className="mt-3">
              Uit het krediet: wat overblijft als eerst de eigen inbreng opgaat
              {g.eigenInbreng === null ? (
                <>
                  {" "}
                  (nog niet ingevuld bij{" "}
                  <Link href={huispad(huis.id, "/geld#financiering")} className={tekstlink}>
                    Financiering
                  </Link>
                  )
                </>
              ) : (
                ` (${euroRond(g.eigenInbreng)})`
              )}
              . Een vervallen factuur die nog open staat, telt bij deze maand.
            </Hulp>
          </Paneel>
        </>
      )}

      {zonderTaak.length > 0 ? (
        <Paneel titel="Posten zonder taak in de planning" uitleg="Daarvan weet de app niet wanneer het geld nodig is. Koppel ze aan een taak.">
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            {zonderTaak.map((stand) => (
              <li key={stand.post.id}>
                <Link href={huispad(huis.id, `/geld/${stand.post.id}`)} className={tekstlink}>
                  {stand.post.naam}
                </Link>
                : nog {euroRond(stand.nogTeFactureren)}
              </li>
            ))}
          </ul>
        </Paneel>
      ) : null}
    </Pagina>
  );
}
