import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { GeenToegang } from "@/components/geen-toegang";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import { GEHEUGEN, magSamenvoegen, ondertitel, verbandGeldt } from "@/lib/gezin/geheugen";
import { lijstDingen, lijstKaarten, opgeganeDingen, priveKaarten, verbandenVan, zoekDing } from "@/lib/gezin/geheugen-opslag";
import { lijstPersonen } from "@/lib/gezin/opslag";
import { gezinslid } from "@/lib/toegang";

import {
  bewaarDingActie,
  maakLosActie,
  voegBijnaamToeActie,
  voegSamenActie,
  voegVerbandToeActie,
  wisBijnaamActie,
  wisDingActie,
  wisVerbandActie,
} from "../../acties";

import { Dossierblok } from "../../../dossier";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ding" };

export default async function Dingpagina({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const hub = await leesHub();
  const [{ id }, { melding, soort }] = await Promise.all([params, searchParams]);
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const ding = await zoekDing(lid.persoon.id, id);
  if (!ding) notFound();

  const dag = vandaag();
  const [personen, kaarten, alleDingen, verbanden, opgegaan, doel] = await Promise.all([
    lijstPersonen(),
    lijstKaarten(lid.persoon.id, { ding: ding.id, ookVoorbij: true }),
    lijstDingen(lid.persoon.id),
    verbandenVan(lid.persoon.id, ding.id),
    opgeganeDingen(lid.persoon.id, ding.id),
    ding.samengevoegd_met ? zoekDing(lid.persoon.id, ding.samengevoegd_met) : null,
  ]);
  const prive = await priveKaarten(kaarten);
  const anderen = alleDingen.filter((ander) => ander.id !== ding.id);
  const doelen = anderen.filter((ander) => magSamenvoegen(ding, ander) === null);

  return (
    <>
      <p className="hulp" style={{ marginBottom: 4 }}>
        <Link href={`${GEHEUGEN}?toon=dingen`}>← Dingen</Link>
      </p>
      <h1>{ding.naam}</h1>
      <p className="inleiding">
        {ding.prive ? <span className="label-vlag let-op">enkel voor jou</span> : null} ding{ding.soort ? `: ${ding.soort}` : ""}
      </p>

      {melding ? <div className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</div> : null}

      {doel ? (
        <div className="melding fout">
          Dit ding is opgegaan in <Link href={`${GEHEUGEN}/ding/${doel.id}`}>{doel.naam}</Link>: zijn kaarten tellen daar mee.
          <form action={maakLosActie} style={{ marginTop: 8 }}>
            <input type="hidden" name="id" value={ding.id} />
            <button type="submit" className="stil">
              Weer losmaken
            </button>
          </form>
        </div>
      ) : null}

      {doel ? null : <Dossierblok kijker={lid.persoon.id} soort="ding" id={ding.id} />}

      <h2>Kaarten</h2>
      {kaarten.length === 0 ? (
        <div className="kaart">
          <p className="leeg">Geen enkele kaart gaat hierover.</p>
        </div>
      ) : (
        <ul className="geheugenlijst">
          {kaarten.map((kaart) => (
            <li key={kaart.id}>
              <Link href={`${GEHEUGEN}/kaart/${kaart.id}`}>
                <strong>{kaart.titel}</strong>
                <span>
                  {ondertitel(kaart, personen, dag)}
                  {prive.has(kaart.id) ? " · enkel voor jou" : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2>Naam en bijnamen</h2>
      <div className="kaart">
        <form action={bewaarDingActie}>
          <input type="hidden" name="id" value={ding.id} />
          <div className="veldenrij">
            <div>
              <label htmlFor="naam">Naam</label>
              <input id="naam" name="naam" required maxLength={80} defaultValue={ding.naam} />
            </div>
            <div>
              <label htmlFor="soort">Soort</label>
              <input id="soort" name="soort" maxLength={40} defaultValue={ding.soort ?? ""} placeholder="kind, school, auto, dokter…" />
            </div>
            <div>
              <button type="submit">Bewaren</button>
            </div>
          </div>
        </form>
        <ul className="dingenrij">
          {ding.bijnamen.map((bijnaam) => (
            <li key={bijnaam}>
              <span>{bijnaam}</span>
              <form action={wisBijnaamActie}>
                <input type="hidden" name="id" value={ding.id} />
                <input type="hidden" name="naam" value={bijnaam} />
                <button type="submit" className="stil klein" aria-label={`Bijnaam ${bijnaam} wissen`}>
                  ×
                </button>
              </form>
            </li>
          ))}
        </ul>
        <form action={voegBijnaamToeActie} className="knoppenrij filter">
          <input type="hidden" name="id" value={ding.id} />
          <input name="naam" maxLength={80} placeholder="Een andere naam voor hetzelfde" aria-label="Bijnaam" required />
          <button type="submit" className="stil">
            Bijnaam toevoegen
          </button>
        </form>
      </div>

      <h2>Verbanden</h2>
      <div className="kaart">
        {verbanden.length === 0 ? <p className="leeg">Nog geen verband met een ander ding.</p> : null}
        <ul className="dingenrij onder-elkaar">
          {verbanden.map(({ verband, ander, richting }) => (
            <li key={verband.id} className={verbandGeldt(verband, dag) ? undefined : "gestopt"}>
              <span>
                {richting === "naar" ? (
                  <>
                    {ding.naam} is {verband.soort} <Link href={`${GEHEUGEN}/ding/${ander.id}`}>{ander.naam}</Link>
                  </>
                ) : (
                  <>
                    <Link href={`${GEHEUGEN}/ding/${ander.id}`}>{ander.naam}</Link> is {verband.soort} {ding.naam}
                  </>
                )}
                {verband.geldig_van ? ` · vanaf ${dagTekst(verband.geldig_van)}` : ""}
                {verband.geldig_tot ? ` · tot en met ${dagTekst(verband.geldig_tot)}` : ""}
              </span>
              <form action={wisVerbandActie}>
                <input type="hidden" name="id" value={ding.id} />
                <input type="hidden" name="verband" value={verband.id} />
                <button type="submit" className="stil klein" aria-label="Verband wissen">
                  ×
                </button>
              </form>
            </li>
          ))}
        </ul>
        {anderen.length > 0 ? (
          <form action={voegVerbandToeActie}>
            <input type="hidden" name="id" value={ding.id} />
            <div className="veldenrij">
              <div>
                <label htmlFor="verband">{ding.naam} is</label>
                <input id="verband" name="verband" required maxLength={60} placeholder="juf van" />
              </div>
              <div>
                <label htmlFor="naar">Van wie of wat</label>
                <select id="naar" name="naar" required defaultValue="">
                  <option value="" disabled>
                    kies een ding
                  </option>
                  {anderen.map((ander) => (
                    <option key={ander.id} value={ander.id}>
                      {ander.naam}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="geldig_van">Vanaf</label>
                <input id="geldig_van" name="geldig_van" type="date" />
              </div>
              <div>
                <label htmlFor="geldig_tot">Tot en met</label>
                <input id="geldig_tot" name="geldig_tot" type="date" />
              </div>
            </div>
            <button type="submit" className="stil">
              Verband toevoegen
            </button>
          </form>
        ) : null}
      </div>

      <h2>Samenvoegen</h2>
      <div className="kaart">
        {opgegaan.length > 0 ? (
          <ul className="dingenrij onder-elkaar">
            {opgegaan.map((deel) => (
              <li key={deel.id}>
                <span>{deel.naam} is hierin opgegaan</span>
                <form action={maakLosActie}>
                  <input type="hidden" name="id" value={deel.id} />
                  <button type="submit" className="stil klein">
                    Losmaken
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : null}
        {ding.samengevoegd_met ? (
          <p className="leeg">Dit ding is zelf al samengevoegd.</p>
        ) : doelen.length === 0 ? (
          <p className="leeg">Er is geen ander ding waarin dit kan opgaan.</p>
        ) : (
          <form action={voegSamenActie} className="knoppenrij filter">
            <input type="hidden" name="id" value={ding.id} />
            <select name="doel" required defaultValue="" aria-label="Het ding waarin dit opgaat">
              <option value="" disabled>
                {ding.naam} is hetzelfde als…
              </option>
              {doelen.map((ander) => (
                <option key={ander.id} value={ander.id}>
                  {ander.naam}
                </option>
              ))}
            </select>
            <button type="submit" className="stil">
              Samenvoegen
            </button>
            <span className="hulp">De kaarten tellen dan bij het andere ding. Je kan het altijd terugdraaien.</span>
          </form>
        )}
      </div>

      <h2>Wissen</h2>
      <form action={wisDingActie} className="kaart">
        <input type="hidden" name="id" value={ding.id} />
        <p className="hulp" style={{ marginTop: 0 }}>
          Een ding wissen kan enkel als er geen kaart meer over gaat. De kaarten zelf wis je op hun eigen pagina.
        </p>
        <button type="submit" className="gevaar">
          Ding wissen
        </button>
      </form>
    </>
  );
}
