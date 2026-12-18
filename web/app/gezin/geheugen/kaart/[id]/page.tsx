import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { GeenToegang } from "@/components/geen-toegang";
import { veldenVan, veldenVoor } from "@/lib/gezin/aanpassen";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import {
  GEHEUGEN,
  HERHALINGEN,
  HERHALINGNAMEN,
  KAARTSOORTNAMEN,
  KANAALNAMEN,
  VERTROUWENNAMEN,
  ZEKERHEIDNAMEN,
  dagVoluit,
  draagtTekst,
  leesExtra,
  leesLinks,
  isVoorbij,
  magZichtbaarheidKiezen,
  ondertitel,
  wanneerTekst,
} from "@/lib/gezin/geheugen";
import { fotosVan } from "@/lib/gezin/bijlagen-opslag";
import { bronVan, dingenVanKaart, vorigeVersies, zoekKaart } from "@/lib/gezin/geheugen-opslag";
import { lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { gezinslid } from "@/lib/toegang";

import { pasVeldAanActie, verbeterInTaalActie, zetTerugActie } from "../../../kaart-acties";
import { koppelDingActie, ontkoppelDingActie, verbeterKaartActie, wisFotoActie, wisKaartActie, zetZichtbaarActie } from "../../acties";
import { Kaartvelden } from "../../kaartvelden";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { hernoem, noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
// "Klopt er iets niet?" wacht op het antwoord van de AI-dienst.
export const maxDuration = 120;
export const metadata: Metadata = { title: "Kaart" };

function moment(tijd: string): string {
  return new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long", timeStyle: "short" }).format(new Date(tijd));
}

export default async function Kaartpagina({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const hub = await leesHub();
  const [{ id }, { melding, soort }] = await Promise.all([params, searchParams]);
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const kaart = await zoekKaart(lid.persoon.id, id);
  if (!kaart) notFound();

  const [personen, taken, bron, dingen, versies] = await Promise.all([
    lijstPersonen(),
    lijstTaken(),
    bronVan(lid.persoon.id, kaart),
    dingenVanKaart(lid.persoon.id, kaart.id),
    vorigeVersies(lid.persoon.id, kaart),
  ]);
  if (!bron) notFound();

  // De foto's hangen aan de bron waarmee ze binnenkwamen; na een verbetering is dat die van een vorige versie.
  const fotos = await fotosVan(lid.persoon.id, [...new Set([kaart.bron_id, ...versies.map((versie) => versie.bron_id)])]);

  const dag = vandaag();
  const taak = taken.find((kandidaat) => kandidaat.id === kaart.taak_id);
  const prive = bron.zichtbaar === "eigenaar";
  const vanWie = personen.find((persoon) => persoon.id === bron.van_persoon_id)?.naam ?? bron.afzender ?? "onbekend";
  const extra = leesExtra(kaart.kenmerken, personen);
  const velden = veldenVoor(kaart.soort);
  const volwassenen = personen.filter((persoon) => persoon.soort === "volwassene");
  const nu = veldenVan(kaart, dingen.map((ding) => ding.naam), personen);
  const feiten: [string, string][] = [
    ["Wat", KAARTSOORTNAMEN[kaart.soort]],
    ["Wanneer", wanneerTekst(kaart)],
    ["Taak", taak?.naam ?? ""],
    ["Draagt", draagtTekst(kaart, personen)],
    ["Rijdt", personen.find((persoon) => persoon.id === extra.rijdt)?.naam ?? ""],
    ["Mee", extra.mee.join(", ")],
    ["Vervalt op", kaart.vervalt_op ? dagVoluit(kaart.vervalt_op) : ""],
    ["Zekerheid", ZEKERHEIDNAMEN[kaart.zekerheid]],
    ["Geldig", `vanaf ${dagTekst(kaart.geldig_van)}${kaart.geldig_tot ? ` tot en met ${dagTekst(kaart.geldig_tot)}` : ""}`],
  ];

  return (
    <>
      <p className="hulp" style={{ marginBottom: 4 }}>
        <Link href={GEHEUGEN}>← Geheugen</Link>
      </p>
      <h1>{kaart.titel}</h1>
      <p className="inleiding">
        {prive ? <span className="label-vlag let-op">enkel voor jou</span> : null} {ondertitel(kaart, personen, dag)}
      </p>

      {melding ? <div className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</div> : null}

      {kaart.opgevolgd_door ? (
        <div className="melding fout">
          Zo was het vroeger. <Link href={`${GEHEUGEN}/kaart/${kaart.opgevolgd_door}`}>Bekijk hoe het nu is</Link>.
        </div>
      ) : null}

      {!kaart.opgevolgd_door ? (
        <>
          <section className="kaart aanpassen" aria-labelledby="aanpassen">
            <h2 id="aanpassen">Aanpassen</h2>
            {velden.includes("draagt") ? (
              <div className="aanpasrij">
                <span className="aanpasnaam">Wie draagt het</span>
                <div className="keuzeknoppen">
                  {[...volwassenen.map((persoon) => ({ waarde: persoon.id, naam: persoon.naam })), { waarde: "samen", naam: "Samen" }, { waarde: "", naam: "Niemand" }].map((keuze) => (
                    <form action={pasVeldAanActie} key={keuze.waarde || "niemand"}>
                      <input type="hidden" name="kaart" value={kaart.id} />
                      <input type="hidden" name="veld" value="draagt" />
                      <input type="hidden" name="draagt" value={keuze.waarde} />
                      <button type="submit" className={nu.draagt === keuze.waarde ? "klein gekozen" : "stil klein"} aria-pressed={nu.draagt === keuze.waarde}>
                        {keuze.naam}
                      </button>
                    </form>
                  ))}
                </div>
              </div>
            ) : null}
            {velden.includes("wanneer") ? (
              <form action={pasVeldAanActie} className="aanpasrij">
                <input type="hidden" name="kaart" value={kaart.id} />
                <input type="hidden" name="veld" value="wanneer" />
                <label className="aanpasnaam" htmlFor="pas-wanneer">
                  Wanneer
                </label>
                <div className="aanpasveld">
                  <input id="pas-wanneer" name="wanneer" type="date" defaultValue={nu.wanneer} />
                  <input name="tijdstip" type="time" defaultValue={nu.tijdstip} aria-label="Uur" />
                  <button type="submit" className="stil klein">
                    Bewaren
                  </button>
                </div>
              </form>
            ) : null}
            {velden.includes("herhaling") ? (
              <form action={pasVeldAanActie} className="aanpasrij">
                <input type="hidden" name="kaart" value={kaart.id} />
                <input type="hidden" name="veld" value="herhaling" />
                <label className="aanpasnaam" htmlFor="pas-herhaling">
                  Komt terug
                </label>
                <div className="aanpasveld">
                  <select id="pas-herhaling" name="herhaling" defaultValue={nu.herhaling}>
                    <option value="">niet</option>
                    {HERHALINGEN.map((herhaling) => (
                      <option key={herhaling} value={herhaling}>
                        {HERHALINGNAMEN[herhaling]}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="stil klein">
                    Bewaren
                  </button>
                </div>
              </form>
            ) : null}
            {velden.includes("rijdt") ? (
              <div className="aanpasrij">
                <span className="aanpasnaam">Wie rijdt</span>
                <div className="keuzeknoppen">
                  {[...volwassenen.map((persoon) => ({ waarde: persoon.id, naam: persoon.naam })), { waarde: "", naam: "Niemand" }].map((keuze) => (
                    <form action={pasVeldAanActie} key={keuze.waarde || "niemand"}>
                      <input type="hidden" name="kaart" value={kaart.id} />
                      <input type="hidden" name="veld" value="rijdt" />
                      <input type="hidden" name="rijdt" value={keuze.waarde} />
                      <button type="submit" className={nu.rijdt === keuze.waarde ? "klein gekozen" : "stil klein"} aria-pressed={nu.rijdt === keuze.waarde}>
                        {keuze.naam}
                      </button>
                    </form>
                  ))}
                </div>
              </div>
            ) : null}
            {velden.includes("mee") ? (
              <form action={pasVeldAanActie} className="aanpasrij">
                <input type="hidden" name="kaart" value={kaart.id} />
                <input type="hidden" name="veld" value="mee" />
                <label className="aanpasnaam" htmlFor="pas-mee">
                  Wat mee moet
                </label>
                <div className="aanpasveld">
                  <input id="pas-mee" name="mee" defaultValue={nu.mee} placeholder="zwemzak, handdoek" />
                  <button type="submit" className="stil klein">
                    Bewaren
                  </button>
                </div>
              </form>
            ) : null}
            <form action={pasVeldAanActie} className="aanpasrij">
              <input type="hidden" name="kaart" value={kaart.id} />
              <input type="hidden" name="veld" value="titel" />
              <label className="aanpasnaam" htmlFor="pas-titel">
                Titel
              </label>
              <div className="aanpasveld">
                <input id="pas-titel" name="titel" required maxLength={200} defaultValue={kaart.titel} />
                <button type="submit" className="stil klein">
                  Bewaren
                </button>
              </div>
            </form>
            <form action={pasVeldAanActie} className="aanpasrij">
              <input type="hidden" name="kaart" value={kaart.id} />
              <input type="hidden" name="veld" value="tekst" />
              <label className="aanpasnaam" htmlFor="pas-tekst">
                Uitleg
              </label>
              <div className="aanpasveld">
                <textarea id="pas-tekst" name="tekst" maxLength={4000} defaultValue={kaart.tekst} rows={2} />
                <button type="submit" className="stil klein">
                  Bewaren
                </button>
              </div>
            </form>
            {versies.length > 0 ? (
              <form action={zetTerugActie} className="aanpasrij terugzetten">
                <input type="hidden" name="kaart" value={kaart.id} />
                <span className="hulp">Laatste aanpassing niet goed?</span>
                <button type="submit" className="stil klein">
                  Zet terug zoals het was
                </button>
              </form>
            ) : null}
          </section>

          <form action={verbeterInTaalActie} className="kaart" aria-labelledby="kloptniet">
            <input type="hidden" name="kaart" value={kaart.id} />
            <h2 id="kloptniet">Klopt er iets niet?</h2>
            <label htmlFor="klopt-zin" className="verborgen">
              Wat klopt er niet
            </label>
            <textarea id="klopt-zin" name="zin" required maxLength={1000} rows={2} placeholder="Het is woensdag, niet dinsdag" />
            <p className="hulp">Zeg het in je eigen woorden. {hub.De} past de kaart aan en toont wat er wijzigde; je kan het daarna terugzetten. Dat duurt enkele seconden.</p>
            <button type="submit">Laat {hub.de} het aanpassen</button>
          </form>
        </>
      ) : null}

      <div className="kaart">
        <dl className="feiten">
          {feiten
            .filter(([, waarde]) => waarde)
            .map(([naam, waarde]) => (
              <div key={naam}>
                <dt>{naam}</dt>
                <dd>{waarde}</dd>
              </div>
            ))}
        </dl>
        {kaart.tekst ? <p style={{ whiteSpace: "pre-wrap" }}>{kaart.tekst}</p> : null}
        {leesLinks(kaart.kenmerken).length > 0 ? (
          <p className="kaartlinks">
            {leesLinks(kaart.kenmerken).map((link) => (
              <a key={link.url} className="knop stil klein" href={link.url} target="_blank" rel="noopener noreferrer">
                Open: {link.tekst}
              </a>
            ))}
          </p>
        ) : null}
      </div>


      <details className="meer-velden kaartmeer">
        <summary>Meer: de bron, waarover het gaat, hoe het vroeger was, wissen</summary>
      <h2>Bron</h2>
      <div className="kaart">
        {kaart.citaat ? <blockquote className="citaat">{hernoem(kaart.citaat, hub)}</blockquote> : null}
        <p className="hulp">
          {vanWie}, {KANAALNAMEN[bron.kanaal]} op {moment(bron.created_at)} · {VERTROUWENNAMEN[bron.vertrouwen]}
          {bron.soort === "verbetering" ? " · een verbetering" : ""}
        </p>
        {bron.tekst && bron.tekst !== kaart.citaat ? (
          <details>
            <summary>De volledige bron</summary>
            <p style={{ whiteSpace: "pre-wrap" }}>{hernoem(bron.tekst, hub)}</p>
          </details>
        ) : null}
        {fotos.length > 0 ? (
          <ul className="fotorij groot" aria-label="Foto's bij de bron">
            {fotos.map((foto, index) => (
              <li key={foto.bijlage.id}>
                <a href={foto.url} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- een link naar de privé-opslag die na tien minuten vervalt */}
                  <img src={foto.url} alt={`Foto ${index + 1} bij deze bron`} loading="lazy" />
                </a>
                {foto.eigen ? (
                  <form action={wisFotoActie}>
                    <input type="hidden" name="id" value={kaart.id} />
                    <input type="hidden" name="foto" value={foto.bijlage.id} />
                    <button type="submit" className="stil klein" aria-label={`Foto ${index + 1} wissen`}>
                      Foto wissen
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {magZichtbaarheidKiezen(bron, lid.persoon.id) ? (
          <form action={zetZichtbaarActie} className="knoppenrij" style={{ marginTop: 12 }}>
            <input type="hidden" name="id" value={kaart.id} />
            <input type="hidden" name="prive" value={prive ? "nee" : "ja"} />
            <button type="submit" className="stil">
              {prive ? "Delen met het gezin" : "Enkel voor mij"}
            </button>
            <span className="hulp">
              {prive ? "Nu ziet enkel jij dit, ook bij zoeken." : `Dan ziet de ander dit niet meer: niet hier, niet bij zoeken, niet in een antwoord van ${hub.de}.`}
            </span>
          </form>
        ) : null}
      </div>

      <h2>Gaat over</h2>
      <div className="kaart">
        {dingen.length === 0 ? <p className="leeg">Nog aan geen enkel ding gekoppeld.</p> : null}
        <ul className="dingenrij">
          {dingen.map((ding) => (
            <li key={ding.id}>
              <Link href={`${GEHEUGEN}/ding/${ding.id}`}>{ding.naam}</Link>
              <form action={ontkoppelDingActie}>
                <input type="hidden" name="id" value={kaart.id} />
                <input type="hidden" name="ding" value={ding.id} />
                <button type="submit" className="stil klein" aria-label={`${ding.naam} loskoppelen`}>
                  ×
                </button>
              </form>
            </li>
          ))}
        </ul>
        <form action={koppelDingActie} className="knoppenrij filter">
          <input type="hidden" name="id" value={kaart.id} />
          <input name="naam" maxLength={80} placeholder="Naam van een ding" aria-label="Naam van een ding" required />
          <button type="submit" className="stil">
            Koppelen
          </button>
        </form>
      </div>

      {!kaart.opgevolgd_door ? (
        <>
          <h2>Alles tegelijk aanpassen</h2>
          <form action={verbeterKaartActie} className="kaart">
            <input type="hidden" name="id" value={kaart.id} />
            <div style={{ marginBottom: 14 }}>
              <label htmlFor="beter-zin">Waarom pas je dit aan</label>
              <textarea id="beter-zin" name="zin" required maxLength={4000} placeholder="Het is woensdag, niet dinsdag" />
              <p className="hulp">Voor als je veel tegelijk wil wijzigen. Je uitleg blijft bewaard, en de kaart van nu ook.</p>
            </div>
            <div className="veldenrij">
              <div>
                <label htmlFor="beter-titel">Titel</label>
                <input id="beter-titel" name="titel" required maxLength={200} defaultValue={kaart.titel} />
              </div>
            </div>
            <div style={{ marginBottom: 14 }}>
              <label htmlFor="beter-tekst">Meer uitleg</label>
              <textarea id="beter-tekst" name="tekst" maxLength={4000} defaultValue={kaart.tekst} />
            </div>
            <Kaartvelden voor="beter" kaart={kaart} dingen={dingen.map((ding) => ding.naam).join(", ")} personen={personen} taken={taken} />
            <button type="submit">Bewaren</button>
          </form>
        </>
      ) : null}

      {versies.length > 0 ? (
        <>
          <h2>Hoe het vroeger was</h2>
          <ul className="geheugenlijst">
            {versies.map((versie) => (
              <li key={versie.id}>
                <Link href={`${GEHEUGEN}/kaart/${versie.id}`}>
                  <strong>{versie.titel}</strong>
                  <span>
                    {dagTekst(versie.geldig_van)}
                    {versie.geldig_tot ? ` tot en met ${dagTekst(versie.geldig_tot)}` : ""} · {isVoorbij(versie, dag) ? "vervangen" : "geldt"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h2>Wissen</h2>
      <form action={wisKaartActie} className="kaart">
        <input type="hidden" name="id" value={kaart.id} />
        <p className="hulp" style={{ marginTop: 0 }}>
          Wissen is echt weg: deze kaart, al haar versies, en de bron met haar foto&apos;s als er geen andere kaart meer aan hangt. Dat kan je niet terugdraaien.
        </p>
        <label className="keuzevak" style={{ marginBottom: 14 }}>
          <input type="checkbox" name="zeker" value="ja" required />
          Ik weet het zeker
        </label>
        <button type="submit" className="gevaar">
          Wissen
        </button>
      </form>
      </details>
    </>
  );
}
