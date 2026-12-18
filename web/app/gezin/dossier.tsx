import type { Dossiersoort } from "@/lib/gezin/dossier";
import { leesDossierstand } from "@/lib/gezin/dossier-opslag";

import { schrijfDossierActie, wisDossierActie } from "./dossier-acties";
import { leesHub } from "@/lib/gezin/assistent-opslag";

const moment = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }).format(new Date(tijd));

/**
 * Het dossier over één ding of één taak: een samenvatting die de hub op vraag
 * schrijft, voor wie kijkt. Het is een weergave: de kaarten blijven de bron.
 */
export async function Dossierblok({ kijker, soort, id }: { kijker: string; soort: Dossiersoort; id: string }) {
  const hub = await leesHub();
  const stand = await leesDossierstand(kijker, soort, id);
  const velden = (
    <>
      <input type="hidden" name="soort" value={soort} />
      <input type="hidden" name="id" value={id} />
    </>
  );
  return (
    <section className="kaart" id="dossier" aria-labelledby="dossier-kop">
      <h2 id="dossier-kop">Dossier</h2>
      {stand.dossier ? (
        <>
          {stand.dossier.alineas.map((alinea, index) => (
            <p key={index}>{alinea}</p>
          ))}
          <p className="hulp">
            Geschreven door de AI-dienst op {moment(stand.dossier.geschreven_op)}, uit {stand.kaarten === 1 ? "1 kaart" : `${stand.kaarten} kaarten`} die jij mag zien. Enkel voor jou. Het is een samenvatting: de kaarten
            hieronder zijn wat {hub.de} echt weet.
          </p>
          <div className="knoppenrij">
            <form action={schrijfDossierActie}>
              {velden}
              <button type="submit" className="stil klein">
                Opnieuw schrijven
              </button>
            </form>
            <form action={wisDossierActie}>
              {velden}
              <button type="submit" className="stil klein gevaar">
                Dossier wissen
              </button>
            </form>
          </div>
        </>
      ) : (
        <>
          {stand.verouderd ? <p className="melding let-op">De kaarten zijn gewijzigd sinds het dossier geschreven werd. Het oude dossier is weggehaald.</p> : null}
          {stand.kaarten === 0 ? (
            <p className="leeg">{hub.De} weet hier nog niets over.</p>
          ) : !stand.kan ? (
            <p className="leeg">De AI-dienst heeft nog geen sleutel: een dossier schrijven kan nu niet.</p>
          ) : (
            <>
              <p className="hulp">
                Laat {hub.de} in een paar alinea’s samenvatten wat ze hierover weet: wat speelt, wat vaststaat en wat voorbij is. De AI-dienst krijgt daarvoor {stand.kaarten === 1 ? "de ene kaart" : `de ${stand.kaarten} kaarten`}{" "}
                die jij mag zien.
              </p>
              <form action={schrijfDossierActie} className="knoppenrij">
                {velden}
                <button type="submit">Schrijf het dossier</button>
              </form>
            </>
          )}
        </>
      )}
    </section>
  );
}
