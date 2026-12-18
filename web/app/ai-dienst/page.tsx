import type { Metadata } from "next";

import { GeenToegang } from "@/components/geen-toegang";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import { MAX_ASSISTENTNAAM, noem } from "@/lib/gezin/assistent";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { lijstInstellingen, lijstVerbruik } from "@/lib/gezin/ai/opslag";
import {
  DIENSTEN,
  INSPANNINGEN,
  INSPANNINGNAMEN,
  WERKNAMEN,
  WERKUITLEG,
  dollar,
  duurTekst,
  isWerk,
  keuzeVan,
  perDag,
  perModelEnWerk,
  totaal,
  zoekModel,
} from "@/lib/gezin/ai/soorten";
import { kluisstand } from "@/lib/gezin/kluis";
import { KLUIS_CLAUDE, MAX_SLEUTEL, bronVanSleutel } from "@/lib/gezin/kluisregels";
import { magAiDienstBeheren } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { bewaarAiInstellingenActie, bewaarAiSleutelActie, bewaarAssistentnaamActie, testAiActie, wisAiSleutelActie } from "./acties";

export const dynamic = "force-dynamic";
// Een test wacht op het antwoord van de dienst; dat mag even duren.
export const maxDuration = 60;
export const metadata: Metadata = { title: "AI-dienst" };

const DAGEN = 30;

function dagenTerug(dag: string, aantal: number): string {
  const datum = new Date(`${dag}T12:00:00Z`);
  datum.setUTCDate(datum.getUTCDate() - aantal);
  return datum.toISOString().slice(0, 10);
}

function getal(waarde: number): string {
  return waarde.toLocaleString("nl-BE");
}

export default async function AiDienstpagina({
  searchParams,
}: {
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const ik = await vereistGebruiker();
  if (!magAiDienstBeheren(ik)) return <GeenToegang wat="De AI-dienst" />;

  const { melding, soort } = await searchParams;
  const hub = await leesHub();
  const [instellingen, verbruik] = await Promise.all([lijstInstellingen(), lijstVerbruik(dagenTerug(vandaag(), DAGEN - 1))]);
  const som = totaal(verbruik);
  const regels = perModelEnWerk(verbruik);
  const dagen = perDag(verbruik);
  // Vandaag is er één dienst; haar sleutel zit in de kluis of in de omgeving.
  const kluis = await kluisstand(KLUIS_CLAUDE);
  const bron = bronVanSleutel(kluis.aanwezig, kluis.leesbaar, Boolean(process.env.ANTHROPIC_API_KEY?.trim()));
  const aanwezig = bron === "app" || bron === "omgeving";

  return (
    <>
      <h1>AI-dienst</h1>
      <p className="inleiding">Welk model het denkwerk van Gezin doet, of het werkt, en wat het kost.</p>

      {melding ? <div className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</div> : null}

      <div className="tegels">
        {DIENSTEN.map((dienst) => (
          <div key={dienst.id} className="tegel">
            <div className="label">Sleutel {dienst.naam}</div>
            <div className="waarde">{aanwezig ? "Ingesteld" : bron === "onleesbaar" ? "Onleesbaar" : "Ontbreekt"}</div>
            <div className="bij">{bron === "app" ? `in de app, eindigt op ${kluis.zichtbaar}` : bron === "omgeving" ? "een geheim bij Vercel" : "geef hem hieronder in"}</div>
          </div>
        ))}
        <div className="tegel">
          <div className="label">Kost</div>
          <div className="waarde">{dollar(som.kost)}</div>
          <div className="bij">laatste {DAGEN} dagen</div>
        </div>
        <div className="tegel">
          <div className="label">Oproepen</div>
          <div className="waarde">{getal(som.oproepen)}</div>
          <div className="bij">waarvan mislukt: {getal(som.mislukt)}</div>
        </div>
      </div>

      {!aanwezig ? (
        <div className="melding fout">
          {bron === "onleesbaar"
            ? "De bewaarde sleutel is niet meer te lezen (AUTH_SECRET is gewijzigd). Geef hem hieronder opnieuw in."
            : "Zonder sleutel doet Gezin geen denkwerk. Maak een sleutel bij de AI-dienst en geef hem hieronder in."}
        </div>
      ) : null}

      <section className="kaart" aria-labelledby="naam-titel">
        <h2 id="naam-titel" style={{ marginTop: 0 }}>
          De naam van de assistent
        </h2>
        <p className="hulp">
          Nu: <strong>{hub.naam ?? "de hub"}</strong>. Met een eigen naam heet hij overal zo, en spreek je hem in het gesprek zo aan: “{hub.naam ?? "Bert"}, wat eten we vanavond?”. Kies één woord dat jullie
          anders niet gebruiken, en niet de naam van iemand van het gezin. Leeg laten zet hem terug op “de hub”.
        </p>
        <form action={bewaarAssistentnaamActie} className="veldenrij">
          <div>
            <label htmlFor="assistentnaam">Naam</label>
            <input id="assistentnaam" name="naam" defaultValue={hub.naam ?? ""} maxLength={MAX_ASSISTENTNAAM} autoComplete="off" placeholder="bijvoorbeeld Bert" />
          </div>
          <button type="submit">Bewaren</button>
        </form>
      </section>

      <section className="kaart" aria-labelledby="sleutel-titel">
        <h2 id="sleutel-titel" style={{ marginTop: 0 }}>
          De sleutel
        </h2>
        <form action={bewaarAiSleutelActie}>
          <label htmlFor="sleutel">{bron === "app" ? `Een nieuwe sleutel (de huidige eindigt op ${kluis.zichtbaar})` : "De sleutel van Claude (Anthropic)"}</label>
          <input id="sleutel" name="sleutel" type="password" autoComplete="off" spellCheck={false} maxLength={MAX_SLEUTEL} placeholder="sk-ant-…" required />
          <div className="knoppenrij">
            <button type="submit">{bron === "app" ? "Vervangen" : "Bewaren"}</button>
          </div>
        </form>
        <p className="hulp" style={{ margin: "0.75rem 0 0" }}>
          De sleutel gaat versleuteld de databank in; de sleutel om hem te lezen staat enkel bij Vercel. Na het bewaren zie je alleen nog de laatste vier tekens.
          {bron === "omgeving" ? " Nu geldt het geheim bij Vercel; wat je hier ingeeft, gaat voor." : ""}
          {bron === "app" && process.env.ANTHROPIC_API_KEY?.trim() ? " Er staat ook een geheim bij Vercel; dat geldt weer als je deze wist." : ""}
        </p>
        {kluis.aanwezig ? (
          <form action={wisAiSleutelActie} className="knoppenrij" style={{ marginTop: "0.75rem" }}>
            <button type="submit" className="stil klein gevaar">
              Sleutel uit de app wissen
            </button>
          </form>
        ) : null}
      </section>

      <form action={bewaarAiInstellingenActie} className="kaart">
        <h2 style={{ marginTop: 0 }}>Per soort werk</h2>
        <div className="tabel-omhulsel">
          <table>
            <thead>
              <tr>
                <th>Werk</th>
                <th>Model</th>
                <th>Inspanning</th>
                <th>Test</th>
              </tr>
            </thead>
            <tbody>
              {instellingen.map((instelling) => (
                <tr key={instelling.werk}>
                  <td data-label="Werk">
                    <strong>{WERKNAMEN[instelling.werk]}</strong>
                    <div className="hulp">{noem(WERKUITLEG[instelling.werk], hub)}</div>
                  </td>
                  <td data-label="Model">
                    <select name={`model-${instelling.werk}`} defaultValue={keuzeVan(instelling)} aria-label={`Model voor ${WERKNAMEN[instelling.werk].toLowerCase()}`}>
                      {DIENSTEN.map((dienst) => (
                        <optgroup key={dienst.id} label={dienst.naam}>
                          {dienst.modellen.map((model) => (
                            <option key={model.id} value={keuzeVan({ dienst: dienst.id, model: model.id })}>
                              {model.naam} · $ {getal(model.prijsIn)} / $ {getal(model.prijsUit)}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </td>
                  <td data-label="Inspanning">
                    <select
                      name={`inspanning-${instelling.werk}`}
                      defaultValue={instelling.inspanning}
                      aria-label={`Inspanning voor ${WERKNAMEN[instelling.werk].toLowerCase()}`}
                    >
                      {INSPANNINGEN.map((inspanning) => (
                        <option key={inspanning} value={inspanning}>
                          {INSPANNINGNAMEN[inspanning]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td data-label="Test">
                    <button
                      type="submit"
                      className="stil"
                      // De soort werk reist mee met de actie zelf: de naam van een knop met een eigen actie is van React.
                      formAction={testAiActie.bind(null, instelling.werk)}
                      disabled={!aanwezig}
                    >
                      Test
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hulp" style={{ margin: "0.75rem 0" }}>
          De prijs is in dollar per miljoen tokens: wat erin gaat / wat eruit komt. Een test stelt één korte vraag met de bewaarde keuze en telt mee in het
          verbruik. Voor Opus en Sonnet staat de uitwijk van Anthropic aan: weigert het model een vraag, dan antwoordt een ander model van Anthropic.
        </p>
        <div className="knoppenrij">
          <button type="submit">Bewaren</button>
        </div>
      </form>

      <h2>Verbruik per model en werk</h2>
      {regels.length === 0 ? (
        <div className="kaart">
          <p className="leeg">Nog geen oproepen in de laatste {DAGEN} dagen.</p>
        </div>
      ) : (
        <div className="tabel-omhulsel">
          <table>
            <thead>
              <tr>
                <th>Model</th>
                <th>Werk</th>
                <th>Oproepen</th>
                <th>Mislukt</th>
                <th>Tokens in / uit</th>
                <th>Gemiddelde duur</th>
                <th>Kost</th>
              </tr>
            </thead>
            <tbody>
              {regels.map((regel) => (
                <tr key={`${regel.dienst}|${regel.model}|${regel.werk}`}>
                  <td data-label="Model">{zoekModel(regel.dienst, regel.model)?.naam ?? regel.model}</td>
                  <td data-label="Werk">{isWerk(regel.werk) ? WERKNAMEN[regel.werk] : regel.werk}</td>
                  <td data-label="Oproepen">{getal(regel.oproepen)}</td>
                  <td data-label="Mislukt">{getal(regel.mislukt)}</td>
                  <td data-label="Tokens in / uit">
                    {getal(regel.tokensIn)} / {getal(regel.tokensUit)}
                  </td>
                  <td data-label="Gemiddelde duur">{duurTekst(regel.duur)}</td>
                  <td data-label="Kost">{dollar(regel.kost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dagen.length > 0 ? (
        <>
          <h2>Verbruik per dag</h2>
          <div className="tabel-omhulsel">
            <table>
              <thead>
                <tr>
                  <th>Dag</th>
                  <th>Oproepen</th>
                  <th>Mislukt</th>
                  <th>Kost</th>
                </tr>
              </thead>
              <tbody>
                {dagen.map((dag) => (
                  <tr key={dag.dag}>
                    <td data-label="Dag">{dagTekst(dag.dag)}</td>
                    <td data-label="Oproepen">{getal(dag.oproepen)}</td>
                    <td data-label="Mislukt">{getal(dag.mislukt)}</td>
                    <td data-label="Kost">{dollar(dag.kost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </>
  );
}
