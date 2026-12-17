import Link from "next/link";

import { GEHEUGEN, leesLinks, type Kaart } from "@/lib/gezin/geheugen";

/**
 * De kop van een kaart, overal dezelfde: de titel als link naar de kaart, één
 * regel eronder, en de knoppen naar buiten (een bericht bij Gimme, een
 * document). In het gesprek, in "Open voor jou" en op Vandaag.
 */
export function Kaartkop({ kaart, onder }: { kaart: Kaart; onder: string }) {
  const links = leesLinks(kaart.kenmerken);
  return (
    <>
      <Link href={`${GEHEUGEN}/kaart/${kaart.id}`}>
        <strong>{kaart.titel}</strong>
      </Link>
      {onder ? <span className="hulp">{onder}</span> : null}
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
