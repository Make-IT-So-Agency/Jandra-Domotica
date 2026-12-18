import Link from "next/link";

import { heeftDrager } from "@/lib/gezin/aanpassen";
import type { Persoon } from "@/lib/gezin/afspraak";
import { GEHEUGEN, draagtTekst, leesLinks, type Kaart } from "@/lib/gezin/geheugen";

import { zetDragerActie } from "./kaart-acties";

/**
 * De kop van een kaart, overal dezelfde: de titel als link naar de kaart, één
 * regel eronder, en de knoppen naar buiten (een bericht bij Gimme, een
 * document). In het gesprek, in "Open voor jou" en op Vandaag.
 *
 * Met `wie` staat er ook wie het draagt, als een knop: tik en kies iemand
 * anders, zonder formulier.
 */
export function Kaartkop({ kaart, onder, wie }: { kaart: Kaart; onder: string; wie?: { personen: Persoon[]; naar: "stroom" | "vandaag" } }) {
  const links = leesLinks(kaart.kenmerken);
  const kiesbaar = wie && heeftDrager(kaart.soort) && !kaart.opgevolgd_door;
  const nu = kaart.draagt_soort === "samen" ? "samen" : kaart.draagt_soort === "persoon" ? (kaart.draagt_persoon_id ?? "") : "";
  return (
    <>
      <Link href={`${GEHEUGEN}/kaart/${kaart.id}`}>
        <strong>{kaart.titel}</strong>
      </Link>
      {onder ? <span className="hulp">{onder}</span> : null}
      {kiesbaar ? (
        <details className="wiekeuze">
          <summary aria-label={`Wie draagt ${kaart.titel}: ${draagtTekst(kaart, wie.personen) || "niemand"}. Tik om te wijzigen`}>{draagtTekst(kaart, wie.personen) || "Wie neemt dit?"}</summary>
          <div className="keuzeknoppen">
            {[...wie.personen.filter((persoon) => persoon.soort === "volwassene").map((persoon) => ({ waarde: persoon.id, naam: persoon.naam })), { waarde: "samen", naam: "Samen" }, { waarde: "", naam: "Niemand" }]
              .filter((keuze) => keuze.waarde !== nu)
              .map((keuze) => (
                <form action={zetDragerActie} key={keuze.waarde || "niemand"}>
                  <input type="hidden" name="kaart" value={kaart.id} />
                  <input type="hidden" name="draagt" value={keuze.waarde} />
                  <input type="hidden" name="naar" value={wie.naar} />
                  <button type="submit" className="stil klein">
                    {keuze.naam}
                  </button>
                </form>
              ))}
          </div>
        </details>
      ) : null}
      {links.length > 0 ? (
        <span className="kaartlinks">
          {links.map((link) => (
            <a key={link.url} className="knop stil klein" href={link.url} target="_blank" rel="noopener noreferrer">
              Open: {link.tekst}
            </a>
          ))}
        </span>
      ) : null}
    </>
  );
}
