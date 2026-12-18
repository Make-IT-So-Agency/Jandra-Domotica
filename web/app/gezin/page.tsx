import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { magWeigeren } from "@/lib/gezin/aanpassen";
import { FASENAMEN, dagTekst, dragernaam, vandaag, type Persoon, type Taak } from "@/lib/gezin/afspraak";
import { heeftSleutel } from "@/lib/gezin/ai/dienst";
import { lijstInstellingen } from "@/lib/gezin/ai/opslag";
import { MAX_BERICHT, verwerking, type Bewijs } from "@/lib/gezin/begrijpen";
import { fotosVan } from "@/lib/gezin/bijlagen-opslag";
import { GEHEUGEN, ondertitel, type Kaart } from "@/lib/gezin/geheugen";
import { kaartenMetNummers, priveKaarten } from "@/lib/gezin/geheugen-opslag";
import { lijstGesprek, type Gespreksregel } from "@/lib/gezin/gesprek-opslag";
import { ANTWOORDNAMEN, aangesproken, vraagstand, vraagzin } from "@/lib/gezin/gezinschat";
import { lijstGezinschat, lijstVragen, markeerGelezen, type Chatregel } from "@/lib/gezin/gezinschat-opslag";
import { lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { SIGNAALNAMEN, VANDAAG, knoppenVoor, wanneerKort } from "@/lib/gezin/signalen";
import { lijstPauzes, lijstVandaag } from "@/lib/gezin/signalen-opslag";
import { voegSamen } from "@/lib/gezin/stroom";
import { gezinslid } from "@/lib/toegang";

import { Bijblijven } from "./bijblijven";
import { beslisVoorstelActie as beslisEigenVoorstelActie, probeerOpnieuwActie, wisItemActie, zetItemZichtbaarActie } from "./chat/acties";
import { beslisVoorstelActie as beslisGezinsvoorstelActie, neemPuntActie, wisBerichtActie } from "./gezinschat/acties";
import { Icoon } from "./icoon";
import { Invoer } from "./invoer";
import { Kaartkop } from "./kaartkop";
import { Lade } from "./lade";
import { weigerToewijzingActie } from "./kaart-acties";
import { maakPriveActie } from "./stroom-acties";
import { antwoordVraagActie, bergVraagOpActie, reageerActie } from "./vandaag/acties";
import { Teller } from "./vandaag/teller";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { hernoem, noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
// Het begrijpen loopt na het antwoord aan de browser, in dezelfde functie.
export const maxDuration = 300;
export const metadata: Metadata = { title: "Gezin" };

const uur = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }).format(new Date(tijd));

/**
 * De stroom: het gezinsgesprek, je eigen gesprek met de hub en wat open staat,
 * op één pagina. Wat "enkel voor jou" is, haalt de pagina enkel voor jou op:
 * het staat tussen de rest, maar de ander krijgt het nooit te zien.
 */
export default async function Stroompagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const hub = await leesHub();
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;
  const ik = lid.persoon.id;
  const dag = vandaag();

  const [gezin, eigen, personen, taken, instellingen, pauzes, vragen] = await Promise.all([
    lijstGezinschat(),
    lijstGesprek(ik),
    lijstPersonen(),
    lijstTaken(),
    lijstInstellingen(),
    lijstPauzes(),
    lijstVragen(ik),
  ]);
  const [beeld, sleutel] = await Promise.all([lijstVandaag(lid.persoon, pauzes), heeftSleutel(instellingen.find((instelling) => instelling.werk === "lezen")!.dienst), markeerGelezen(ik)]);
  const stroom = voegSamen(gezin, eigen);

  const nummers = [
    ...gezin.flatMap((regel) => [...regel.bewijs.kaarten.map((kaart) => kaart.id), ...regel.bewijs.vergeten, ...regel.punten.map((punt) => punt.kaart_id)]),
    ...eigen.flatMap((regel) => [...regel.bewijs.kaarten.map((kaart) => kaart.id), ...regel.bewijs.dubbels, ...regel.bewijs.vergeten]),
  ];
  const [gevonden, fotos] = await Promise.all([kaartenMetNummers(ik, nummers), fotosVan(ik, [...new Set(eigen.map((regel) => regel.bron.id))])]);
  const kaart = new Map(gevonden.map((rij) => [rij.id, rij]));
  // Een kaart die intussen aangepast is, toont het gesprek zoals ze nu is: anders tik je op een knop van vroeger.
  for (let ronde = 0; ronde < 6; ronde += 1) {
    const opvolgers = [...new Set([...kaart.values()].map((rij) => rij.opgevolgd_door).filter((id): id is string => !!id && !kaart.has(id)))];
    if (opvolgers.length === 0) break;
    for (const rij of await kaartenMetNummers(ik, opvolgers)) kaart.set(rij.id, rij);
  }
  const nieuwste = (rij: Kaart): Kaart => {
    let nu = rij;
    for (let stap = 0; nu.opgevolgd_door && kaart.has(nu.opgevolgd_door) && stap < 50; stap += 1) nu = kaart.get(nu.opgevolgd_door)!;
    return nu;
  };
  const prive = await priveKaarten([...kaart.values()]);

  const naam = (id: string | null) => personen.find((persoon) => persoon.id === id)?.naam ?? "Iemand";
  const anderen = personen.filter((persoon) => persoon.soort === "volwassene" && persoon.id !== ik);
  const anderenTekst = anderen.map((persoon) => persoon.naam).join(" en ") || "het gezin";

  // Het eigen gesprek: is de hub nog bezig met een bericht?
  const beantwoord = new Set(eigen.filter((regel) => regel.rol === "hub").map((regel) => regel.bron.id));
  const nu = Date.now();
  const standen = new Map(
    eigen
      .filter((regel) => regel.rol === "gebruiker")
      .map((regel) => {
        const stand = verwerking(regel.bron, sleutel, nu);
        const wachtOpAntwoord = stand === "klaar" && !beantwoord.has(regel.bron.id) && nu - new Date(regel.created_at).getTime() < 5 * 60 * 1000;
        return [regel.id, wachtOpAntwoord ? ("bezig" as const) : stand];
      }),
  );
  // Het gezinsgesprek: wat de hub nog moet lezen.
  const ongelezenDoorHub = gezin.filter((regel) => regel.rol === "gebruiker" && regel.staat !== "klaar");
  const laatsteOngelezen = ongelezenDoorHub[ongelezenDoorHub.length - 1]?.id;
  const snel = [...standen.values()].includes("bezig") || ongelezenDoorHub.some((regel) => nu - new Date(regel.created_at).getTime() < 3 * 60 * 1000);

  // Wat open staat voor wie kijkt.
  const openSignalen = beeld.nu.filter((rij) => rij.signaal.dag <= dag);
  const metStand = vragen.map((vraag) => ({ vraag, stand: vraagstand(vraag, ik, dag) }));
  const aanMij = metStand.filter(({ stand }) => stand === "open");
  const beantwoordeVragen = metStand.filter(({ stand }) => stand === "beantwoord");
  // Eén regel per kaart: staat een kaart er twee keer (te doen én vervalt), dan is dat voor wie kijkt één ding.
  const openPunten: { rij: (typeof openSignalen)[number]; signalen: string[] }[] = [];
  for (const rij of openSignalen) {
    const bestaand = rij.kaart ? openPunten.find((punt) => punt.rij.kaart?.id === rij.kaart!.id) : undefined;
    if (!bestaand) openPunten.push({ rij, signalen: [rij.signaal.id] });
    else {
      bestaand.signalen.push(rij.signaal.id);
      // "Te doen" zegt het duidelijkst wat er verwacht wordt.
      if (rij.signaal.soort === "te_doen" && bestaand.rij.signaal.soort !== "te_doen") bestaand.rij = rij;
    }
  }
  const aantalOpen = openPunten.length + aanMij.length + beantwoordeVragen.length;

  const item = (rij: Kaart, opties: { extra?: string; zichtbaarheid: boolean }) => (
    <li key={rij.id}>
      <Kaartkop kaart={rij} onder={[opties.extra, ondertitel(rij, personen, dag), prive.has(rij.id) ? "enkel voor jou" : ""].filter(Boolean).join(" · ")} wie={{ personen, naar: "stroom" }} />
      {rij.citaat ? <q>{hernoem(rij.citaat, hub)}</q> : null}
      <div className="icoonrij">
        <Link href={`${GEHEUGEN}/kaart/${rij.id}`} className="icoonknop" aria-label={`Klopt niet: ${rij.titel} verbeteren`} title="Klopt niet: verbeteren">
          <Icoon naam="potlood" />
        </Link>
        {opties.zichtbaarheid ? (
          <form action={zetItemZichtbaarActie}>
            <input type="hidden" name="id" value={rij.id} />
            <input type="hidden" name="prive" value={prive.has(rij.id) ? "nee" : "ja"} />
            <button type="submit" className="icoonknop" aria-label={prive.has(rij.id) ? `${rij.titel} delen met het gezin` : `${rij.titel} enkel voor mij houden`} title={prive.has(rij.id) ? "Delen met het gezin" : "Enkel voor mij"}>
              <Icoon naam={prive.has(rij.id) ? "mensen" : "slot"} />
            </button>
          </form>
        ) : null}
        <form action={wisItemActie}>
          <input type="hidden" name="id" value={rij.id} />
          <button type="submit" className="icoonknop" aria-label={`${rij.titel} wissen`} title="Wissen">
            <Icoon naam="prullenbak" />
          </button>
        </form>
      </div>
    </li>
  );

  const voorstelblok = (bewijs: Bewijs, regelId: string, beslis: (formulier: FormData) => Promise<void>) => {
    const voorstel = bewijs.voorstel;
    if (!voorstel) return null;
    return (
      <>
        <h3>Voorstel: de afspraak wijzigen vanaf {dagTekst(voorstel.vanaf)}</h3>
        <ul className="bewijs">
          {voorstel.regels.map((wijziging) => (
            <li key={`${wijziging.taak_id}-${wijziging.fase}`}>
              <strong>{taken.find((taak: Taak) => taak.id === wijziging.taak_id)?.naam ?? "Een taak die niet meer bestaat"}</strong>
              <span className="hulp">
                {FASENAMEN[wijziging.fase].toLowerCase()}: {dragernaam(wijziging.van, personen)} → {dragernaam(wijziging.naar, personen)}
              </span>
            </li>
          ))}
        </ul>
        {voorstel.staat === "open" ? (
          <div className="knoppenrij">
            <form action={beslis}>
              <input type="hidden" name="id" value={regelId} />
              <input type="hidden" name="keuze" value="ja" />
              <button type="submit">Bevestigen</button>
            </form>
            <form action={beslis}>
              <input type="hidden" name="id" value={regelId} />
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
    );
  };

  const botsingen = (bewijs: Bewijs) =>
    bewijs.botsingen.length > 0 ? (
      <>
        <h3>Let op: dit botst</h3>
        <ul className="bewijs botsingen">
          {bewijs.botsingen.map((zin) => (
            <li key={zin}>{zin}</li>
          ))}
        </ul>
      </>
    ) : null;

  /* ---------------- het gezinsgesprek ---------------- */

  const gezinsbericht = (regel: Chatregel) => {
    const vanMij = regel.persoon_id === ik;
    return (
      <li key={`g-${regel.id}`} className={vanMij ? "beurt ik" : "beurt"}>
        <div className="ballon">
          {hernoem(regel.tekst, hub).split(/\n{2,}/).map((alinea, index) => (
            <p key={index}>{alinea}</p>
          ))}
        </div>
        <span className="hulp">
          {[
            vanMij ? "" : naam(regel.persoon_id),
            uur(regel.created_at),
            regel.staat === "bezig" || (regel.staat !== "klaar" && aangesproken(regel.tekst, hub.roep)) ? `${hub.de} leest het…` : regel.id === laatsteOngelezen ? (sleutel ? `${hub.de} leest mee zodra het even stil is` : "") : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {vanMij ? (
          <div className="icoonrij">
            <form action={maakPriveActie}>
              <input type="hidden" name="id" value={regel.id} />
              <button type="submit" className="icoonknop" aria-label="Maak dit bericht privé" title="Maak privé: haalt het weg bij de ander">
                <Icoon naam="slot" />
              </button>
            </form>
            {!regel.bron_id ? (
              <form action={wisBerichtActie}>
                <input type="hidden" name="id" value={regel.id} />
                <button type="submit" className="icoonknop" aria-label="Dit bericht wissen" title="Wissen">
                  <Icoon naam="prullenbak" />
                </button>
              </form>
            ) : null}
          </div>
        ) : null}
      </li>
    );
  };

  const gezinsantwoord = (regel: Chatregel) => {
    const gemaakt = regel.bewijs.kaarten.flatMap((rij) => (kaart.has(rij.id) ? [{ rij: nieuwste(kaart.get(rij.id)!), wat: rij.wat }] : []));
    const vergeten = regel.bewijs.vergeten.flatMap((id) => (kaart.has(id) ? [kaart.get(id)!] : []));
    const gewist = regel.bewijs.kaarten.length > 0 && gemaakt.length === 0;
    const niemand = regel.punten.filter((punt) => punt.soort === "niemand");
    return (
      <li key={`g-${regel.id}`} className="beurt hub">
        <div className="ballon">
          {regel.tekst ? hernoem(regel.tekst, hub).split(/\n+/).map((alinea, index) => <p key={index}>{alinea}</p>) : null}
          {niemand.length > 0 ? (
            <ul className="bewijs">
              {niemand.map((punt) => {
                const rij = kaart.get(punt.kaart_id);
                return (
                  <li key={`${punt.kaart_id}-${punt.dag}`}>
                    <strong>{punt.titel}</strong>
                    {punt.genomen ? (
                      <span className="hulp">{punt.genomen} neemt dit.</span>
                    ) : rij && !rij.opgevolgd_door && !rij.draagt_soort && !rij.herhaling ? (
                      <form action={neemPuntActie} className="knoppenrij">
                        <input type="hidden" name="id" value={regel.id} />
                        <input type="hidden" name="kaart" value={punt.kaart_id} />
                        <button type="submit" className="klein">
                          Ik neem het
                        </button>
                      </form>
                    ) : rij?.herhaling && !rij.draagt_soort ? (
                      <span className="hulp">
                        Dit komt terug: zeg hier wie het neemt, of pas het aan op de <Link href={`${GEHEUGEN}/kaart/${rij.id}`}>kaart</Link>.
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {gemaakt.length > 0 ? (
            <>
              <h3>Onthouden uit jullie gesprek</h3>
              <ul className="bewijs">{gemaakt.map(({ rij, wat }) => item(rij, { extra: wat === "bijgewerkt" ? "bijgewerkt" : undefined, zichtbaarheid: false }))}</ul>
            </>
          ) : null}
          {botsingen(regel.bewijs)}
          {vergeten.length > 0 ? (
            <>
              <h3>Willen jullie dit vergeten?</h3>
              <p className="hulp">{hub.De} wist niets zelf. Wissen kan je niet terugdraaien.</p>
              <ul className="bewijs">{vergeten.map((rij) => item(rij, { zichtbaarheid: false }))}</ul>
            </>
          ) : null}
          {voorstelblok(regel.bewijs, regel.id, beslisGezinsvoorstelActie)}
          {regel.toewijzing ? (
            magWeigeren(regel.toewijzing, ik) ? (
              <form action={weigerToewijzingActie} className="knoppenrij">
                <input type="hidden" name="id" value={regel.id} />
                <Link href={`${GEHEUGEN}/kaart/${regel.toewijzing.kaart_id}`} className="knop stil klein">
                  Bekijk
                </Link>
                <button type="submit" className="stil klein">
                  Dat gaat niet voor mij
                </button>
              </form>
            ) : regel.toewijzing.staat === "geweigerd" ? (
              <p className="hulp">{naam(regel.toewijzing.geweigerd_door ?? null)} kan dit niet nemen.</p>
            ) : null
          ) : null}
          {gewist ? <p className="hulp">Wat hier onthouden was, is gewist.</p> : null}
        </div>
        <span className="hulp">{hub.De} · {uur(regel.created_at)}</span>
      </li>
    );
  };

  /* ---------------- het eigen gesprek met de hub ---------------- */

  const eigenBericht = (regel: Gespreksregel) => {
    const stand = standen.get(regel.id) ?? "klaar";
    const beelden = fotos.filter((foto) => foto.bijlage.bron_id === regel.bron.id);
    const helemaalPrive = regel.bron.zichtbaar === "eigenaar";
    return (
      <li key={`e-${regel.id}`} className={helemaalPrive ? "beurt ik prive" : "beurt ik aan-hub"}>
        <div className="ballon">
          {regel.bron.tekst ? <p>{hernoem(regel.bron.tekst, hub)}</p> : null}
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
          {[uur(regel.created_at), helemaalPrive ? "enkel voor jou" : `aan ${hub.de} · ${anderenTekst} ziet enkel wat ${hub.de} eruit onthoudt`].join(" · ")}
        </span>
        {stand === "bezig" ? (
          <p className="hulp" role="status">
            {hub.De} leest het…
          </p>
        ) : null}
        {stand === "geen_sleutel" ? <p className="hulp">Bewaard. De AI-dienst staat nog niet aan; {hub.de} leest dit zodra ze aanstaat.</p> : null}
        {stand === "wacht" || stand === "mislukt" ? (
          <form action={probeerOpnieuwActie} className="melding fout">
            <input type="hidden" name="bron" value={regel.bron.id} />
            <span>
              {stand === "mislukt" ? "Niet verwerkt, na drie pogingen." : `Nog niet verwerkt. ${hub.De} probeert het vannacht opnieuw.`}
              {regel.bron.laatste_fout ? ` ${regel.bron.laatste_fout}` : ""} Je bericht is bewaard.
            </span>
            <button type="submit" className="stil klein">
              Nu opnieuw proberen
            </button>
          </form>
        ) : null}
      </li>
    );
  };

  const eigenAntwoord = (regel: Gespreksregel) => {
    const gemaakt = regel.bewijs.kaarten.flatMap((rij) => (kaart.has(rij.id) ? [{ rij: nieuwste(kaart.get(rij.id)!), wat: rij.wat }] : []));
    const dubbels = regel.bewijs.dubbels.flatMap((id) => (kaart.has(id) ? [kaart.get(id)!] : []));
    const vergeten = regel.bewijs.vergeten.flatMap((id) => (kaart.has(id) ? [kaart.get(id)!] : []));
    const gewist = regel.bewijs.kaarten.length > 0 && gemaakt.length === 0;
    const leeg = !regel.tekst && gemaakt.length === 0 && dubbels.length === 0 && vergeten.length === 0 && !regel.bewijs.voorstel && regel.bewijs.botsingen.length === 0;
    const helemaalPrive = regel.bron.zichtbaar === "eigenaar";
    return (
      <li key={`e-${regel.id}`} className={helemaalPrive ? "beurt hub prive" : "beurt hub aan-hub"}>
        <div className="ballon">
          {regel.tekst ? hernoem(regel.tekst, hub).split(/\n{2,}/).map((alinea, index) => <p key={index}>{alinea}</p>) : null}
          {gemaakt.length > 0 ? (
            <>
              <h3>Onthouden</h3>
              <ul className="bewijs">{gemaakt.map(({ rij, wat }) => item(rij, { extra: wat === "bijgewerkt" ? "bijgewerkt" : undefined, zichtbaarheid: true }))}</ul>
            </>
          ) : null}
          {botsingen(regel.bewijs)}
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
              <p className="hulp">{hub.De} wist niets zelf. Wissen kan je niet terugdraaien.</p>
              <ul className="bewijs">{vergeten.map((rij) => item(rij, { zichtbaarheid: true }))}</ul>
            </>
          ) : null}
          {voorstelblok(regel.bewijs, regel.id, beslisEigenVoorstelActie)}
          {gewist ? <p className="hulp">Wat hier onthouden was, is gewist.</p> : null}
          {leeg ? <p className="hulp">Gelezen. Er was niets te onthouden.</p> : null}
        </div>
        <span className="hulp">{hub.De} · {uur(regel.created_at)} · {helemaalPrive ? "enkel voor jou" : "enkel jij ziet dit antwoord"}</span>
      </li>
    );
  };

  /* ---------------- wat open staat ---------------- */

  const taaknaam = new Map(taken.map((taak) => [taak.id, taak.naam]));
  const wanneerVan = (persoonLijst: Persoon[], rij: (typeof openSignalen)[number]) => {
    const { signaal, kaart: bijKaart } = rij;
    // Kort: "te doen" spreekt in deze lijst vanzelf, en van de taak volstaat de naam zonder wat tussen haakjes staat.
    const taak = bijKaart?.taak_id ? (taaknaam.get(bijKaart.taak_id) ?? "").split(" (")[0] : "";
    return [signaal.soort === "te_doen" ? "" : SIGNAALNAMEN[signaal.soort], bijKaart?.wanneer ? wanneerKort(signaal.dag, dag) : "", bijKaart?.tijdstip?.slice(0, 5) ?? "", taak].filter(Boolean).join(" · ");
  };

  return (
    <div className="stroom">
      <Teller aantal={aantalOpen} />
      <h1 className="verborgen">Gezin</h1>

      <Lade
        aantal={aantalOpen}
        kop={aantalOpen === 0 ? "Niets open voor jou" : `Open voor jou · ${aantalOpen}`}
        eerste={aanMij[0] ? hernoem(vraagzin(aanMij[0].vraag, naam(aanMij[0].vraag.van_persoon_id)), hub) : (openSignalen[0]?.kaart?.titel ?? (openSignalen[0] ? hernoem(openSignalen[0].signaal.tekst, hub) : undefined))}
      >
        {aantalOpen === 0 ? (
          <p className="hulp">Alles is afgehandeld. Wat eraan komt, staat op <Link href={VANDAAG}>Vandaag</Link>.</p>
        ) : (
          <ul className="ladelijst">
            {aanMij.map(({ vraag }) => (
              <li key={vraag.id}>
                <div>
                  <strong>{hernoem(vraagzin(vraag, naam(vraag.van_persoon_id)), hub)}</strong>
                </div>
                <div className="knoppenrij">
                  {(["ja", "nee", "later"] as const).map((keuze, index) => (
                    <form action={antwoordVraagActie} key={keuze}>
                      <input type="hidden" name="naar" value="stroom" />
                      <input type="hidden" name="vraag" value={vraag.id} />
                      <input type="hidden" name="keuze" value={keuze} />
                      <button type="submit" className={index === 0 ? "klein" : "stil klein"}>
                        {keuze === "later" ? "Later" : keuze === "ja" ? "Ja" : "Nee"}
                      </button>
                    </form>
                  ))}
                </div>
              </li>
            ))}
            {beantwoordeVragen.map(({ vraag }) => (
              <li key={vraag.id}>
                <div>
                  <strong>
                    {naam(vraag.aan_persoon_id)} zei {vraag.antwoord === "ja" || vraag.antwoord === "nee" ? ANTWOORDNAMEN[vraag.antwoord] : "iets"}
                  </strong>
                  <span className="hulp">op je vraag: {hernoem(vraag.tekst, hub)}</span>
                </div>
                <form action={bergVraagOpActie} className="knoppenrij">
                  <input type="hidden" name="naar" value="stroom" />
                  <input type="hidden" name="vraag" value={vraag.id} />
                  <button type="submit" className="stil klein">
                    Gezien
                  </button>
                </form>
              </li>
            ))}
            {openPunten.map(({ rij, signalen }) => (
              <li key={rij.signaal.id}>
                <div>
                  {rij.kaart ? (
                    <Kaartkop kaart={rij.kaart} onder={wanneerVan(personen, rij)} wie={{ personen, naar: "stroom" }} />
                  ) : (
                    <>
                      <strong>{hernoem(rij.signaal.tekst, hub)}</strong>
                      <span className="hulp">{wanneerVan(personen, rij)}</span>
                    </>
                  )}
                </div>
                <div className="knoppenrij">
                  {knoppenVoor(rij.signaal.soort)
                    .slice(0, 2)
                    .map((knop, index) => (
                      <form action={reageerActie} key={knop.reactie}>
                        <input type="hidden" name="naar" value="stroom" />
                        {signalen.map((id) => (
                          <input key={id} type="hidden" name="signaal" value={id} />
                        ))}
                        <input type="hidden" name="reactie" value={knop.reactie} />
                        <button type="submit" className={index === 0 ? "klein" : "stil klein"}>
                          {knop.naam}
                        </button>
                      </form>
                    ))}
                </div>
              </li>
            ))}
          </ul>
        )}
        {aantalOpen > 0 ? (
          <p className="hulp">
            Meer keuzes, en wat eraan komt: <Link href={VANDAAG}>Vandaag</Link>.
          </p>
        ) : null}
      </Lade>

      <div className="stroomkolom">

      {melding ? <div className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</div> : null}
      {!sleutel ? <div className="melding fout">De AI-dienst staat nog niet aan: de sleutel ontbreekt. Wat je hier zegt, komt gewoon aan; {hub.de} leest het zodra ze aanstaat.</div> : null}

      {stroom.length === 0 ? (
        <div className="kaart">
          <p className="leeg">Nog niets gezegd. Probeer: “Finn heeft dinsdag zwemmen, zwemzak mee”.</p>
        </div>
      ) : (
        <ol className="gesprek" aria-label="Het gesprek">
          {stroom.map((rij) =>
            rij.soort === "gezin"
              ? rij.regel.rol === "gebruiker"
                ? gezinsbericht(rij.regel)
                : gezinsantwoord(rij.regel)
              : rij.regel.rol === "gebruiker"
                ? eigenBericht(rij.regel)
                : eigenAntwoord(rij.regel),
          )}
        </ol>
      )}

      <Invoer max={MAX_BERICHT} anderen={anderenTekst} namen={anderen.map((persoon) => persoon.naam)} />
      <Bijblijven regels={stroom.length} snel={snel} />
      </div>
    </div>
  );
}
