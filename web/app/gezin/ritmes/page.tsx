import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import { GEHEUGEN, ZEKERHEIDNAMEN, draagtTekst } from "@/lib/gezin/geheugen";
import { lijstKaarten } from "@/lib/gezin/geheugen-opslag";
import { lijstDragers, lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { BEGINRITME, PATROONNAMEN, geldendeRitmes, hoeVaak, openVoorstellen, zekerheidstekst, type OpenVoorstel } from "@/lib/gezin/ritmes";
import { gehouden, geleerdOver, lijstBeslist, lijstHerkend } from "@/lib/gezin/ritmes-opslag";
import { dragerVan } from "@/lib/gezin/week";
import { gezinslid } from "@/lib/toegang";

import { jaActie, neeActie, nogNodigActie, terughalenActie } from "./acties";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ritmes" };

const KEUZES = ["wekelijks", "tweewekelijks", "maandelijks", "jaarlijks"] as const;

export default async function Ritmespagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const hub = await leesHub();
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const dag = vandaag();
  const [kaarten, taken, personen, dragers, beslist] = await Promise.all([lijstKaarten(lid.persoon.id), lijstTaken(), lijstPersonen(), lijstDragers(), lijstBeslist()]);
  const ritmes = geldendeRitmes(kaarten, dag);
  const [herkend, geleerd] = await Promise.all([lijstHerkend(lid.persoon.id, beslist), geleerdOver(ritmes.map((regel) => regel.kaart))]);
  const blijft = gehouden(beslist);
  const nogNodig = ritmes.filter((regel) => geleerd.get(regel.kaart.id)?.nogNodig && !blijft.has(regel.kaart.id));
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
      {melding ? <p className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</p> : null}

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
                    <td>{zekerheidstekst(ZEKERHEIDNAMEN[kaart.zekerheid], geleerd.get(kaart.id)?.gedaan ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="hulp">Een ritme wijzigen of stoppen doe je op zijn kaart: tik op de naam.</p>
      </section>

      {nogNodig.length > 0 ? (
        <section className="kaart vandaagblok" aria-labelledby="nognodig">
          <h2 id="nognodig">Nog nodig?</h2>
          <p className="hulp">Bij deze ritmes zeiden jullie de laatste twee keren “niet nodig”. {hub.De} stopt niets zelf.</p>
          <ul className="signalen">
            {nogNodig.map(({ kaart }) => (
              <li key={kaart.id} className="signaal">
                <div>
                  <Link href={`${GEHEUGEN}/kaart/${kaart.id}`}>
                    <strong>{kaart.titel}</strong>
                  </Link>
                  <span className="hulp">{hoeVaak(kaart.herhaling!)}</span>
                </div>
                <div className="knoppenrij">
                  <form action={nogNodigActie}>
                    <input type="hidden" name="kaart" value={kaart.id} />
                    <input type="hidden" name="keuze" value="stop" />
                    <button type="submit" className="klein">
                      Stop dit ritme
                    </button>
                  </form>
                  <form action={nogNodigActie}>
                    <input type="hidden" name="kaart" value={kaart.id} />
                    <input type="hidden" name="keuze" value="houden" />
                    <button type="submit" className="stil klein">
                      Houden
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {herkend.length > 0 ? (
        <section className="kaart vandaagblok" aria-labelledby="herkend">
          <h2 id="herkend">Herkend uit wat jullie ingaven</h2>
          <p className="hulp">
            Wat volgens {hub.de} terugkomt, met het bewijs erbij. Bij elk staat hoe zeker ze is: na twee keer is het “misschien”, na drie of vier keer zonder gat wordt het zekerder. Zeg ja en {hub.de} zet het
            voortaan zelf klaar; zeg nee en ze zwijgt erover.
          </p>
          <ul className="signalen">
            {herkend.map((rij) => (
              <li key={rij.sleutel} className="signaal">
                <div>
                  <span className="ritmekop">
                    <strong>{rij.titel}</strong>
                    <span className={`label-vlag ${rij.zekerheid === "zeker" || rij.zekerheid === "vrij zeker" ? "goed" : "let-op"}`}>{rij.zekerheid}</span>
                  </span>
                  <span className="hulp">
                    {PATROONNAMEN[rij.soort]}
                    {rij.taak_id && taaknaam.get(rij.taak_id) ? ` · ${taaknaam.get(rij.taak_id)}` : ""} · gezien op {rij.gezien.map(dagTekst).join(", ")}
                    {rij.overgeslagen > 0 ? ` · ${rij.overgeslagen === 1 ? "één keer" : `${rij.overgeslagen} keer`} overgeslagen` : ""}
                  </span>
                  {rij.zekerheid === "onzeker" ? <span className="hulp">{hub.De} kon dit niet narekenen: de dagen liggen niet even ver uit elkaar. Het is een vermoeden van de AI.</span> : null}
                  {rij.reden ? <span className="hulp">Volgens de AI: {rij.reden}</span> : null}
                </div>
                <div className="ritmeknoppen">
                  <form action={jaActie} className="ritmeja">
                    <input type="hidden" name="sleutel" value={rij.sleutel} />
                    <input type="hidden" name="titel" value={rij.titel} />
                    <input name="dag" type="date" defaultValue={rij.dag} required aria-label={`Volgende keer voor ${rij.titel}`} />
                    <select name="herhaling" defaultValue={rij.soort} aria-label={`Hoe vaak voor ${rij.titel}`}>
                      {[...KEUZES, "halfjaarlijks" as const].map((keuze) => (
                        <option key={keuze} value={keuze}>
                          {PATROONNAMEN[keuze]}
                        </option>
                      ))}
                    </select>
                    <button type="submit" className="klein">
                      Ja
                    </button>
                  </form>
                  <form action={neeActie}>
                    <input type="hidden" name="sleutel" value={rij.sleutel} />
                    <button type="submit" className="stil klein">
                      Nee
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="kaart vandaagblok" aria-labelledby="voorstellen">
        <h2 id="voorstellen">Voorstellen van {hub.de}</h2>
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
