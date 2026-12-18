import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import {
  DENKFASEN,
  FASEN,
  FASENAMEN,
  FASEUITLEG,
  GEZIN,
  HOE_VAAK_NAMEN,
  dagTekst,
  dragerOp,
  dragerkleur,
  dragernaam,
  gepland,
  lastPerSoort,
  perDomein,
  telling,
  vandaag,
  type Drager,
  type Persoon,
  type Taak,
} from "@/lib/gezin/afspraak";
import { lijstDragers, lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { gezinslid } from "@/lib/toegang";

import { voegTaakToeActie } from "./acties";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Afspraak" };

/** Eén vakje: wie de fase vandaag draagt, en wat er al vastligt voor later. */
function Vakje({ taak, fase, rijen, personen, dag }: { taak: Taak; fase: (typeof FASEN)[number]; rijen: Drager[]; personen: Persoon[]; dag: string }) {
  const nu = dragerOp(rijen, taak.id, fase, dag);
  const straks = gepland(rijen, taak.id, fase, dag);
  return (
    <td data-label={FASENAMEN[fase]}>
      {nu ? <span className={`label-vlag drager ${dragerkleur(nu, personen)}`}>{dragernaam(nu, personen)}</span> : <span className="geen">—</span>}
      {straks ? (
        <div className="hulp">
          vanaf {dagTekst(straks.geldig_van)}: {dragernaam(straks, personen)}
        </div>
      ) : null}
    </td>
  );
}

export default async function Afspraakpagina({
  searchParams,
}: {
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const hub = await leesHub();
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const [personen, alleTaken, rijen] = await Promise.all([lijstPersonen(), lijstTaken(), lijstDragers()]);
  const dag = vandaag();
  const taken = alleTaken.filter((taak) => taak.actief);
  const gestopt = alleTaken.filter((taak) => !taak.actief);
  const domeinen = perDomein(taken);
  const denkwerk = telling(taken, rijen, personen, dag);
  const uitvoeren = telling(taken, rijen, personen, dag, [5]);
  const vakjes = taken.length * DENKFASEN.length - denkwerk.nvt;
  const last = lastPerSoort(taken, rijen, personen, dag);

  return (
    <>
      <h1>Afspraak</h1>
      <p className="inleiding">
        Wie welke taak draagt, per fase. De telling gaat over de eerste vier fasen: het denkwerk dat je niet ziet.
      </p>

      {melding ? <div className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</div> : null}

      <div className="tegels telling">
        {denkwerk.perPersoon.map(({ persoon, aantal }) => (
          <div key={persoon.id} className={`tegel drager-tegel ${persoon.kleur ?? ""}`}>
            <div className="label">{persoon.naam}</div>
            <div className="waarde">{aantal}</div>
            <div className="bij">van {vakjes} vakjes</div>
            <div className="bij">voert alleen uit: {uitvoeren.perPersoon.find((rij) => rij.persoon.id === persoon.id)?.aantal ?? 0}</div>
          </div>
        ))}
        <div className="tegel drager-tegel samen">
          <div className="label">Samen</div>
          <div className="waarde">{denkwerk.samen}</div>
          <div className="bij">van {vakjes} vakjes</div>
          <div className="bij">voeren samen uit: {uitvoeren.samen}</div>
        </div>
      </div>

      {last.length > 0 ? (
        <section className="kaart" aria-labelledby="last">
          <h2 id="last">De last per soort taak</h2>
          <p className="hulp">Dezelfde telling van het denkwerk, maar per hoe vaak het werk terugkomt. Een vakje bij iets van elke dag weegt anders dan een bij iets van één keer per jaar.</p>
          <div className="tabel-omhulsel">
            <table>
              <thead>
                <tr>
                  <th scope="col">Komt terug</th>
                  <th scope="col">Taken</th>
                  {denkwerk.perPersoon.map(({ persoon }) => (
                    <th scope="col" key={persoon.id}>
                      {persoon.naam}
                    </th>
                  ))}
                  <th scope="col">Samen</th>
                </tr>
              </thead>
              <tbody>
                {last.map((regel) => (
                  <tr key={regel.soort ?? "geen"}>
                    <th scope="row">{regel.soort ? HOE_VAAK_NAMEN[regel.soort] : "Niet ingedeeld"}</th>
                    <td>{regel.taken}</td>
                    {regel.telling.perPersoon.map(({ persoon, aantal }) => (
                      <td key={persoon.id}>{aantal}</td>
                    ))}
                    <td>{regel.telling.samen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hulp">De cijfers zijn vakjes van het denkwerk (fase 1 tot 4). Hoe vaak een taak terugkomt, pas je aan op de pagina van de taak.</p>
        </section>
      ) : null}

      {domeinen.length === 0 ? (
        <div className="kaart">
          <p className="leeg">Er zijn nog geen taken. Voeg er hieronder een toe.</p>
        </div>
      ) : null}

      {domeinen.map((domein) => (
        <section key={domein.naam} aria-label={domein.naam}>
          <h2>{domein.naam}</h2>
          <div className="tabel-omhulsel afspraak">
            <table>
              <thead>
                <tr>
                  <th>Taak</th>
                  {FASEN.map((fase) => (
                    <th key={fase} title={FASEUITLEG[fase]}>
                      {fase}. {FASENAMEN[fase]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {domein.taken.map((taak) => (
                  <tr key={taak.id}>
                    <td className="taaknaam">
                      <Link href={`${GEZIN}/afspraak/${taak.id}`}>{taak.naam}</Link>
                    </td>
                    {FASEN.map((fase) => (
                      <Vakje key={fase} taak={taak} fase={fase} rijen={rijen} personen={personen} dag={dag} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      <dl className="fasen-uitleg">
        {FASEN.map((fase) => (
          <div key={fase}>
            <dt>
              {fase}. {FASENAMEN[fase]}
            </dt>
            <dd>{FASEUITLEG[fase]}</dd>
          </div>
        ))}
      </dl>

      {gestopt.length > 0 ? (
        <>
          <h2>Niet meer actief</h2>
          <ul className="gestopt">
            {gestopt.map((taak) => (
              <li key={taak.id}>
                <Link href={`${GEZIN}/afspraak/${taak.id}`}>{taak.naam}</Link> <span className="hulp">· {taak.domein}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <hr className="scheiding" />

      <h2>Een taak toevoegen</h2>
      <form action={voegTaakToeActie} className="kaart">
        <div className="veldenrij">
          <div>
            <label htmlFor="naam">Naam</label>
            <input id="naam" name="naam" required maxLength={80} placeholder="Zwemles opvolgen" />
          </div>
          <div>
            <label htmlFor="domein">Domein</label>
            <input id="domein" name="domein" required maxLength={60} list="domeinen" defaultValue={domeinen[0]?.naam ?? ""} />
            <datalist id="domeinen">
              {domeinen.map((domein) => (
                <option key={domein.naam} value={domein.naam} />
              ))}
            </datalist>
            <p className="hulp">Kies een bestaand domein, of typ een nieuw.</p>
          </div>
        </div>
        <button type="submit">Toevoegen</button>
      </form>
    </>
  );
}
