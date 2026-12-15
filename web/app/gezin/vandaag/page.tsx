import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import { CHAT, MAX_BERICHT } from "@/lib/gezin/begrijpen";
import { GEHEUGEN, dagVoluit, draagtTekst } from "@/lib/gezin/geheugen";
import { lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { REACTIENAMEN, SIGNAALNAMEN, knoppenVoor, rondeTekst, wanneerKort } from "@/lib/gezin/signalen";
import { laatsteRonde, lijstPauzes, lijstVandaag, type Vandaagregel } from "@/lib/gezin/signalen-opslag";
import { gezinslid } from "@/lib/toegang";

import { stuurBerichtActie } from "../chat/acties";
import { haalTerugActie, hefPauzeOpActie, reageerActie, zetPauzeActie } from "./acties";

export const dynamic = "force-dynamic";
// Wat je hier ingeeft, wordt na het antwoord aan de browser begrepen, in dezelfde functie.
export const maxDuration = 300;
export const metadata: Metadata = { title: "Vandaag" };

const moment = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long", timeStyle: "short" }).format(new Date(tijd));

export default async function Vandaagpagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const dag = vandaag();
  const [pauzes, personen, taken, ronde] = await Promise.all([lijstPauzes(), lijstPersonen(), lijstTaken(), laatsteRonde()]);
  const beeld = await lijstVandaag(lid.persoon, pauzes);
  const taaknaam = new Map(taken.map((taak) => [taak.id, taak.naam]));
  const lopend = pauzes.filter((pauze) => pauze.van <= dag);

  const ondertitel = ({ signaal, kaart }: Vandaagregel) => {
    if (!kaart) return SIGNAALNAMEN[signaal.soort];
    const wanneer = signaal.soort === "te_bekijken" || (signaal.soort === "te_doen" && !kaart.wanneer) ? "" : wanneerKort(signaal.dag, dag) || dagVoluit(signaal.dag);
    return [
      SIGNAALNAMEN[signaal.soort],
      signaal.soort === "vervalt" ? `op ${dagTekst(signaal.dag)}` : [wanneer, kaart.tijdstip?.slice(0, 5)].filter(Boolean).join(" om "),
      kaart.taak_id ? taaknaam.get(kaart.taak_id) : "",
      draagtTekst(kaart, personen),
    ]
      .filter(Boolean)
      .join(" · ");
  };

  const regel = (rij: Vandaagregel, uitgesteld: boolean) => {
    const { signaal, kaart } = rij;
    const teLaat = signaal.soort === "te_doen" && kaart?.wanneer && signaal.dag < dag;
    return (
      <li key={signaal.id} className={teLaat ? "signaal te-laat" : "signaal"}>
        <div>
          {kaart ? (
            <Link href={`${GEHEUGEN}/kaart/${kaart.id}`}>
              <strong>{kaart.titel}</strong>
            </Link>
          ) : (
            <strong>{signaal.tekst}</strong>
          )}
          <span className="hulp">{ondertitel(rij)}</span>
          {kaart?.tekst ? <p>{kaart.tekst}</p> : null}
        </div>
        {uitgesteld ? (
          <form action={haalTerugActie} className="knoppenrij">
            <input type="hidden" name="signaal" value={signaal.id} />
            <span className="hulp">
              {signaal.reactie ? REACTIENAMEN[signaal.reactie] : "Later"}: komt terug op {signaal.later_tot ? dagTekst(signaal.later_tot) : "een latere dag"}
            </span>
            <button type="submit" className="stil klein">
              Nu terughalen
            </button>
          </form>
        ) : (
          <div className="knoppenrij">
            {knoppenVoor(signaal.soort).map((knop, index) => (
              <form action={reageerActie} key={knop.reactie}>
                <input type="hidden" name="signaal" value={signaal.id} />
                <input type="hidden" name="reactie" value={knop.reactie} />
                <button type="submit" className={index === 0 ? "klein" : "stil klein"}>
                  {knop.naam}
                </button>
              </form>
            ))}
          </div>
        )}
      </li>
    );
  };

  const nu = beeld.nu.filter((rij) => rij.signaal.dag <= dag);
  const straks = beeld.nu.filter((rij) => rij.signaal.dag > dag);

  return (
    <>
      <h1>Vandaag</h1>
      <p className="inleiding">{dagVoluit(dag)}. Wat de hub voor jou klaarzette, en niets meer.</p>

      {melding ? <div className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{melding}</div> : null}

      {lopend.map((pauze) => (
        <form action={hefPauzeOpActie} className="melding pauze" key={pauze.id}>
          <input type="hidden" name="pauze" value={pauze.id} />
          <span>
            Op pauze: <strong>{pauze.taak_id ? (taaknaam.get(pauze.taak_id) ?? "een taak") : "het hele gezin"}</strong>
            {pauze.tot ? ` tot en met ${dagTekst(pauze.tot)}` : ", tot je ze opheft"}.
          </span>
          <button type="submit" className="stil klein">
            Opheffen
          </button>
        </form>
      ))}

      <section className="kaart vandaagblok" aria-labelledby="nu">
        <h2 id="nu">Nu</h2>
        {nu.length === 0 ? (
          <p className="leeg">{beeld.opPauze > 0 ? "Niets: wat er stond, zwijgt door de pauze." : "Niets. Je bent mee."}</p>
        ) : (
          <ul className="signalen">{nu.map((rij) => regel(rij, false))}</ul>
        )}
      </section>

      {straks.length > 0 ? (
        <section className="kaart vandaagblok" aria-labelledby="straks">
          <h2 id="straks">Komt eraan</h2>
          <ul className="signalen">{straks.map((rij) => regel(rij, false))}</ul>
        </section>
      ) : null}

      <form action={stuurBerichtActie} className="kaart chatveld">
        <label htmlFor="bericht">Snel iets doorgeven</label>
        <textarea id="bericht" name="bericht" maxLength={MAX_BERICHT} placeholder="Bijvoorbeeld: vrijdag turnzak mee voor Noé" required />
        <div className="knoppenrij">
          <label className="keuzevak">
            <input type="checkbox" name="prive" value="ja" />
            Enkel voor mij
          </label>
          <button type="submit">Doorgeven</button>
        </div>
        <p className="hulp">
          Je komt daarna in de <Link href={CHAT}>chat</Link>, waar de hub zegt wat hij onthield.
        </p>
      </form>

      {beeld.later.length > 0 ? (
        <details className="meer-velden">
          <summary>Uitgesteld ({beeld.later.length})</summary>
          <div className="kaart">
            <ul className="signalen">{beeld.later.map((rij) => regel(rij, true))}</ul>
          </div>
        </details>
      ) : null}

      <details className="meer-velden">
        <summary>Even pauze</summary>
        <form action={zetPauzeActie} className="kaart">
          <p className="hulp">Ziek, op reis, of even genoeg: zolang een pauze loopt, zet de hub niets nieuws klaar en zwijgt wat er stond. Niets gaat verloren. Een pauze geldt voor iedereen.</p>
          <label htmlFor="wat">Wat</label>
          <select id="wat" name="wat" defaultValue="gezin">
            <option value="gezin">Het hele gezin</option>
            {taken.map((taak) => (
              <option key={taak.id} value={taak.id}>
                {taak.naam}
              </option>
            ))}
          </select>
          <label htmlFor="van">Vanaf</label>
          <input id="van" name="van" type="date" defaultValue={dag} min={dag} required />
          <label htmlFor="tot">Tot en met (leeg: tot je ze opheft)</label>
          <input id="tot" name="tot" type="date" min={dag} />
          <button type="submit">Pauze aanzetten</button>
        </form>
        {pauzes.filter((pauze) => pauze.van > dag).map((pauze) => (
          <form action={hefPauzeOpActie} className="kaart knoppenrij" key={pauze.id}>
            <input type="hidden" name="pauze" value={pauze.id} />
            <span>
              Gepland: {pauze.taak_id ? (taaknaam.get(pauze.taak_id) ?? "een taak") : "het hele gezin"} vanaf {dagTekst(pauze.van)}
              {pauze.tot ? ` tot en met ${dagTekst(pauze.tot)}` : ""}.
            </span>
            <button type="submit" className="stil klein">
              Schrappen
            </button>
          </form>
        ))}
      </details>

      <p className="hulp">{rondeTekst(ronde, moment)}</p>
    </>
  );
}
