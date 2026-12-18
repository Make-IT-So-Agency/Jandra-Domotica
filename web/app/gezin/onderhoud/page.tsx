import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { GEHEUGEN } from "@/lib/gezin/geheugen";
import { REGELS, STANDNAMEN, isZeker, kiesVragen, type Regelnaam, type Regelstand } from "@/lib/gezin/onderhoud";
import { lijstGedaan, lijstOpen, lijstRegels, metavragen } from "@/lib/gezin/onderhoud-opslag";
import { gezinslid } from "@/lib/toegang";

import { beslisActie, draaiTerugActie, zetRegelActie } from "./acties";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Onderhoud" };

const moment = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }).format(new Date(tijd));

/** Eén knop is één formulier: de keuze reist mee als verborgen veld. */
function regelknop(regel: Regelnaam, stand: Regelstand, tekst: string, klasse: string) {
  return (
    <form action={zetRegelActie} key={stand}>
      <input type="hidden" name="regel" value={regel} />
      <input type="hidden" name="stand" value={stand} />
      <button type="submit" className={klasse}>
        {tekst}
      </button>
    </form>
  );
}

export default async function Onderhoudspagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const hub = await leesHub();
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const [open, gedaan, regels] = await Promise.all([lijstOpen(lid.persoon.id), lijstGedaan(lid.persoon.id), lijstRegels()]);
  const { tonen, rest } = kiesVragen(open);
  const meta = metavragen(regels);

  return (
    <>
      <h1>Onderhoud</h1>
      <p className="inleiding">
        {hub.De} houdt het geheugen proper en stelt voor wat ze niet zelf durft te beslissen. Uit jullie antwoorden leert ze: wat jullie telkens goedkeuren, mag ze na een tijd zelf doen; waar jullie telkens nee op zeggen, vraagt ze niet meer.
      </p>
      {melding ? <p className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</p> : null}

      {meta.length > 0 ? (
        <section className="kaart vandaagblok" aria-labelledby="leren">
          <h2 id="leren">Mag {hub.de} hier zelf over beslissen?</h2>
          <ul className="signalen">
            {meta.map(({ regel, vraag }) => (
              <li key={regel} className="signaal">
                <div>
                  <strong>{REGELS[regel].naam}</strong>
                  <span className="hulp">
                    {vraag === "vanzelf"
                      ? `Jullie zeiden hier drie keer op rij ja op. Zal ${hub.de} dit voortaan zelf doen? Wat ze doet, staat hieronder en is terug te draaien.`
                      : `Jullie zeiden hier drie keer op rij nee op. Zal ${hub.de} hier niet meer naar vragen?`}
                  </span>
                </div>
                <div className="knoppenrij">
                  {vraag === "vanzelf" ? regelknop(regel, "vanzelf", "Ja, doe het zelf", "klein") : regelknop(regel, "nooit", "Ja, vraag het niet meer", "klein")}
                  {regelknop(regel, "vragen", "Blijf het vragen", "stil klein")}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="kaart vandaagblok" aria-labelledby="vragen">
        <h2 id="vragen">Vragen van {hub.de}</h2>
        {tonen.length === 0 ? (
          <p className="leeg">Geen vragen. {hub.De} kijkt elke nacht opnieuw.</p>
        ) : (
          <>
            <ul className="signalen">
              {tonen.map((rij) => (
                <li key={rij.id} className="signaal">
                  <div>
                    <span className="ritmekop">
                      <Link href={`${GEHEUGEN}/kaart/${rij.kaart_id}`}>
                        <strong>{rij.titel}</strong>
                      </Link>
                      {isZeker(rij.regel) ? null : <span className="label-vlag let-op">niet zeker</span>}
                    </span>
                    <span className="hulp">{noem(rij.reden, hub)}</span>
                    {rij.ander_kaart_id ? (
                      <span className="hulp">
                        Bij samenvoegen blijft <Link href={`${GEHEUGEN}/kaart/${rij.ander_kaart_id}`}>de volledigste kaart</Link>; de andere gaat naar wat voorbij is.
                      </span>
                    ) : null}
                  </div>
                  <div className="knoppenrij">
                    <form action={beslisActie}>
                      <input type="hidden" name="id" value={rij.id} />
                      <input type="hidden" name="antwoord" value="ja" />
                      <button type="submit" className="klein">
                        {REGELS[rij.regel].ja}
                      </button>
                    </form>
                    <form action={beslisActie}>
                      <input type="hidden" name="id" value={rij.id} />
                      <input type="hidden" name="antwoord" value="nee" />
                      <button type="submit" className="stil klein">
                        {REGELS[rij.regel].nee}
                      </button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
            {rest > 0 ? <p className="hulp">Nog {rest === 1 ? "1 vraag wacht" : `${rest} vragen wachten`}. {hub.De} toont er hoogstens vijf tegelijk, de zekerste eerst.</p> : null}
          </>
        )}
      </section>

      {gedaan.length > 0 ? (
        <section className="kaart vandaagblok" aria-labelledby="gedaan">
          <h2 id="gedaan">Wat er gebeurde</h2>
          <p className="hulp">De laatste twee weken. Niets is gewist: terugdraaien zet alles zoals het was, en {hub.de} leert ervan.</p>
          <ul className="signalen">
            {gedaan.map((rij) => (
              <li key={rij.id} className="signaal">
                <div>
                  <span className="ritmekop">
                    <Link href={`${GEHEUGEN}/kaart/${rij.kaart_id}`}>
                      <strong>{rij.titel}</strong>
                    </Link>
                    {rij.staat === "vanzelf" ? <span className="label-vlag">door {hub.de} zelf</span> : null}
                  </span>
                  <span className="hulp">
                    {REGELS[rij.regel].ja}
                    {rij.beslist_op ? ` · ${moment(rij.beslist_op)}` : ""} · {noem(rij.reden, hub)}
                  </span>
                </div>
                <form action={draaiTerugActie} className="knoppenrij">
                  <input type="hidden" name="id" value={rij.id} />
                  <button type="submit" className="stil klein">
                    Terugdraaien
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="kaart vandaagblok" aria-labelledby="regels">
        <h2 id="regels">Hoe {hub.de} het aanpakt</h2>
        <p className="hulp">Per soort voorstel: wat jullie tot nu antwoordden en wat {hub.de} ermee doet. Je kan het hier altijd zelf wijzigen.</p>
        <div className="tabel-omhulsel">
          <table>
            <thead>
              <tr>
                <th scope="col">Soort voorstel</th>
                <th scope="col">Ja</th>
                <th scope="col">Nee</th>
                <th scope="col">{hub.De}</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(REGELS) as Regelnaam[]).map((regel) => {
                const geheugen = regels.get(regel)!;
                return (
                  <tr key={regel}>
                    <td>
                      {REGELS[regel].naam}
                      {REGELS[regel].magVanzelf ? null : <span className="hulp"> Hier is {hub.de} niet zeker genoeg van om het ooit zelf te doen.</span>}
                    </td>
                    <td>{geheugen.ja}</td>
                    <td>{geheugen.nee}</td>
                    <td>
                      <form action={zetRegelActie} className="ritmeja">
                        <input type="hidden" name="regel" value={regel} />
                        <select name="stand" defaultValue={geheugen.stand} aria-label={`Wat ${hub.de} doet met: ${REGELS[regel].naam}`}>
                          <option value="vragen">{STANDNAMEN.vragen}</option>
                          {REGELS[regel].magVanzelf ? <option value="vanzelf">{STANDNAMEN.vanzelf}</option> : null}
                          <option value="nooit">{STANDNAMEN.nooit}</option>
                        </select>
                        <button type="submit" className="stil klein">
                          Bewaren
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
