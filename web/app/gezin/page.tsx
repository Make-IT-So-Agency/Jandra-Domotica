import type { Metadata } from "next";
import Link from "next/link";

import { Check, Clock, Lock, Pencil, Trash2, Users, X } from "lucide-react";

import { GeenToegang } from "@/components/geen-toegang";
import { Ballon, Ballonkop, Dagscheiding } from "@/components/jandra/ballon";
import { Icoonknop } from "@/components/jandra/icoonknop";
import { Kaartlijst, Kaartrij } from "@/components/jandra/kaartrij";
import { Melding } from "@/components/jandra/melding";
import { Planrij, Vinkrondje } from "@/components/jandra/planrij";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { magWeigeren } from "@/lib/gezin/aanpassen";
import { FASENAMEN, dagTekst, dragernaam, vandaag, type Persoon, type Taak } from "@/lib/gezin/afspraak";
import { heeftSleutel } from "@/lib/gezin/ai/dienst";
import { lijstInstellingen } from "@/lib/gezin/ai/opslag";
import { MAX_BERICHT, verwerking, type Bewijs } from "@/lib/gezin/begrijpen";
import { fotosVan } from "@/lib/gezin/bijlagen-opslag";
import { GEHEUGEN, leesLinks, ondertitel, type Kaart } from "@/lib/gezin/geheugen";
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
import { Dragerknop } from "./dragerknop";
import { Invoer } from "./invoer";
import { Lade } from "./lade";
import { Rijmenu } from "./planning/rijmenu";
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

const uur = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", timeStyle: "short" }).format(new Date(tijd));
const dagVan = (tijd: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date(tijd));
const dagnaam = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", weekday: "long", day: "numeric", month: "long" }).format(new Date(tijd));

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

  const kleur = (id: string | null) => personen.find((persoon) => persoon.id === id)?.kleur ?? null;
  /** Het knopje met wie een kaart draagt: tik en kies iemand anders. */
  const drager = (rij: Kaart) => <Dragerknop kaart={rij} personen={personen} naar="stroom" />;
  const tekst = (inhoud: string, per: RegExp) => hernoem(inhoud, hub).split(per).map((alinea, index) => <p key={index}>{alinea}</p>);

  const item = (rij: Kaart, opties: { extra?: string; zichtbaarheid: boolean }) => (
    <Kaartrij
      key={rij.id}
      titel={rij.titel}
      href={`${GEHEUGEN}/kaart/${rij.id}`}
      onder={[opties.extra, ondertitel(rij, personen, dag), prive.has(rij.id) ? "enkel voor jou" : ""].filter(Boolean).join(" · ")}
      citaat={rij.citaat ? hernoem(rij.citaat, hub) : undefined}
      links={leesLinks(rij.kenmerken)}
      wie={drager(rij)}
      acties={
        <>
          <Link href={`${GEHEUGEN}/kaart/${rij.id}`} className={buttonVariants({ variant: "ghost", size: "icon-sm", className: "text-muted-foreground" })} aria-label={`${rij.titel} aanpassen`} title="Aanpassen">
            <Pencil />
          </Link>
          {opties.zichtbaarheid ? (
            <form action={zetItemZichtbaarActie}>
              <input type="hidden" name="id" value={rij.id} />
              <input type="hidden" name="prive" value={prive.has(rij.id) ? "nee" : "ja"} />
              <Icoonknop type="submit" wat={prive.has(rij.id) ? `${rij.titel} delen met het gezin` : `${rij.titel} enkel voor mij houden`}>
                {prive.has(rij.id) ? <Users /> : <Lock />}
              </Icoonknop>
            </form>
          ) : null}
          <form action={wisItemActie}>
            <input type="hidden" name="id" value={rij.id} />
            <Icoonknop type="submit" wat={`${rij.titel} wissen`}>
              <Trash2 />
            </Icoonknop>
          </form>
        </>
      }
    />
  );

  const hulp = "text-xs text-muted-foreground";
  const rond = "grid size-9 shrink-0 place-items-center rounded-full border bg-vlak outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50";

  const voorstelblok = (bewijs: Bewijs, regelId: string, beslis: (formulier: FormData) => Promise<void>) => {
    const voorstel = bewijs.voorstel;
    if (!voorstel) return null;
    return (
      <>
        <Ballonkop>Voorstel: de afspraak wijzigen vanaf {dagTekst(voorstel.vanaf)}</Ballonkop>
        <Kaartlijst>
          {voorstel.regels.map((wijziging) => (
            <Kaartrij
              key={`${wijziging.taak_id}-${wijziging.fase}`}
              titel={taken.find((taak: Taak) => taak.id === wijziging.taak_id)?.naam ?? "Een taak die niet meer bestaat"}
              onder={`${FASENAMEN[wijziging.fase].toLowerCase()}: ${dragernaam(wijziging.van, personen)} → ${dragernaam(wijziging.naar, personen)}`}
            />
          ))}
        </Kaartlijst>
        {voorstel.staat === "open" ? (
          <div className="flex flex-wrap gap-2">
            <form action={beslis}>
              <input type="hidden" name="id" value={regelId} />
              <input type="hidden" name="keuze" value="ja" />
              <Button type="submit" size="sm">
                Bevestigen
              </Button>
            </form>
            <form action={beslis}>
              <input type="hidden" name="id" value={regelId} />
              <input type="hidden" name="keuze" value="nee" />
              <Button type="submit" size="sm" variant="outline">
                Niet doen
              </Button>
            </form>
          </div>
        ) : (
          <p className={hulp}>{voorstel.staat === "bevestigd" ? "Bevestigd: de afspraak is gewijzigd." : "Niet gedaan: de afspraak bleef zoals ze was."}</p>
        )}
      </>
    );
  };

  const botsingen = (bewijs: Bewijs) =>
    bewijs.botsingen.length > 0 ? (
      <>
        <Ballonkop letOp>Let op: dit botst</Ballonkop>
        <ul className="flex flex-col gap-1 rounded-xl border border-let-op/30 bg-let-op-zacht p-3 text-sm">
          {bewijs.botsingen.map((zin) => (
            <li key={zin}>{zin}</li>
          ))}
        </ul>
      </>
    ) : null;

  /* ---------------- het gezinsgesprek ---------------- */

  const gezinsbericht = (regel: Chatregel) => {
    const vanMij = regel.persoon_id === ik;
    const leest = regel.staat === "bezig" || (regel.staat !== "klaar" && aangesproken(regel.tekst, hub.roep)) ? `${hub.de} leest het…` : regel.id === laatsteOngelezen ? (sleutel ? `${hub.de} leest mee zodra het even stil is` : "") : "";
    return (
      <Ballon
        key={`g-${regel.id}`}
        kant={vanMij ? "ik" : "ander"}
        naam={naam(regel.persoon_id)}
        kleur={kleur(regel.persoon_id)}
        tijd={uur(regel.created_at)}
        noot={leest || undefined}
        acties={
          vanMij ? (
            <>
              <form action={maakPriveActie}>
                <input type="hidden" name="id" value={regel.id} />
                <Icoonknop type="submit" wat="Maak privé: haalt het weg bij de ander">
                  <Lock />
                </Icoonknop>
              </form>
              {!regel.bron_id ? (
                <form action={wisBerichtActie}>
                  <input type="hidden" name="id" value={regel.id} />
                  <Icoonknop type="submit" wat="Dit bericht wissen">
                    <Trash2 />
                  </Icoonknop>
                </form>
              ) : null}
            </>
          ) : undefined
        }
      >
        {tekst(regel.tekst, /\n{2,}/)}
      </Ballon>
    );
  };

  const gezinsantwoord = (regel: Chatregel) => {
    const gemaakt = regel.bewijs.kaarten.flatMap((rij) => (kaart.has(rij.id) ? [{ rij: nieuwste(kaart.get(rij.id)!), wat: rij.wat }] : []));
    const vergeten = regel.bewijs.vergeten.flatMap((id) => (kaart.has(id) ? [kaart.get(id)!] : []));
    const gewist = regel.bewijs.kaarten.length > 0 && gemaakt.length === 0;
    const niemand = regel.punten.filter((punt) => punt.soort === "niemand");
    return (
      <Ballon key={`g-${regel.id}`} kant="ander" naam={hub.De} kleur="assistent" tijd={uur(regel.created_at)}>
        {regel.tekst ? tekst(regel.tekst, /\n+/) : null}
        {niemand.length > 0 ? (
          <Kaartlijst>
            {niemand.map((punt) => {
              const rij = kaart.get(punt.kaart_id);
              return (
                <Kaartrij
                  key={`${punt.kaart_id}-${punt.dag}`}
                  titel={punt.titel}
                  onder={punt.genomen ? `${punt.genomen} neemt dit.` : undefined}
                  knoppen={
                    punt.genomen ? null : rij && !rij.opgevolgd_door && !rij.draagt_soort && !rij.herhaling ? (
                      <form action={neemPuntActie}>
                        <input type="hidden" name="id" value={regel.id} />
                        <input type="hidden" name="kaart" value={punt.kaart_id} />
                        <Button type="submit" size="sm">
                          Ik neem het
                        </Button>
                      </form>
                    ) : rij?.herhaling && !rij.draagt_soort ? (
                      <span className={hulp}>
                        Dit komt terug: zeg hier wie het neemt, of pas het aan op de{" "}
                        <Link href={`${GEHEUGEN}/kaart/${rij.id}`} className="underline underline-offset-2">
                          kaart
                        </Link>
                        .
                      </span>
                    ) : null
                  }
                />
              );
            })}
          </Kaartlijst>
        ) : null}
        {gemaakt.length > 0 ? (
          <>
            <Ballonkop>Onthouden uit jullie gesprek</Ballonkop>
            <Kaartlijst>{gemaakt.map(({ rij, wat }) => item(rij, { extra: wat === "bijgewerkt" ? "bijgewerkt" : undefined, zichtbaarheid: false }))}</Kaartlijst>
          </>
        ) : null}
        {botsingen(regel.bewijs)}
        {vergeten.length > 0 ? (
          <>
            <Ballonkop>Willen jullie dit vergeten?</Ballonkop>
            <p className={hulp}>{hub.De} wist niets zelf. Wissen kan je niet terugdraaien.</p>
            <Kaartlijst>{vergeten.map((rij) => item(rij, { zichtbaarheid: false }))}</Kaartlijst>
          </>
        ) : null}
        {voorstelblok(regel.bewijs, regel.id, beslisGezinsvoorstelActie)}
        {regel.toewijzing ? (
          magWeigeren(regel.toewijzing, ik) ? (
            <form action={weigerToewijzingActie} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={regel.id} />
              <Link href={`${GEHEUGEN}/kaart/${regel.toewijzing.kaart_id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Bekijk
              </Link>
              <Button type="submit" variant="outline" size="sm">
                Dat gaat niet voor mij
              </Button>
            </form>
          ) : regel.toewijzing.staat === "geweigerd" ? (
            <p className={hulp}>{naam(regel.toewijzing.geweigerd_door ?? null)} kan dit niet nemen.</p>
          ) : null
        ) : null}
        {gewist ? <p className={hulp}>Wat hier onthouden was, is gewist.</p> : null}
      </Ballon>
    );
  };

  /* ---------------- het eigen gesprek met de hub ---------------- */

  const eigenBericht = (regel: Gespreksregel) => {
    const stand = standen.get(regel.id) ?? "klaar";
    const beelden = fotos.filter((foto) => foto.bijlage.bron_id === regel.bron.id);
    const helemaalPrive = regel.bron.zichtbaar === "eigenaar";
    return (
      <Ballon
        key={`e-${regel.id}`}
        kant="ik"
        prive={helemaalPrive}
        tijd={uur(regel.created_at)}
        noot={[helemaalPrive ? "" : `aan ${hub.de}`, stand === "bezig" ? `${hub.de} leest het…` : ""].filter(Boolean).join(" · ") || undefined}
      >
        {regel.bron.tekst ? <p>{hernoem(regel.bron.tekst, hub)}</p> : null}
        {beelden.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label="Foto's bij dit bericht">
            {beelden.map((foto, index) => (
              <li key={foto.bijlage.id}>
                <a href={foto.url} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- een link naar de privé-opslag die na tien minuten vervalt */}
                  <img src={foto.url} alt={`Foto ${index + 1} bij dit bericht`} loading="lazy" className="max-h-56 rounded-lg border object-cover" />
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        {stand === "geen_sleutel" ? <p className={hulp}>Bewaard. De AI-dienst staat nog niet aan; {hub.de} leest dit zodra ze aanstaat.</p> : null}
        {stand === "wacht" || stand === "mislukt" ? (
          <form action={probeerOpnieuwActie}>
            <input type="hidden" name="bron" value={regel.bron.id} />
            <Melding
              soort="fout"
              actie={
                <Button type="submit" variant="outline" size="sm">
                  Nu opnieuw proberen
                </Button>
              }
            >
              {stand === "mislukt" ? "Niet verwerkt, na drie pogingen." : `Nog niet verwerkt. ${hub.De} probeert het vannacht opnieuw.`}
              {regel.bron.laatste_fout ? ` ${regel.bron.laatste_fout}` : ""} Je bericht is bewaard.
            </Melding>
          </form>
        ) : null}
      </Ballon>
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
      <Ballon key={`e-${regel.id}`} kant="ander" naam={hub.De} kleur="assistent" prive={helemaalPrive} tijd={uur(regel.created_at)} noot={helemaalPrive ? undefined : "enkel jij ziet dit antwoord"}>
        {regel.tekst ? tekst(regel.tekst, /\n{2,}/) : null}
        {gemaakt.length > 0 ? (
          <>
            <Ballonkop>Onthouden</Ballonkop>
            <Kaartlijst>{gemaakt.map(({ rij, wat }) => item(rij, { extra: wat === "bijgewerkt" ? "bijgewerkt" : undefined, zichtbaarheid: true }))}</Kaartlijst>
          </>
        ) : null}
        {botsingen(regel.bewijs)}
        {dubbels.length > 0 ? (
          <>
            <Ballonkop>Dat wist ik al</Ballonkop>
            <Kaartlijst>
              {dubbels.map((rij) => (
                <Kaartrij key={rij.id} titel={rij.titel} href={`${GEHEUGEN}/kaart/${rij.id}`} onder={ondertitel(rij, personen, dag)} />
              ))}
            </Kaartlijst>
          </>
        ) : null}
        {vergeten.length > 0 ? (
          <>
            <Ballonkop>Wil je dit vergeten?</Ballonkop>
            <p className={hulp}>{hub.De} wist niets zelf. Wissen kan je niet terugdraaien.</p>
            <Kaartlijst>{vergeten.map((rij) => item(rij, { zichtbaarheid: true }))}</Kaartlijst>
          </>
        ) : null}
        {voorstelblok(regel.bewijs, regel.id, beslisEigenVoorstelActie)}
        {gewist ? <p className={hulp}>Wat hier onthouden was, is gewist.</p> : null}
        {leeg ? <p className={hulp}>Gelezen. Er was niets te onthouden.</p> : null}
      </Ballon>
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

  // Het gesprek, met een streep waar een nieuwe dag begint.
  const beurten: React.ReactNode[] = [];
  let vorigeDag = "";
  for (const rij of stroom) {
    const dezeDag = dagVan(rij.regel.created_at);
    if (dezeDag !== vorigeDag) {
      const verschil = Math.round((new Date(dag).getTime() - new Date(dezeDag).getTime()) / 86_400_000);
      beurten.push(<Dagscheiding key={`dag-${dezeDag}`}>{verschil === 0 ? "Vandaag" : verschil === 1 ? "Gisteren" : dagnaam(rij.regel.created_at)}</Dagscheiding>);
      vorigeDag = dezeDag;
    }
    beurten.push(rij.soort === "gezin" ? (rij.regel.rol === "gebruiker" ? gezinsbericht(rij.regel) : gezinsantwoord(rij.regel)) : rij.regel.rol === "gebruiker" ? eigenBericht(rij.regel) : eigenAntwoord(rij.regel));
  }

  return (
    <div className="stroom ui grid max-w-[760px] gap-4 ruim:max-w-[1100px] ruim:grid-cols-[minmax(0,760px)_minmax(260px,320px)] ruim:items-start ruim:gap-x-5">
      <Teller aantal={aantalOpen} />
      <h1 className="sr-only">Gezin</h1>

      <Lade
        className="sticky top-[60px] z-10 breed:top-2 ruim:top-5 ruim:col-start-2 ruim:row-start-1"
        aantal={aantalOpen}
        kop={aantalOpen === 0 ? "Niets open voor jou" : "Open voor jou"}
        eerste={aanMij[0] ? hernoem(vraagzin(aanMij[0].vraag, naam(aanMij[0].vraag.van_persoon_id)), hub) : (openSignalen[0]?.kaart?.titel ?? (openSignalen[0] ? hernoem(openSignalen[0].signaal.tekst, hub) : undefined))}
      >
        {aantalOpen === 0 ? (
          <p className="text-sm text-muted-foreground">
            Alles is afgehandeld. Wat eraan komt, staat in de{" "}
            <Link href={VANDAAG} className="underline underline-offset-2">
              Planning
            </Link>
            .
          </p>
        ) : (
          <ul>
            {aanMij.map(({ vraag }) => (
              <li key={vraag.id} className="flex items-center gap-1.5 border-b py-1.5 last:border-b-0">
                <span className="min-w-0 flex-1 text-sm font-semibold">{hernoem(vraagzin(vraag, naam(vraag.van_persoon_id)), hub)}</span>
                {(
                  [
                    ["ja", "Ja", Check],
                    ["nee", "Nee", X],
                    ["later", "Later", Clock],
                  ] as const
                ).map(([keuze, woord, Teken]) => (
                  <form action={antwoordVraagActie} key={keuze}>
                    <input type="hidden" name="naar" value="stroom" />
                    <input type="hidden" name="vraag" value={vraag.id} />
                    <input type="hidden" name="keuze" value={keuze} />
                    <button type="submit" className={cn(rond, keuze === "ja" && "border-primary bg-primary text-primary-foreground hover:bg-primary/80")} aria-label={`${woord}: ${vraag.tekst}`} title={woord}>
                      <Teken className="size-4" aria-hidden="true" />
                    </button>
                  </form>
                ))}
              </li>
            ))}
            {beantwoordeVragen.map(({ vraag }) => (
              <li key={vraag.id} className="flex items-center gap-1.5 border-b py-1.5 last:border-b-0">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">
                    {naam(vraag.aan_persoon_id)} zei {vraag.antwoord === "ja" || vraag.antwoord === "nee" ? ANTWOORDNAMEN[vraag.antwoord] : "iets"}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">op je vraag: {hernoem(vraag.tekst, hub)}</span>
                </span>
                <form action={bergVraagOpActie}>
                  <input type="hidden" name="naar" value="stroom" />
                  <input type="hidden" name="vraag" value={vraag.id} />
                  <button type="submit" className={rond} aria-label="Gezien" title="Gezien">
                    <Check className="size-4" aria-hidden="true" />
                  </button>
                </form>
              </li>
            ))}
            {openPunten.map(({ rij, signalen }) => {
              const knoppen = knoppenVoor(rij.signaal.soort);
              const zien = rij.signaal.soort === "gebeurtenis" || rij.signaal.soort === "afspraak" || rij.signaal.soort === "te_bekijken";
              const titel = rij.kaart ? rij.kaart.titel : hernoem(rij.signaal.tekst, hub);
              return (
                <Planrij
                  key={rij.signaal.id}
                  titel={titel}
                  href={rij.kaart ? `${GEHEUGEN}/kaart/${rij.kaart.id}` : undefined}
                  onder={wanneerVan(personen, rij) || undefined}
                  vink={
                    <form action={reageerActie} className="shrink-0">
                      <input type="hidden" name="naar" value="stroom" />
                      {signalen.map((id) => (
                        <input key={id} type="hidden" name="signaal" value={id} />
                      ))}
                      <input type="hidden" name="reactie" value={knoppen[0].reactie} />
                      <button type="submit" className="group/vink grid size-10 place-items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-label={`${knoppen[0].naam}: ${titel}`} title={knoppen[0].naam}>
                        <Vinkrondje soort={zien ? "zien" : "doen"} />
                      </button>
                    </form>
                  }
                  wie={rij.kaart ? <Dragerknop kaart={rij.kaart} personen={personen} naar="stroom" compact /> : null}
                  menu={<Rijmenu titel={titel} signalen={signalen} keuzes={knoppen.slice(1)} kaart={rij.kaart ? `${GEHEUGEN}/kaart/${rij.kaart.id}` : undefined} naar="stroom" />}
                />
              );
            })}
          </ul>
        )}
        {aantalOpen > 0 ? (
          <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
            Meer keuzes, en wat eraan komt:{" "}
            <Link href={VANDAAG} className="underline underline-offset-2">
              Planning
            </Link>
            .
          </p>
        ) : null}
      </Lade>

      <div className="grid min-w-0 gap-4 ruim:col-start-1 ruim:row-start-1">
        {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}
        {!sleutel ? <Melding soort="let-op">De AI-dienst staat nog niet aan: de sleutel ontbreekt. Wat je hier zegt, komt gewoon aan; {hub.de} leest het zodra ze aanstaat.</Melding> : null}

        {stroom.length === 0 ? (
          <div className="grid min-h-40 place-items-center rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground breed:min-h-[calc(100dvh-150px)]">Nog niets gezegd. Probeer: “Finn heeft dinsdag zwemmen, zwemzak mee”.</div>
        ) : (
          <ol className="flex flex-col justify-end gap-3 breed:min-h-[calc(100dvh-150px)]" aria-label="Het gesprek">
            {beurten}
          </ol>
        )}

        <Invoer max={MAX_BERICHT} anderen={anderenTekst} namen={anderen.map((persoon) => persoon.naam)} />
        <Bijblijven regels={stroom.length} snel={snel} />
      </div>
    </div>
  );
}
