import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import { GEHEUGEN, ZEKERHEIDNAMEN, draagtTekst } from "@/lib/gezin/geheugen";
import { lijstKaarten } from "@/lib/gezin/geheugen-opslag";
import { lijstDragers, lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { BEGINRITME, geldendeRitmes, hoeVaak, openVoorstellen, type OpenVoorstel } from "@/lib/gezin/ritmes";
import { lijstBeslist } from "@/lib/gezin/ritmes-opslag";
import { dragerVan } from "@/lib/gezin/week";
import { gezinslid } from "@/lib/toegang";

import { jaActie, neeActie, terughalenActie } from "./acties";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ritmes" };

const KEUZES = ["wekelijks", "tweewekelijks", "maandelijks", "jaarlijks"] as const;

export default async function Ritmespagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const dag = vandaag();
  const [kaarten, taken, personen, dragers, beslist] = await Promise.all([lijstKaarten(lid.persoon.id), lijstTaken(), lijstPersonen(), lijstDragers(), lijstBeslist()]);
  const ritmes = geldendeRitmes(kaarten, dag);
  const open = openVoorstellen(taken, new Set(beslist.keys()), dag);
  const geweigerd = BEGINRITME.filter((voorstel) => beslist.get(voorstel.sleutel) === "nee");
  const taaknaam = new Map(taken.map((taak) => [taak.id, taak.naam]));

  // De voorstellen per taak, in de volgorde van de afspraak; wat geen taak heeft, komt achteraan.
  const groepen = new Map<string, OpenVoorstel[]>();
  for (const rij of open) {
    const naam = rij.taak?.naam ?? "Zonder taak in jullie afspraak";
    groepen.set(naam, [...(groepen.get(naam) ?? []), rij]);
  }
  const wieZiet = (rij: OpenVoorstel) => {
    if (!rij.taak) return "";
    const drager = dragerVan({ taak_id: rij.taak.id, draagt_soort: null, draagt_persoon_id: null } as Parameters<typeof dragerVan>[0], rij.dag, dragers, personen);
    return drager.naam ? `komt het bij ${drager.samen ? "jullie allebei" : drager.naam}` : "";
  };

  return (
    <>
      <h1>Ritmes</h1>
      <p className="inleiding">Wat in jullie gezin terugkomt: elke week, elke maand, elk jaar. De avond voor een ritme valt, staat het op Vandaag bij wie het draagt.</p>
      {melding ? <p className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{melding}</p> : null}

      <section className="kaart vandaagblok" aria-labelledby="gelden">
        <h2 id="gelden">Jullie ritmes</h2>
        {ritmes.length === 0 ? (
          <p className="leeg">Nog geen ritmes. Zeg hieronder ja op een voorstel, of zeg in de chat wat terugkomt (“elke dinsdag zwemmen”).</p>
        ) : (
          <div className="tabel-omhulsel">
            <table>
              <thead>
                <tr>
                  <th scope="col">Wat</th>
                  <th scope="col">Hoe vaak</th>
                  <th scope="col">Volgende keer</th>
                  <th scope="col">Taak</th>
                  <th scope="col">Draagt</th>
                  <th scope="col">Hoe zeker</th>
                </tr>
              </thead>
              <tbody>
                {ritmes.map(({ kaart, volgende }) => (
                  <tr key={kaart.id}>
                    <td>
                      <Link href={`${GEHEUGEN}/kaart/${kaart.id}`}>{kaart.titel}</Link>
                    </td>
                    <td>{hoeVaak(kaart.herhaling!)}</td>
                    <td>{volgende ? dagTekst(volgende) : "geen vaste dag"}</td>
                    <td>{kaart.taak_id ? (taaknaam.get(kaart.taak_id) ?? "") : ""}</td>
                    <td>{draagtTekst(kaart, personen) || (volgende ? dragerVan(kaart, volgende, dragers, personen).naam : "")}</td>
                    <td>{ZEKERHEIDNAMEN[kaart.zekerheid]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="hulp">Een ritme wijzigen of stoppen doe je op zijn kaart: tik op de naam.</p>
      </section>

      <section className="kaart vandaagblok" aria-labelledby="voorstellen">
        <h2 id="voorstellen">Voorstellen van de hub</h2>
        {open.length === 0 ? (
          <p className="leeg">Geen voorstellen meer. Over alles is beslist.</p>
        ) : (
          <>
            <p className="hulp">
              Een beginritme bij jullie taken. Niets hiervan geldt tot een van jullie ja zegt; pas de dag en hoe vaak gerust aan. De dag die er staat is een aanzet.
            </p>
            {[...groepen.entries()].map(([naam, rijen]) => (
              <div key={naam} className="ritmegroep">
                <h3>{naam}</h3>
                <ul className="signalen">
                  {rijen.map((rij) => (
                    <li key={rij.voorstel.sleutel} className="signaal">
                      <div>
                        <strong>{rij.voorstel.titel}</strong>
                        <span className="hulp">
                          {rij.voorstel.reden}
                          {wieZiet(rij) ? ` Bij een ja ${wieZiet(rij)}.` : ""}
                        </span>
                      </div>
                      <div className="ritmeknoppen">
                        <form action={jaActie} className="ritmeja">
                          <input type="hidden" name="sleutel" value={rij.voorstel.sleutel} />
                          <input name="dag" type="date" defaultValue={rij.dag} required aria-label={`Eerste keer voor ${rij.voorstel.titel}`} />
                          <select name="herhaling" defaultValue={rij.voorstel.herhaling} aria-label={`Hoe vaak voor ${rij.voorstel.titel}`}>
                            {KEUZES.map((keuze) => (
                              <option key={keuze} value={keuze}>
                                {hoeVaak(keuze)}
                              </option>
                            ))}
                          </select>
                          <button type="submit" className="klein">
                            Ja
                          </button>
                        </form>
                        <form action={neeActie}>
                          <input type="hidden" name="sleutel" value={rij.voorstel.sleutel} />
                          <button type="submit" className="stil klein">
                            Nee
                          </button>
                        </form>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <form action={neeActie} className="knoppenrij" style={{ marginTop: 18 }}>
              {open.map((rij) => (
                <input key={rij.voorstel.sleutel} type="hidden" name="sleutel" value={rij.voorstel.sleutel} />
              ))}
              <button type="submit" className="stil klein gevaar">
                Nee op alles wat hier nog staat
              </button>
            </form>
          </>
        )}
      </section>

      {geweigerd.length > 0 ? (
        <section className="kaart vandaagblok" aria-labelledby="geweigerd">
          <h2 id="geweigerd">Waar jullie nee op zeiden</h2>
          <ul className="signalen">
            {geweigerd.map((voorstel) => (
              <li key={voorstel.sleutel} className="signaal">
                <div>
                  <strong>{voorstel.titel}</strong>
                </div>
                <form action={terughalenActie} className="knoppenrij">
                  <input type="hidden" name="sleutel" value={voorstel.sleutel} />
                  <button type="submit" className="stil klein">
                    Toch voorstellen
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
