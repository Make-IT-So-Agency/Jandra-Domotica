import { Melding } from "@/components/jandra/melding";
import { Paneel } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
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
  const hulp = "text-sm text-muted-foreground";
  return (
    <div id="dossier">
      <Paneel titel="Dossier" id="dossier-kop">
        {stand.dossier ? (
          <div className="flex flex-col gap-3">
            {stand.dossier.alineas.map((alinea, index) => (
              <p key={index} className="text-[0.95rem] leading-relaxed">
                {alinea}
              </p>
            ))}
            <p className="text-xs text-muted-foreground">
              Geschreven door de AI-dienst op {moment(stand.dossier.geschreven_op)}, uit {stand.kaarten === 1 ? "1 kaart" : `${stand.kaarten} kaarten`} die jij mag zien. Enkel voor jou. Het is een samenvatting: de kaarten hieronder zijn wat{" "}
              {hub.de} echt weet.
            </p>
            <div className="flex flex-wrap gap-2">
              <form action={schrijfDossierActie}>
                {velden}
                <Button type="submit" variant="outline" size="sm">
                  Opnieuw schrijven
                </Button>
              </form>
              <form action={wisDossierActie}>
                {velden}
                <Button type="submit" variant="destructive" size="sm">
                  Dossier wissen
                </Button>
              </form>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {stand.verouderd ? <Melding soort="let-op">De kaarten zijn gewijzigd sinds het dossier geschreven werd. Het oude dossier is weggehaald.</Melding> : null}
            {stand.kaarten === 0 ? (
              <p className={hulp}>{hub.De} weet hier nog niets over.</p>
            ) : !stand.kan ? (
              <p className={hulp}>De AI-dienst heeft nog geen sleutel: een dossier schrijven kan nu niet.</p>
            ) : (
              <>
                <p className={hulp}>
                  Laat {hub.de} in een paar alinea’s samenvatten wat ze hierover weet: wat speelt, wat vaststaat en wat voorbij is. De AI-dienst krijgt daarvoor {stand.kaarten === 1 ? "de ene kaart" : `de ${stand.kaarten} kaarten`} die jij mag zien.
                </p>
                <form action={schrijfDossierActie}>
                  {velden}
                  <Button type="submit">Schrijf het dossier</Button>
                </form>
              </>
            )}
          </div>
        )}
      </Paneel>
    </div>
  );
}
