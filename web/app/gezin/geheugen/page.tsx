import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { vandaag } from "@/lib/gezin/afspraak";
import { nazichtTekst } from "@/lib/gezin/bijlagen";
import { laatsteNazicht } from "@/lib/gezin/bijlagen-opslag";
import { GEHEUGEN, KAARTSOORTEN, KAARTSOORTFILTERS, isKaartsoort, ondertitel } from "@/lib/gezin/geheugen";
import { lijstDingen, lijstKaarten, priveKaarten } from "@/lib/gezin/geheugen-opslag";
import { lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { gezinslid } from "@/lib/toegang";

import { voegKaartToeActie } from "./acties";
import { Fotoveld } from "./fotoveld";
import { Kaartvelden } from "./kaartvelden";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Geheugen" };

export default async function Geheugenpagina({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; toon?: string; voorbij?: string; melding?: string; soort?: string }>;
}) {
  const hub = await leesHub();
  const { q, toon, voorbij, melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const zoek = (q ?? "").trim().slice(0, 100);
  const ookVoorbij = voorbij === "ja";
  const filter = toon === "dingen" ? "dingen" : toon && isKaartsoort(toon) ? toon : "alles";
  const dag = vandaag();

  const [personen, taken, kaarten, dingen, nazicht] = await Promise.all([
    lijstPersonen(),
    lijstTaken(),
    filter === "dingen" ? [] : lijstKaarten(lid.persoon.id, { zoek, ookVoorbij, soort: filter === "alles" ? undefined : filter }),
    filter === "dingen" || (filter === "alles" && zoek) ? lijstDingen(lid.persoon.id, zoek) : [],
    laatsteNazicht(),
  ]);

  const prive = await priveKaarten(kaarten);

  const pad = (naar: string) => {
    const vraag = new URLSearchParams();
    if (zoek) vraag.set("q", zoek);
    if (naar !== "alles") vraag.set("toon", naar);
    if (ookVoorbij && naar !== "dingen") vraag.set("voorbij", "ja");
    const tekst = vraag.toString();
    return tekst ? `${GEHEUGEN}?${tekst}` : GEHEUGEN;
  };

  return (
    <>
      <h1>Geheugen</h1>
      <p className="inleiding">Alles wat {hub.de} weet: na te kijken, te verbeteren en te wissen, tot op de bron.</p>

      {melding ? <div className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</div> : null}

      <form method="get" action={GEHEUGEN} className="knoppenrij filter geheugen-zoek" role="search">
        <input type="search" name="q" defaultValue={zoek} placeholder="Zoek, bijvoorbeeld zwemmen" aria-label="Zoeken in het geheugen" maxLength={100} />
        {filter !== "alles" ? <input type="hidden" name="toon" value={filter} /> : null}
        {filter !== "dingen" ? (
          <label className="keuzevak">
            <input type="checkbox" name="voorbij" value="ja" defaultChecked={ookVoorbij} />
            ook wat voorbij is
          </label>
        ) : null}
        <button type="submit">Zoeken</button>
      </form>

      <nav className="tabs" aria-label="Soort">
        <Link href={pad("alles")} className={filter === "alles" ? "actief" : undefined}>
          Alles
        </Link>
        {KAARTSOORTEN.map((kaartsoort) => (
          <Link key={kaartsoort} href={pad(kaartsoort)} className={filter === kaartsoort ? "actief" : undefined}>
            {KAARTSOORTFILTERS[kaartsoort]}
          </Link>
        ))}
        <Link href={pad("dingen")} className={filter === "dingen" ? "actief" : undefined}>
          Dingen
        </Link>
      </nav>

      {filter !== "dingen" ? (
        kaarten.length === 0 ? (
          <div className="kaart">
            <p className="leeg">{zoek ? `Niets gevonden voor “${zoek}”.` : "Hier staat nog niets. Voeg hieronder iets toe."}</p>
          </div>
        ) : (
          <ul className="geheugenlijst" aria-label="Kaarten">
            {kaarten.map((kaart) => (
              <li key={kaart.id}>
                <Link href={`${GEHEUGEN}/kaart/${kaart.id}`}>
                  <strong>{kaart.titel}</strong>
                  <span>
                    {ondertitel(kaart, personen, dag)}
                    {prive.has(kaart.id) ? " · enkel voor jou" : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : null}

      {dingen.length > 0 ? (
        <>
          {filter === "alles" ? <h2>Dingen</h2> : null}
          <ul className="geheugenlijst" aria-label="Dingen">
            {dingen.map((ding) => (
              <li key={ding.id}>
                <Link href={`${GEHEUGEN}/ding/${ding.id}`}>
                  <strong>{ding.naam}</strong>
                  <span>
                    {[
                      `ding${ding.soort ? `: ${ding.soort}` : ""}`,
                      ding.kaarten === 1 ? "1 kaart" : `${ding.kaarten} kaarten`,
                      [...ding.bijnamen, ...ding.opgegaan].length > 0 ? `ook: ${[...ding.bijnamen, ...ding.opgegaan].join(", ")}` : "",
                      ding.prive ? "enkel voor jou" : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : filter === "dingen" ? (
        <div className="kaart">
          <p className="leeg">{zoek ? `Geen ding gevonden voor “${zoek}”.` : "Er zijn nog geen dingen. Ze ontstaan als een kaart ergens over gaat."}</p>
        </div>
      ) : null}

      <h2>Iets toevoegen</h2>
      <form action={voegKaartToeActie} className="kaart">
        <div style={{ marginBottom: 14 }}>
          <label htmlFor="nieuw-zin">Wat moet {hub.de} onthouden</label>
          <textarea id="nieuw-zin" name="zin" required maxLength={4000} placeholder="Finn heeft dinsdag zwemmen, zwemzak mee" />
          <p className="hulp">Zo blijft het bewaard als bron. De eerste regel wordt de titel. Zonder meer is het een weetje.</p>
        </div>
        <Fotoveld />
        <details className="meer-velden">
          <summary>Meer aangeven: wat het is, wanneer, wie het draagt</summary>
          <Kaartvelden voor="nieuw" personen={personen} taken={taken} />
        </details>
        <label className="keuzevak" style={{ marginBottom: 14 }}>
          <input type="checkbox" name="prive" value="ja" />
          Enkel voor mij
        </label>
        <button type="submit">Onthouden</button>
      </form>

      <p className="hulp">
        {nazichtTekst(nazicht, (tijd) =>
          new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long", timeStyle: "short" }).format(new Date(tijd)),
        )}
      </p>
    </>
  );
}
