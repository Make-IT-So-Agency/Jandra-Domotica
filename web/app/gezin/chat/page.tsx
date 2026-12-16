import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { FASENAMEN, dagTekst, dragernaam, vandaag } from "@/lib/gezin/afspraak";
import { heeftSleutel } from "@/lib/gezin/ai/dienst";
import { lijstInstellingen } from "@/lib/gezin/ai/opslag";
import { CHAT, MAX_BERICHT, verwerking } from "@/lib/gezin/begrijpen";
import { fotosVan } from "@/lib/gezin/bijlagen-opslag";
import { GEHEUGEN, ondertitel, type Kaart } from "@/lib/gezin/geheugen";
import { kaartenMetNummers, priveKaarten } from "@/lib/gezin/geheugen-opslag";
import { lijstGesprek, type Gespreksregel } from "@/lib/gezin/gesprek-opslag";
import { lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { gezinslid } from "@/lib/toegang";

import { Fotoveld } from "../geheugen/fotoveld";
import { beslisVoorstelActie, probeerOpnieuwActie, stuurBerichtActie, wisGesprekActie, wisItemActie, zetItemZichtbaarActie } from "./acties";
import { Ververs } from "./ververs";

export const dynamic = "force-dynamic";
// Het begrijpen loopt na het antwoord aan de browser, in dezelfde functie.
export const maxDuration = 300;
export const metadata: Metadata = { title: "Chat" };

const uur = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }).format(new Date(tijd));

export default async function Chatpagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;
  const ik = lid.persoon.id;

  const [regels, personen, taken, instellingen] = await Promise.all([lijstGesprek(ik), lijstPersonen(), lijstTaken(), lijstInstellingen()]);
  const sleutel = await heeftSleutel(instellingen.find((instelling) => instelling.werk === "lezen")!.dienst);
  const dag = vandaag();

  const nummers = regels.flatMap((regel) => [...regel.bewijs.kaarten.map((kaart) => kaart.id), ...regel.bewijs.dubbels, ...regel.bewijs.vergeten]);
  const [gevonden, fotos] = await Promise.all([kaartenMetNummers(ik, nummers), fotosVan(ik, [...new Set(regels.map((regel) => regel.bron.id))])]);
  const kaart = new Map(gevonden.map((rij) => [rij.id, rij]));
  const prive = await priveKaarten(gevonden);
  const beantwoord = new Set(regels.filter((regel) => regel.rol === "hub").map((regel) => regel.bron.id));

  // Tussen het bewaren van de kaarten en het antwoord van de hub zit nog even: ook dan is de hub bezig.
  const nu = Date.now();
  const standen = new Map(
    regels
      .filter((regel) => regel.rol === "gebruiker")
      .map((regel) => {
        const stand = verwerking(regel.bron, sleutel, nu);
        const wachtOpAntwoord = stand === "klaar" && !beantwoord.has(regel.bron.id) && nu - new Date(regel.created_at).getTime() < 5 * 60 * 1000;
        return [regel.id, wachtOpAntwoord ? ("bezig" as const) : stand];
      }),
  );
  const bezig = [...standen.values()].includes("bezig");

  const item = (rij: Kaart, extra?: string) => (
    <li key={rij.id}>
      <Link href={`${GEHEUGEN}/kaart/${rij.id}`}>
        <strong>{rij.titel}</strong>
      </Link>
      <span className="hulp">
        {[extra, ondertitel(rij, personen, dag), prive.has(rij.id) ? "enkel voor jou" : ""].filter(Boolean).join(" · ")}
      </span>
      {rij.citaat ? <q>{rij.citaat}</q> : null}
      <div className="knoppenrij">
        <form action={wisItemActie}>
          <input type="hidden" name="id" value={rij.id} />
          <button type="submit" className="stil klein">
            Wissen
          </button>
        </form>
        <form action={zetItemZichtbaarActie}>
          <input type="hidden" name="id" value={rij.id} />
          <input type="hidden" name="prive" value={prive.has(rij.id) ? "nee" : "ja"} />
          <button type="submit" className="stil klein">
            {prive.has(rij.id) ? "Delen met het gezin" : "Enkel voor mij"}
          </button>
        </form>
        <Link href={`${GEHEUGEN}/kaart/${rij.id}`} className="knop stil klein">
          Klopt niet
        </Link>
      </div>
    </li>
  );

  const vanMij = (regel: Gespreksregel) => {
    const stand = standen.get(regel.id) ?? "klaar";
    const beelden = fotos.filter((foto) => foto.bijlage.bron_id === regel.bron.id);
    return (
      <li key={regel.id} className="beurt ik">
        <div className="ballon">
          {regel.bron.tekst ? <p>{regel.bron.tekst}</p> : null}
          {beelden.length > 0 ? (
            <ul className="fotorij" aria-label="Foto's bij dit bericht">
              {beelden.map((foto, index) => (
                <li key={foto.bijlage.id}>
                  <a href={foto.url} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- een link naar de privé-opslag die na tien minuten vervalt */}
                    <img src={foto.url} alt={`Foto ${index + 1} bij dit bericht`} loading="lazy" />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <span className="hulp">
          {[uur(regel.created_at), regel.bron.zichtbaar === "eigenaar" ? "enkel voor jou" : ""].filter(Boolean).join(" · ")}
        </span>
        {stand === "bezig" ? (
          <p className="hulp" role="status">
            Ontvangen. De hub leest het…
          </p>
        ) : null}
        {stand === "geen_sleutel" ? <p className="hulp">Bewaard. De AI-dienst staat nog niet aan; de hub leest dit zodra ze aanstaat.</p> : null}
        {stand === "wacht" || stand === "mislukt" ? (
          <form action={probeerOpnieuwActie} className="melding fout">
            <input type="hidden" name="bron" value={regel.bron.id} />
            <span>
              {stand === "mislukt" ? "Niet verwerkt, na drie pogingen." : "Nog niet verwerkt. De hub probeert het vannacht opnieuw."}
              {regel.bron.laatste_fout ? ` ${regel.bron.laatste_fout}` : ""} Je bericht is bewaard.
            </span>
            <button type="submit" className="stil klein">
              Nu opnieuw proberen
            </button>
          </form>
        ) : null}
        {stand === "klaar" && !beantwoord.has(regel.bron.id) ? <p className="hulp">Verwerkt.</p> : null}
      </li>
    );
  };

  const vanDeHub = (regel: Gespreksregel) => {
    const gemaakt = regel.bewijs.kaarten.flatMap((rij) => (kaart.has(rij.id) ? [{ rij: kaart.get(rij.id)!, wat: rij.wat }] : []));
    const dubbels = regel.bewijs.dubbels.flatMap((id) => (kaart.has(id) ? [kaart.get(id)!] : []));
    const vergeten = regel.bewijs.vergeten.flatMap((id) => (kaart.has(id) ? [kaart.get(id)!] : []));
    const voorstel = regel.bewijs.voorstel;
    const gewist = regel.bewijs.kaarten.length > 0 && gemaakt.length === 0;
    const leeg = !regel.tekst && gemaakt.length === 0 && dubbels.length === 0 && vergeten.length === 0 && !voorstel && regel.bewijs.botsingen.length === 0;
    return (
      <li key={regel.id} className="beurt hub">
        <div className="ballon">
          {regel.tekst ? regel.tekst.split(/\n{2,}/).map((alinea, index) => <p key={index}>{alinea}</p>) : null}
          {gemaakt.length > 0 ? (
            <>
              <h3>Onthouden</h3>
              <ul className="bewijs">{gemaakt.map(({ rij, wat }) => item(rij, wat === "bijgewerkt" ? "bijgewerkt" : undefined))}</ul>
            </>
          ) : null}
          {regel.bewijs.botsingen.length > 0 ? (
            <>
              <h3>Let op: dit botst</h3>
              <ul className="bewijs botsingen">
                {regel.bewijs.botsingen.map((zin) => (
                  <li key={zin}>{zin}</li>
                ))}
              </ul>
            </>
          ) : null}
          {dubbels.length > 0 ? (
            <>
              <h3>Dat wist ik al</h3>
              <ul className="bewijs">
                {dubbels.map((rij) => (
                  <li key={rij.id}>
                    <Link href={`${GEHEUGEN}/kaart/${rij.id}`}>
                      <strong>{rij.titel}</strong>
                    </Link>
                    <span className="hulp">{ondertitel(rij, personen, dag)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {vergeten.length > 0 ? (
            <>
              <h3>Wil je dit vergeten?</h3>
              <p className="hulp">De hub wist niets zelf. Wissen kan je niet terugdraaien.</p>
              <ul className="bewijs">{vergeten.map((rij) => item(rij))}</ul>
            </>
          ) : null}
          {voorstel ? (
            <>
              <h3>Voorstel: de afspraak wijzigen vanaf {dagTekst(voorstel.vanaf)}</h3>
              <ul className="bewijs">
                {voorstel.regels.map((wijziging) => (
                  <li key={`${wijziging.taak_id}-${wijziging.fase}`}>
                    <strong>{taken.find((taak) => taak.id === wijziging.taak_id)?.naam ?? "Een taak die niet meer bestaat"}</strong>
                    <span className="hulp">
                      {FASENAMEN[wijziging.fase].toLowerCase()}: {dragernaam(wijziging.van, personen)} → {dragernaam(wijziging.naar, personen)}
                    </span>
                  </li>
                ))}
              </ul>
              {voorstel.staat === "open" ? (
                <div className="knoppenrij">
                  <form action={beslisVoorstelActie}>
                    <input type="hidden" name="id" value={regel.id} />
                    <input type="hidden" name="keuze" value="ja" />
                    <button type="submit">Bevestigen</button>
                  </form>
                  <form action={beslisVoorstelActie}>
                    <input type="hidden" name="id" value={regel.id} />
                    <input type="hidden" name="keuze" value="nee" />
                    <button type="submit" className="stil">
                      Niet doen
                    </button>
                  </form>
                </div>
              ) : (
                <p className="hulp">{voorstel.staat === "bevestigd" ? "Bevestigd: de afspraak is gewijzigd." : "Niet gedaan: de afspraak bleef zoals ze was."}</p>
              )}
            </>
          ) : null}
          {gewist ? <p className="hulp">Wat hier onthouden was, is gewist.</p> : null}
          {leeg ? <p className="hulp">Gelezen. Er was niets te onthouden.</p> : null}
        </div>
        <span className="hulp">{uur(regel.created_at)}</span>
      </li>
    );
  };

  return (
    <>
      <h1>Chat</h1>
      <p className="inleiding">Zeg, plak of fotografeer iets. De hub zegt altijd terug wat hij onthield.</p>

      {melding ? <div className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{melding}</div> : null}
      {!sleutel ? (
        <div className="melding fout">De AI-dienst staat nog niet aan: de sleutel ontbreekt. Wat je hier zegt, wordt bewaard en gelezen zodra ze aanstaat.</div>
      ) : null}

      {regels.length === 0 ? (
        <div className="kaart">
          <p className="leeg">Nog niets gezegd. Probeer: “Finn heeft dinsdag zwemmen, zwemzak mee”.</p>
        </div>
      ) : (
        <ol className="gesprek" aria-label="Het gesprek">
          {regels.map((regel) => (regel.rol === "gebruiker" ? vanMij(regel) : vanDeHub(regel)))}
        </ol>
      )}
      <Ververs bezig={bezig} regels={regels.length} />

      <form action={stuurBerichtActie} className="kaart chatveld">
        <label htmlFor="bericht">Wat wil je zeggen of vragen</label>
        <textarea id="bericht" name="bericht" maxLength={MAX_BERICHT} placeholder="Zeg of plak iets…" />
        <Fotoveld />
        <div className="knoppenrij">
          <label className="keuzevak">
            <input type="checkbox" name="prive" value="ja" />
            Enkel voor mij
          </label>
          <button type="submit">Versturen</button>
        </div>
        <p className="hulp">Dit is jouw gesprek: {personen.filter((persoon) => persoon.soort === "volwassene" && persoon.id !== ik).map((persoon) => persoon.naam).join(" en ") || "niemand anders"} leest het niet. Wat de hub eruit onthoudt, is voor het gezin, tenzij je “enkel voor mij” aanduidt.</p>
      </form>

      {regels.length > 0 ? (
        <details className="meer-velden">
          <summary>Het gesprek leegmaken</summary>
          <form action={wisGesprekActie} className="kaart">
            <p className="hulp">De berichten verdwijnen uit dit scherm. Wat de hub onthield, blijft in Geheugen staan; een vraag of een praatje is helemaal weg.</p>
            <label className="keuzevak" style={{ marginBottom: 14 }}>
              <input type="checkbox" name="zeker" value="ja" />
              Ik weet het zeker
            </label>
            <button type="submit" className="gevaar">
              Leegmaken
            </button>
          </form>
        </details>
      ) : null}
    </>
  );
}
