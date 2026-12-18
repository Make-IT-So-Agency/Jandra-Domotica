import type { Metadata } from "next";

import { GeenToegang } from "@/components/geen-toegang";
import { lijstHuizen } from "@/lib/bouw/huizen";
import { BRONNAMEN } from "@/lib/gezin/meelezen";
import { lijstBronnen } from "@/lib/gezin/meelezen-opslag";
import { isHoofdbeheerder } from "@/lib/rollen";
import { gezinslid } from "@/lib/toegang";

import { leesNuActie, zetBronActie } from "./acties";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Meelezen" };

const moment = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }).format(new Date(tijd));

export default async function Meeleespagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const hub = await leesHub();
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const beheerder = isHoofdbeheerder(lid.gebruiker);
  const [bronnen, huizen] = await Promise.all([lijstBronnen(), beheerder ? lijstHuizen() : Promise.resolve([])]);

  return (
    <>
      <h1>Meelezen</h1>
      <p className="inleiding">
        {hub.De} leest mee uit wat andere delen van de app al bijhouden, zodat niemand het twee keer moet ingeven. Wat ze leest, wordt een gewone kaart voor het hele gezin: ze staat op Vandaag en in De week, met haar bron erbij.
      </p>
      {melding ? <p className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</p> : null}

      {bronnen.map((stand) => (
        <section key={stand.bron} className="kaart vandaagblok" aria-labelledby={`bron-${stand.bron}`}>
          <h2 id={`bron-${stand.bron}`}>
            {BRONNAMEN[stand.bron].naam} <span className={`label-vlag ${stand.aan ? "goed" : ""}`}>{stand.aan ? "aan" : "uit"}</span>
          </h2>
          <p className="hulp">{BRONNAMEN[stand.bron].uitleg}</p>
          <div className="tabel-omhulsel">
            <table>
            <tbody>
              <tr>
                <th scope="row">Kaarten uit deze bron</th>
                <td>{stand.kaarten}</td>
              </tr>
              <tr>
                <th scope="row">Laatst gelezen</th>
                <td>{stand.gelopen_op ? moment(stand.gelopen_op) : "nog niet"}</td>
              </tr>
            </tbody>
            </table>
          </div>
          {stand.fout ? <p className="melding fout">De laatste ronde mislukte: {stand.fout}</p> : null}
          {beheerder ? (
            <form action={zetBronActie} className="ritmeja" style={{ marginTop: 12 }}>
              <input type="hidden" name="bron" value={stand.bron} />
              <input type="hidden" name="aan" value={stand.aan ? "nee" : "ja"} />
              {stand.bron === "woning" && !stand.aan ? (
                huizen.length === 0 ? (
                  <span className="hulp">Er is nog geen huis in het woningdossier.</span>
                ) : (
                  <select name="huis" defaultValue={stand.huis_id ?? huizen[0].id} aria-label={`Het huis waarvan ${hub.de} meeleest`}>
                    {huizen.map((huis) => (
                      <option key={huis.id} value={huis.id}>
                        {huis.naam}
                      </option>
                    ))}
                  </select>
                )
              ) : null}
              {stand.aan ? (
                <button type="submit" className="stil klein gevaar">
                  Uitzetten
                </button>
              ) : stand.bron === "woning" && huizen.length === 0 ? null : (
                <button type="submit" className="klein">
                  Aanzetten
                </button>
              )}
            </form>
          ) : (
            <p className="hulp">De hoofdbeheerder zet een bron aan of uit.</p>
          )}
        </section>
      ))}

      <section className="kaart vandaagblok" aria-labelledby="hoe">
        <h2 id="hoe">Hoe het werkt</h2>
        <div className="tabel-omhulsel">
          <table>
          <tbody>
            <tr>
              <th scope="row">Wanneer</th>
              <td>Elke nacht, en meteen als je een bron aanzet.</td>
            </tr>
            <tr>
              <th scope="row">Wat wijzigt in de bron</th>
              <td>De kaart krijgt een nieuwe versie; de oude blijft bewaard.</td>
            </tr>
            <tr>
              <th scope="row">Wat uit de bron verdwijnt</th>
              <td>De kaart wordt afgesloten als ze nog moest komen. Wat voorbij is, blijft.</td>
            </tr>
            <tr>
              <th scope="row">Een meegelezen kaart wissen</th>
              <td>Kan zoals elke kaart. Ze komt niet terug tot de bron zelf wijzigt.</td>
            </tr>
            <tr>
              <th scope="row">AI-dienst</th>
              <td>Komt hier niet aan te pas: het is overnemen, niet begrijpen.</td>
            </tr>
          </tbody>
          </table>
        </div>
        <form action={leesNuActie} className="knoppenrij" style={{ marginTop: 12 }}>
          <button type="submit" className="stil">
            Nu meelezen
          </button>
        </form>
      </section>
    </>
  );
}
