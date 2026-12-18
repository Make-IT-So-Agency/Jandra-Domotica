import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { GeenToegang } from "@/components/geen-toegang";
import {
  FASEN,
  FASENAMEN,
  FASEUITLEG,
  GEZIN,
  HOE_VAAK,
  HOE_VAAK_NAMEN,
  NVT,
  SAMEN,
  dagTekst,
  dragerOp,
  dragernaam,
  gepland,
  geschiedenis,
  keuzewaarde,
  perDomein,
  vandaag,
} from "@/lib/gezin/afspraak";
import { lijstDragers, lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { gezinslid } from "@/lib/toegang";

import { bewaarDragersActie, bewaarTaakActie } from "../acties";

import { Dossierblok } from "../../dossier";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Taak" };

export default async function Taakpagina({
  params,
  searchParams,
}: {
  params: Promise<{ taak: string }>;
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const hub = await leesHub();
  const [{ taak: taakId }, { melding, soort }] = await Promise.all([params, searchParams]);
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const [personen, taken] = await Promise.all([lijstPersonen(), lijstTaken()]);
  const taak = taken.find((kandidaat) => kandidaat.id === taakId);
  if (!taak) notFound();

  const rijen = await lijstDragers(taak.id);
  const dag = vandaag();
  const volwassenen = personen.filter((persoon) => persoon.soort === "volwassene");
  const domeinen = perDomein(taken).map((domein) => domein.naam);
  const regels = geschiedenis(rijen, taak.id, personen);

  return (
    <>
      <p className="hulp" style={{ marginBottom: 4 }}>
        <Link href={`${GEZIN}/afspraak`}>← Afspraak</Link>
      </p>
      <h1>{taak.naam}</h1>
      <p className="inleiding">
        {taak.domein}
        {taak.actief ? "" : " · niet meer actief"}
      </p>

      {melding ? <div className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</div> : null}

      <h2>Wie draagt wat</h2>
      <form action={bewaarDragersActie} className="kaart">
        <input type="hidden" name="id" value={taak.id} />
        <div className="fasenrij">
          {FASEN.map((fase) => {
            const nu = dragerOp(rijen, taak.id, fase, dag);
            const straks = gepland(rijen, taak.id, fase, dag);
            // Ligt er al een wijziging vast, dan is dat de laatste stand: daar bouw je op verder.
            const stand = keuzewaarde(straks ?? nu);
            return (
              <div key={fase}>
                <label htmlFor={`fase-${fase}`}>
                  {fase}. {FASENAMEN[fase]}
                </label>
                <input type="hidden" name={`was-${fase}`} value={stand} />
                <select id={`fase-${fase}`} name={`fase-${fase}`} defaultValue={stand}>
                  {stand === "" ? <option value="">— nog niet gekozen —</option> : null}
                  {volwassenen.map((persoon) => (
                    <option key={persoon.id} value={persoon.id}>
                      {persoon.naam}
                    </option>
                  ))}
                  <option value={SAMEN}>Samen</option>
                  <option value={NVT}>N.v.t.</option>
                </select>
                <p className="hulp">
                  {straks
                    ? `nu ${dragernaam(nu, personen)}, vanaf ${dagTekst(straks.geldig_van)} ${dragernaam(straks, personen)}`
                    : FASEUITLEG[fase]}
                </p>
              </div>
            );
          })}
        </div>
        <div className="veld-smal">
          <label htmlFor="vanaf">Vanaf</label>
          <input id="vanaf" name="vanaf" type="date" defaultValue={dag} required />
          <p className="hulp">De oude drager blijft bewaard tot de dag ervoor.</p>
        </div>
        <button type="submit">Bewaren</button>
      </form>

      <h2>De taak</h2>
      <form action={bewaarTaakActie} className="kaart">
        <input type="hidden" name="id" value={taak.id} />
        <div className="veldenrij">
          <div>
            <label htmlFor="naam">Naam</label>
            <input id="naam" name="naam" required maxLength={80} defaultValue={taak.naam} />
          </div>
          <div>
            <label htmlFor="domein">Domein</label>
            <input id="domein" name="domein" required maxLength={60} list="domeinen" defaultValue={taak.domein} />
            <datalist id="domeinen">
              {domeinen.map((domein) => (
                <option key={domein} value={domein} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor="actief">Stand</label>
            <select id="actief" name="actief" defaultValue={taak.actief ? "ja" : "nee"}>
              <option value="ja">Actief</option>
              <option value="nee">Niet meer actief</option>
            </select>
          </div>
        </div>
        <div style={{ marginBottom: 14 }}>
          <label htmlFor="hoe_vaak">Hoe vaak komt dit werk terug</label>
          <select id="hoe_vaak" name="hoe_vaak" defaultValue={taak.hoe_vaak ?? ""}>
            <option value="">niet ingedeeld</option>
            {HOE_VAAK.map((soort) => (
              <option key={soort} value={soort}>
                {HOE_VAAK_NAMEN[soort]}
              </option>
            ))}
          </select>
          <p className="hulp">Voor de last per soort taak op de pagina Afspraak: wat elke dag terugkomt, weegt anders dan wat één keer per jaar speelt.</p>
        </div>
        <div style={{ marginBottom: 14 }}>
          <label htmlFor="af_is">Af is</label>
          <textarea id="af_is" name="af_is" maxLength={500} defaultValue={taak.af_is ?? ""} placeholder="Wat is een goed resultaat voor deze taak?" />
          <p className="hulp">In jullie eigen woorden. Zo weet wie uitvoert wat de ander verwacht.</p>
        </div>
        <button type="submit">Bewaren</button>
      </form>

      <Dossierblok kijker={lid.persoon.id} soort="taak" id={taak.id} />

      <h2>Geschiedenis</h2>
      {regels.length === 0 ? (
        <p className="hulp">Er is nog niets gewijzigd aan deze taak.</p>
      ) : (
        <div className="tabel-omhulsel">
          <table>
            <thead>
              <tr>
                <th>Vanaf</th>
                <th>Fase</th>
                <th>Van</th>
                <th>Naar</th>
                <th>Door</th>
              </tr>
            </thead>
            <tbody>
              {regels.map((regel) => (
                <tr key={`${regel.fase}-${regel.vanaf}`}>
                  <td data-label="Vanaf">{dagTekst(regel.vanaf)}</td>
                  <td data-label="Fase">{FASENAMEN[regel.fase]}</td>
                  <td data-label="Van">{regel.van}</td>
                  <td data-label="Naar">{regel.naar}</td>
                  <td data-label="Door">{regel.door ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
