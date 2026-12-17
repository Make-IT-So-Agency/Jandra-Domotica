import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import { CHAT, MAX_BERICHT } from "@/lib/gezin/begrijpen";
import { GEHEUGEN, dagVoluit, draagtTekst, extraTekst, leesLinks } from "@/lib/gezin/geheugen";
import { GEZINSCHAT, MAX_VRAAG, vraagstand } from "@/lib/gezin/gezinschat";
import { lijstVragen, ongelezen } from "@/lib/gezin/gezinschat-opslag";
import { MAIL } from "@/lib/gezin/mail-in";
import { AGENDA } from "@/lib/gezin/agenda";
import { zoekKoppeling } from "@/lib/gezin/agenda-opslag";
import { telWachtend } from "@/lib/gezin/mail-opslag";
import { ONDERHOUD } from "@/lib/gezin/onderhoud";
import { telOpen } from "@/lib/gezin/onderhoud-opslag";
import { lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { REACTIENAMEN, SIGNAALNAMEN, knoppenVoor, rondeTekst, wanneerKort } from "@/lib/gezin/signalen";
import { laatsteRonde, lijstPauzes, lijstVandaag, type Vandaagregel } from "@/lib/gezin/signalen-opslag";
import { gezinslid } from "@/lib/toegang";

import { stuurBerichtActie } from "../chat/acties";
import { antwoordVraagActie, bergVraagOpActie, haalTerugActie, hefPauzeOpActie, reageerActie, stelVraagActie, zetPauzeActie } from "./acties";

import { Teller } from "./teller";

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
  const [pauzes, personen, taken, ronde, vragen, nieuwInChat, wachtendeMail, koppeling, vragenVanHub] = await Promise.all([
    lijstPauzes(),
    lijstPersonen(),
    lijstTaken(),
    laatsteRonde(),
    lijstVragen(lid.persoon.id),
    ongelezen(lid.persoon.id),
    telWachtend().catch(() => 0),
    zoekKoppeling(lid.persoon.id).catch(() => null),
    telOpen(lid.persoon.id).catch(() => 0),
  ]);
  const agendaVerlopen = koppeling?.staat === "verlopen";
  const persoonsnaam = (id: string) => personen.find((persoon) => persoon.id === id)?.naam ?? "Iemand";
  const anderen = personen.filter((persoon) => persoon.soort === "volwassene" && persoon.id !== lid.persoon.id);
  const metStand = vragen.map((vraag) => ({ vraag, stand: vraagstand(vraag, lid.persoon.id, dag) }));
  const aanMij = metStand.filter(({ stand }) => stand === "open");
  const vanMij = metStand.filter(({ stand }) => stand === "wacht" || stand === "seintje" || stand === "beantwoord");
  const uitgesteldeVragen = metStand.filter(({ stand }) => stand === "later").length;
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
      extraTekst(kaart, personen),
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
          {kaart?.tekst && leesLinks(kaart.kenmerken).length === 0 ? <p>{kaart.tekst}</p> : null}
          {kaart ? (
            <span className="kaartlinks">
              {leesLinks(kaart.kenmerken).map((link) => (
                <a key={link.url} className="knop stil klein" href={link.url} target="_blank" rel="noopener noreferrer">
                  Open: {link.tekst}
                </a>
              ))}
            </span>
          ) : null}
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
      <Teller aantal={nu.length} />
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

      {nieuwInChat > 0 ? (
        <p className="melding let-op">
          <Link href={GEZINSCHAT}>{nieuwInChat === 1 ? "1 nieuw bericht" : `${nieuwInChat} nieuwe berichten`} in de gezinschat</Link>
        </p>
      ) : null}

      {agendaVerlopen ? (
        <p className="melding let-op">
          <Link href={AGENDA}>Je Google Agenda is losgeraakt</Link>: koppel opnieuw om ze bij te houden.
        </p>
      ) : null}

      {vragenVanHub > 0 ? (
        <p className="melding">
          <Link href={ONDERHOUD}>{vragenVanHub === 1 ? "1 vraag van de hub" : `${vragenVanHub} vragen van de hub`}</Link> over het geheugen.
        </p>
      ) : null}

      {wachtendeMail > 0 ? (
        <p className="melding let-op">
          <Link href={MAIL}>{wachtendeMail === 1 ? "1 mail wacht" : `${wachtendeMail} mails wachten`} op jullie keuze</Link>
        </p>
      ) : null}

      {aanMij.length > 0 || vanMij.length > 0 ? (
        <section className="kaart vandaagblok" aria-labelledby="vragen">
          <h2 id="vragen">Vragen</h2>
          <ul className="signalen">
            {aanMij.map(({ vraag }) => (
              <li key={vraag.id} className="signaal">
                <div>
                  <strong>{vraag.tekst}</strong>
                  <span className="hulp">{persoonsnaam(vraag.van_persoon_id)} vraagt het je · {dagTekst(vraag.created_at.slice(0, 10))}</span>
                </div>
                <div className="knoppenrij">
                  {(["ja", "nee", "later"] as const).map((keuze, index) => (
                    <form action={antwoordVraagActie} key={keuze}>
                      <input type="hidden" name="vraag" value={vraag.id} />
                      <input type="hidden" name="keuze" value={keuze} />
                      <button type="submit" className={index === 0 ? "klein" : "stil klein"}>
                        {keuze === "ja" ? "Ja" : keuze === "nee" ? "Nee" : "Later"}
                      </button>
                    </form>
                  ))}
                </div>
              </li>
            ))}
            {vanMij.map(({ vraag, stand }) => (
              <li key={vraag.id} className={stand === "seintje" ? "signaal te-laat" : "signaal"}>
                <div>
                  <strong>{vraag.tekst}</strong>
                  <span className="hulp">
                    {stand === "beantwoord"
                      ? `${persoonsnaam(vraag.aan_persoon_id)} zei ${vraag.antwoord}`
                      : stand === "seintje"
                        ? `${persoonsnaam(vraag.aan_persoon_id)} antwoordde nog niet, sinds ${dagTekst(vraag.created_at.slice(0, 10))}. Spreek er even over.`
                        : `Gevraagd aan ${persoonsnaam(vraag.aan_persoon_id)}, nog geen antwoord`}
                  </span>
                </div>
                <form action={bergVraagOpActie} className="knoppenrij">
                  <input type="hidden" name="vraag" value={vraag.id} />
                  <button type="submit" className="stil klein">
                    {stand === "beantwoord" ? "Gezien" : "Intrekken"}
                  </button>
                </form>
              </li>
            ))}
          </ul>
          {uitgesteldeVragen > 0 ? <p className="hulp">{uitgesteldeVragen === 1 ? "1 vraag komt morgen terug." : `${uitgesteldeVragen} vragen komen morgen terug.`}</p> : null}
        </section>
      ) : uitgesteldeVragen > 0 ? (
        <p className="hulp">{uitgesteldeVragen === 1 ? "1 vraag komt morgen terug." : `${uitgesteldeVragen} vragen komen morgen terug.`}</p>
      ) : null}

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

      {anderen.length > 0 ? (
        <details className="meer-velden">
          <summary>Iets vragen aan {anderen.map((persoon) => persoon.naam).join(" of ")}</summary>
          <form action={stelVraagActie} className="kaart">
            {anderen.length === 1 ? (
              <input type="hidden" name="aan" value={anderen[0].id} />
            ) : (
              <>
                <label htmlFor="aan">Aan wie</label>
                <select id="aan" name="aan">
                  {anderen.map((persoon) => (
                    <option key={persoon.id} value={persoon.id}>
                      {persoon.naam}
                    </option>
                  ))}
                </select>
              </>
            )}
            <label htmlFor="vraag">Je vraag, voor een ja of een nee</label>
            <input id="vraag" name="vraag" maxLength={MAX_VRAAG} placeholder="Bijvoorbeeld: kan jij dinsdag Finn naar het zwemmen brengen?" required />
            <button type="submit">Vragen</button>
            <p className="hulp">De vraag komt op Vandaag en in de eerstvolgende melding. Antwoordt er na twee dagen niemand, dan zie jij dat hier; de ander krijgt geen tweede melding. In de chat kan het ook: “vraag {anderen[0].naam} of …”.</p>
          </form>
        </details>
      ) : null}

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
