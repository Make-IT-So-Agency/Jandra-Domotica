import type { Metadata } from "next";
import Link from "next/link";

import { Bookmark, Check, Clock, Lock, Pencil, Trash2, X } from "lucide-react";

import { GeenToegang } from "@/components/geen-toegang";
import { Ballon, Ballonkop, Dagscheiding } from "@/components/jandra/ballon";
import { Citaatblok } from "@/components/jandra/citaat";
import { Icoonknop } from "@/components/jandra/icoonknop";
import { Kaartlijst, Kaartrij } from "@/components/jandra/kaartrij";
import { Dagblok, Kaartregel, Telteken } from "@/components/jandra/kaartregel";
import { Melding } from "@/components/jandra/melding";
import { Vinkrondje } from "@/components/jandra/planrij";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { magWeigeren, verschilKort } from "@/lib/gezin/aanpassen";
import { FASENAMEN, dagTekst, dragernaam, vandaag, type Persoon, type Taak } from "@/lib/gezin/afspraak";
import { heeftSleutel } from "@/lib/gezin/ai/dienst";
import { lijstInstellingen } from "@/lib/gezin/ai/opslag";
import { MAX_BERICHT, verwerking, type Bewijs } from "@/lib/gezin/begrijpen";
import { fotosVan } from "@/lib/gezin/bijlagen-opslag";
import { GEHEUGEN, dagblok, dagblokTekst, kortOnder, linksVan, onderNaastBlok, type Kaart } from "@/lib/gezin/geheugen";
import { kaartenMetNummers, priveKaarten, voorgangers } from "@/lib/gezin/geheugen-opslag";
import { lijstGesprek, type Gespreksregel } from "@/lib/gezin/gesprek-opslag";
import { ANTWOORDNAMEN, aangesproken, vraagstand, vraagzin } from "@/lib/gezin/gezinschat";
import { groepeer, groepstekst } from "@/lib/gezin/berichtreacties";
import { lijstReacties } from "@/lib/gezin/berichtreacties-opslag";
import { citaattekst, spreektAanMetAntwoord, type Doel } from "@/lib/gezin/citaat";
import { zoekDoelen } from "@/lib/gezin/citaat-opslag";
import { lijstGezinschat, lijstVragen, markeerGelezen, type Chatregel } from "@/lib/gezin/gezinschat-opslag";
import { lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { SIGNAALNAMEN, VANDAAG, knoppenVoor, wanneerKort } from "@/lib/gezin/signalen";
import { lijstPauzes, lijstVandaag } from "@/lib/gezin/signalen-opslag";
import { voegSamen } from "@/lib/gezin/stroom";
import { gezinslid } from "@/lib/toegang";

import { Antwoordknop } from "./antwoordknop";
import { Bijblijven } from "./bijblijven";
import { beslisVoorstelActie as beslisEigenVoorstelActie, probeerOpnieuwActie, wisItemActie, zetItemZichtbaarActie } from "./chat/acties";
import { beslisVoorstelActie as beslisGezinsvoorstelActie, neemPuntActie, wisBerichtActie } from "./gezinschat/acties";
import { Dragerknop } from "./dragerknop";
import { Invoer } from "./invoer";
import { Kaartmenu } from "./kaartmenu";
import { Lade } from "./lade";
import { Rijmenu } from "./planning/rijmenu";
import { Reactieknop } from "./reactieknop";
import { beantwoordToewijzingActie } from "./kaart-acties";
import { reageerOpBerichtActie, maakPriveActie } from "./stroom-acties";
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
  // De berichten waarop geantwoord is: uit het gezinsgesprek, of uit het eigen gesprek van wie kijkt. Wat hier niet uitkomt, is gewist of niet voor jou.
  const doelen = await zoekDoelen(ik, [...gezin, ...eigen].map((regel) => regel.antwoord_op)).catch(() => new Map<string, Doel>());
  const inStroom = new Set(stroom.map((rij) => rij.regel.id));
  // De emoji waarmee op berichten in het gezinsgesprek gereageerd is.
  const reacties = await lijstReacties(gezin.map((regel) => regel.id)).catch(() => []);

  const nummers = [
    ...gezin.flatMap((regel) => [...regel.bewijs.kaarten.map((kaart) => kaart.id), ...regel.bewijs.vergeten, ...regel.punten.map((punt) => punt.kaart_id)]),
    ...eigen.flatMap((regel) => [...regel.bewijs.kaarten.map((kaart) => kaart.id), ...regel.bewijs.dubbels, ...regel.bewijs.vergeten]),
    ...[...doelen.values()].flatMap((doel) => doel.kaarten),
  ];
  const [gevonden, fotos] = await Promise.all([kaartenMetNummers(ik, nummers), fotosVan(ik, [...new Set(eigen.map((regel) => regel.bron.id))])]);
  const kaart = new Map(gevonden.map((rij) => [rij.id, rij]));
  // Van wat bijgewerkt is: de versie ervoor, om te tonen wat er veranderde.
  const bijgewerkt = [...gezin, ...eigen].flatMap((regel) => regel.bewijs.kaarten.filter((rij) => rij.wat === "bijgewerkt").map((rij) => rij.id));
  const vroeger = await voorgangers(ik, bijgewerkt).catch(() => new Map<string, Kaart>());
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
  const tekst = (inhoud: string, per: RegExp) => hernoem(inhoud, hub).split(per).map((alinea, index) => <p key={index}>{alinea}</p>);

  /** Wat er aan een bijgewerkte kaart veranderde, kort; leeg als ze nieuw is of er niets te zeggen valt. */
  const gewijzigd = (id: string, wat: string): string => {
    const oud = wat === "bijgewerkt" ? vroeger.get(id) : undefined;
    const nu = kaart.get(id);
    if (!oud || !nu) return wat === "bijgewerkt" ? "bijgewerkt" : "";
    // Hoogstens twee dingen voluit: de rest telt mee als een cijfer, anders past het niet op één regel.
    const delen = verschilKort(oud, nu, personen, dag, hub.De);
    return delen.length === 0 ? "bijgewerkt" : `${delen.slice(0, 2).join(" · ")}${delen.length > 2 ? ` · +${delen.length - 2}` : ""}`;
  };

  /** Een kaart in een ballon: het blokje met de dag, de titel, wie het draagt, en de rest achter drie puntjes. */
  const item = (rij: Kaart, opties: { bijgewerkt?: boolean; gewijzigd?: string; zichtbaarheid: boolean }) => {
    const blok = dagblok(rij, dag);
    return (
      <Kaartregel
        key={rij.id}
        blok={<Dagblok blok={blok} tekst={dagblokTekst(blok, rij)} bijgewerkt={opties.bijgewerkt} />}
        titel={rij.titel}
        href={`${GEHEUGEN}/kaart/${rij.id}`}
        links={linksVan(rij)}
        gewijzigd={opties.gewijzigd}
        onder={[onderNaastBlok(rij, personen, dag), prive.has(rij.id) ? "enkel voor jou" : ""].filter(Boolean).join(" · ") || undefined}
        wie={<Dragerknop kaart={rij} personen={personen} naar="stroom" hubnaam={hub.De} compact />}
        menu={<Kaartmenu id={rij.id} titel={rij.titel} href={`${GEHEUGEN}/kaart/${rij.id}`} prive={prive.has(rij.id)} zichtbaarheid={opties.zichtbaarheid} />}
      />
    );
  };

  /**
   * Wat de assistent onthield, bovenaan een ballon: een teken met een telling
   * naast zijn naam, en rechts wat er veranderde als het om één bijgewerkte
   * kaart gaat. Zijn er meer bijgewerkt, dan staat het bij elke kaart zelf.
   */
  const onthouden = (gemaakt: { rij: Kaart; wat: string; id: string }[], gedeeld: boolean) => {
    const aangepast = gemaakt.filter((deel) => deel.wat === "bijgewerkt");
    const nieuw = gemaakt.length - aangepast.length;
    const bovenaan = aangepast.length === 1;
    return {
      naast:
        gemaakt.length > 0 ? (
          <span className="flex items-center gap-1">
            {nieuw > 0 ? <Telteken teken={gedeeld ? <Bookmark aria-hidden="true" /> : <Lock aria-hidden="true" />} aantal={nieuw} uitleg={`${nieuw} ${gedeeld ? "onthouden uit jullie gesprek" : "onthouden, enkel voor jou"}`} /> : null}
            {aangepast.length > 0 ? <Telteken teken={<Pencil aria-hidden="true" />} aantal={aangepast.length} uitleg={`${aangepast.length} ${aangepast.length === 1 ? "kaart" : "kaarten"} bijgewerkt${gedeeld ? "" : ", enkel voor jou"}`} /> : null}
          </span>
        ) : undefined,
      rechts: bovenaan ? gewijzigd(aangepast[0].id, "bijgewerkt") : undefined,
      rijen: gemaakt.map((deel) => item(deel.rij, { bijgewerkt: deel.wat === "bijgewerkt", gewijzigd: deel.wat === "bijgewerkt" && !bovenaan ? gewijzigd(deel.id, deel.wat) : undefined, zichtbaarheid: !gedeeld })),
    };
  };
  /** De lijst rond zulke rijen: geen eigen kader in de ballon, enkel dunne lijnen ertussen. */
  const rijen = (inhoud: React.ReactNode) => <ul className="-mr-2 flex flex-col">{inhoud}</ul>;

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

  /* ---------------- antwoorden op een bericht ---------------- */

  /** Wat er van een bericht in een citaat komt: de tekst, anders de kaarten die er stonden. */
  const inCitaat = (inhoud: string, kaarten: string[]) => citaattekst(hernoem(inhoud, hub), kaarten.flatMap((id) => (kaart.has(id) ? [nieuwste(kaart.get(id)!).titel] : [])));
  const schrijver = (rol: "gebruiker" | "hub", persoon: string | null) => (rol === "hub" ? { naam: hub.De, kleur: "assistent" as const } : { naam: persoon === ik ? "Jij" : naam(persoon), kleur: kleur(persoon) });
  /** Het citaat bovenaan een ballon. Bestaat het oorspronkelijke bericht niet meer, dan zegt het citaat dat. */
  const citaatVan = (regel: { antwoord_op: string | null }) => {
    if (!regel.antwoord_op) return undefined;
    const doel = doelen.get(regel.antwoord_op);
    if (!doel) return <Citaatblok gewist />;
    return <Citaatblok {...schrijver(doel.rol, doel.persoon_id)} tekst={inCitaat(doel.tekst, doel.kaarten)} prive={doel.prive} href={inStroom.has(doel.id) ? `#b-${doel.id}` : undefined} />;
  };
  /** Het pijltje onder een ballon. */
  const antwoordknop = (id: string, rol: "gebruiker" | "hub", persoon: string | null, inhoud: string, kaarten: string[], waar: { prive: boolean; eigen: boolean }) => (
    <Antwoordknop doel={{ id, ...schrijver(rol, persoon), tekst: inCitaat(inhoud, kaarten), ...waar }} />
  );
  const GEDEELD = { prive: false, eigen: false };

  /* ---------------- reageren met een emoji ---------------- */

  /** Het rijtje emoji onder een ballon. Een tik op een emoji zet dezelfde reactie, of haalt de jouwe weg. */
  const reactiesVan = (bericht: string) => {
    const groepen = groepeer(reacties.filter((reactie) => reactie.bericht_id === bericht), ik, naam);
    if (groepen.length === 0) return undefined;
    return (
      <ul className="flex flex-wrap gap-1" aria-label="Reacties op dit bericht">
        {groepen.map((groep) => (
          <li key={groep.emoji}>
            <form action={reageerOpBerichtActie}>
              <input type="hidden" name="bericht" value={bericht} />
              <input type="hidden" name="emoji" value={groep.emoji} />
              <button
                type="submit"
                className={cn(
                  "inline-flex h-7 min-w-9 items-center justify-center gap-1 rounded-full border bg-card px-2 text-sm leading-none shadow-xs outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                  groep.vanMij && "border-primary/60 bg-secondary",
                )}
                aria-label={`${groepstekst(groep)}. ${groep.vanMij ? "Tik om je reactie weg te halen." : "Tik om ook zo te reageren."}`}
                title={groepstekst(groep)}
              >
                <span aria-hidden="true">{groep.emoji}</span>
                {groep.aantal > 1 ? <span className="text-xs font-bold text-muted-foreground">{groep.aantal}</span> : null}
              </button>
            </form>
          </li>
        ))}
      </ul>
    );
  };
  const mijnEmoji = (bericht: string) => reacties.find((reactie) => reactie.bericht_id === bericht && reactie.persoon_id === ik)?.emoji ?? null;

  /* ---------------- het gezinsgesprek ---------------- */

  const gezinsbericht = (regel: Chatregel) => {
    const vanMij = regel.persoon_id === ik;
    const aanHub = aangesproken(regel.tekst, hub.roep) || spreektAanMetAntwoord(regel.antwoord_op ? (doelen.get(regel.antwoord_op) ?? null) : null);
    const leest = regel.staat === "bezig" || (regel.staat !== "klaar" && aanHub) ? `${hub.de} leest het…` : regel.id === laatsteOngelezen ? (sleutel ? `${hub.de} leest mee zodra het even stil is` : "") : "";
    return (
      <Ballon
        key={`g-${regel.id}`}
        id={`b-${regel.id}`}
        citaat={citaatVan(regel)}
        reacties={reactiesVan(regel.id)}
        kant={vanMij ? "ik" : "ander"}
        naam={naam(regel.persoon_id)}
        kleur={kleur(regel.persoon_id)}
        tijd={uur(regel.created_at)}
        noot={leest || undefined}
        acties={
          !vanMij ? (
            <>
              {antwoordknop(regel.id, "gebruiker", regel.persoon_id, regel.tekst, [], GEDEELD)}
              <Reactieknop bericht={regel.id} mijn={mijnEmoji(regel.id)} kant="ander" />
            </>
          ) : (
            <>
              {antwoordknop(regel.id, "gebruiker", regel.persoon_id, regel.tekst, [], GEDEELD)}
              <Reactieknop bericht={regel.id} mijn={mijnEmoji(regel.id)} kant="ik" />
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
          )
        }
      >
        {tekst(regel.tekst, /\n{2,}/)}
      </Ballon>
    );
  };

  const gezinsantwoord = (regel: Chatregel) => {
    const gemaakt = regel.bewijs.kaarten.flatMap((rij) => (kaart.has(rij.id) ? [{ rij: nieuwste(kaart.get(rij.id)!), wat: rij.wat, id: rij.id }] : []));
    const vergeten = regel.bewijs.vergeten.flatMap((id) => (kaart.has(id) ? [kaart.get(id)!] : []));
    const gewist = regel.bewijs.kaarten.length > 0 && gemaakt.length === 0;
    const niemand = regel.punten.filter((punt) => punt.soort === "niemand");
    const wat = onthouden(gemaakt, true);
    return (
      <Ballon
        key={`g-${regel.id}`}
        id={`b-${regel.id}`}
        kant="ander"
        naam={hub.De}
        kleur="assistent"
        tijd={uur(regel.created_at)}
        naast={wat.naast}
        rechts={wat.rechts}
        reacties={reactiesVan(regel.id)}
        acties={
          <>
            {antwoordknop(regel.id, "hub", null, regel.tekst, regel.bewijs.kaarten.map((rij) => rij.id), GEDEELD)}
            <Reactieknop bericht={regel.id} mijn={mijnEmoji(regel.id)} kant="ander" />
          </>
        }
      >
        {regel.tekst ? tekst(regel.tekst, /\n+/) : null}
        {niemand.length > 0 ? (
          <Kaartlijst plat>
            {niemand.map((punt) => {
              const rij = kaart.get(punt.kaart_id);
              return (
                <Kaartrij
                  key={`${punt.kaart_id}-${punt.dag}`}
                  plat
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
        {gemaakt.length > 0 ? rijen(wat.rijen) : null}
        {botsingen(regel.bewijs)}
        {vergeten.length > 0 ? (
          <>
            <Ballonkop>Willen jullie dit vergeten?</Ballonkop>
            <p className={hulp}>{hub.De} wist niets zelf. Wissen kan je niet terugdraaien.</p>
            {rijen(vergeten.map((rij) => item(rij, { zichtbaarheid: false })))}
          </>
        ) : null}
        {voorstelblok(regel.bewijs, regel.id, beslisGezinsvoorstelActie)}
        {regel.toewijzing ? (
          magWeigeren(regel.toewijzing, ik) ? (
            <div className="flex flex-wrap gap-2">
              {/* Elk een eigen formulier: de keuze reist als verborgen veld mee, zoals overal in het gesprek. */}
              <form action={beantwoordToewijzingActie}>
                <input type="hidden" name="id" value={regel.id} />
                <input type="hidden" name="keuze" value="aanvaard" />
                <Button type="submit" size="sm">
                  {regel.toewijzing.aan === "samen" ? "Ok" : "Ok, ik neem het"}
                </Button>
              </form>
              <form action={beantwoordToewijzingActie}>
                <input type="hidden" name="id" value={regel.id} />
                <input type="hidden" name="keuze" value="weiger" />
                <Button type="submit" variant="outline" size="sm">
                  Dat gaat niet voor mij
                </Button>
              </form>
              <Link href={`${GEHEUGEN}/kaart/${regel.toewijzing.kaart_id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Bekijk
              </Link>
            </div>
          ) : regel.toewijzing.staat === "geweigerd" ? (
            <p className={hulp}>{naam(regel.toewijzing.geweigerd_door ?? null)} kan dit niet nemen.</p>
          ) : regel.toewijzing.staat === "aanvaard" ? (
            <p className={hulp}>{regel.toewijzing.aan === "samen" ? `${naam(regel.toewijzing.aanvaard_door ?? null)} is akkoord: jullie dragen dit samen.` : `${naam(regel.toewijzing.aanvaard_door ?? null)} neemt dit.`}</p>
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
        id={`b-${regel.id}`}
        citaat={citaatVan(regel)}
        kant="ik"
        prive={helemaalPrive}
        tijd={uur(regel.created_at)}
        acties={antwoordknop(regel.id, "gebruiker", ik, regel.bron.tekst, [], { prive: helemaalPrive, eigen: true })}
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
    const gemaakt = regel.bewijs.kaarten.flatMap((rij) => (kaart.has(rij.id) ? [{ rij: nieuwste(kaart.get(rij.id)!), wat: rij.wat, id: rij.id }] : []));
    const dubbels = regel.bewijs.dubbels.flatMap((id) => (kaart.has(id) ? [kaart.get(id)!] : []));
    const vergeten = regel.bewijs.vergeten.flatMap((id) => (kaart.has(id) ? [kaart.get(id)!] : []));
    const gewist = regel.bewijs.kaarten.length > 0 && gemaakt.length === 0;
    const leeg = !regel.tekst && gemaakt.length === 0 && dubbels.length === 0 && vergeten.length === 0 && !regel.bewijs.voorstel && regel.bewijs.botsingen.length === 0;
    // Wat uit je eigen bericht onthouden is en het gezin ziet, krijgt het gewone teken; enkel wat privé is het slotje.
    const wat = onthouden(gemaakt, !gemaakt.some((deel) => prive.has(deel.rij.id)));
    const helemaalPrive = regel.bron.zichtbaar === "eigenaar";
    return (
      <Ballon
        key={`e-${regel.id}`}
        id={`b-${regel.id}`}
        kant="ander"
        naam={hub.De}
        kleur="assistent"
        prive={helemaalPrive}
        tijd={uur(regel.created_at)}
        noot={helemaalPrive ? undefined : "enkel jij ziet dit antwoord"}
        naast={wat.naast}
        rechts={wat.rechts}
        acties={antwoordknop(regel.id, "hub", null, regel.tekst, regel.bewijs.kaarten.map((rij) => rij.id), { prive: helemaalPrive, eigen: true })}
      >
        {regel.tekst ? tekst(regel.tekst, /\n{2,}/) : null}
        {gemaakt.length > 0 ? rijen(wat.rijen) : null}
        {botsingen(regel.bewijs)}
        {dubbels.length > 0 ? (
          <>
            <Ballonkop>Dat wist ik al</Ballonkop>
            <Kaartlijst plat>
              {dubbels.map((rij) => (
                <Kaartrij plat key={rij.id} titel={rij.titel} href={`${GEHEUGEN}/kaart/${rij.id}`} onder={kortOnder(rij, personen, dag)} />
              ))}
            </Kaartlijst>
          </>
        ) : null}
        {vergeten.length > 0 ? (
          <>
            <Ballonkop>Wil je dit vergeten?</Ballonkop>
            <p className={hulp}>{hub.De} wist niets zelf. Wissen kan je niet terugdraaien.</p>
            {rijen(vergeten.map((rij) => item(rij, { zichtbaarheid: true })))}
          </>
        ) : null}
        {voorstelblok(regel.bewijs, regel.id, beslisEigenVoorstelActie)}
        {gewist ? <p className={hulp}>Wat hier onthouden was, is gewist.</p> : null}
        {leeg ? <p className={hulp}>Gelezen. Er was niets te onthouden.</p> : null}
      </Ballon>
    );
  };

  /* ---------------- wat open staat ---------------- */

  /** De regel onder een open punt: wat het blokje ervoor niet al zegt. */
  const wanneerVan = (rij: (typeof openSignalen)[number]) => {
    const { signaal, kaart: bijKaart } = rij;
    // "Te doen" en "gebeurtenis" spreken in deze lijst vanzelf; de dag en de drager staan in het blokje en het rondje.
    return [signaal.soort === "te_doen" || signaal.soort === "gebeurtenis" ? "" : SIGNAALNAMEN[signaal.soort], wanneerKort(signaal.dag, dag) === "te laat" ? "te laat" : "", bijKaart ? onderNaastBlok(bijKaart, personen, dag) : ""].filter(Boolean).join(" · ");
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

  // "Open voor jou" hangt als bolletje boven het invoerveld en schuift naar boven open.
  const lade = (
      <Lade aantal={aantalOpen}>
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
                <Kaartregel
                  key={rij.signaal.id}
                  titel={titel}
                  href={rij.kaart ? `${GEHEUGEN}/kaart/${rij.kaart.id}` : undefined}
                  links={rij.kaart ? linksVan(rij.kaart) : undefined}
                  blok={rij.kaart ? <Dagblok blok={dagblok(rij.kaart, dag)} tekst={dagblokTekst(dagblok(rij.kaart, dag), rij.kaart)} /> : null}
                  onder={wanneerVan(rij) || undefined}
                  vink={
                    <form action={reageerActie} className="-ml-2 shrink-0">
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
          <p className="border-t py-2.5 text-xs text-muted-foreground">
            Meer keuzes, en wat eraan komt:{" "}
            <Link href={VANDAAG} className="underline underline-offset-2">
              Planning
            </Link>
            .
          </p>
      </Lade>
  );

  return (
    <div className="stroom ui grid max-w-[760px] gap-4">
      <Teller aantal={aantalOpen} />
      <h1 className="sr-only">Gezin</h1>

      <div className="grid min-w-0 gap-4">
        {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}
        {!sleutel ? <Melding soort="let-op">De AI-dienst staat nog niet aan: de sleutel ontbreekt. Wat je hier zegt, komt gewoon aan; {hub.de} leest het zodra ze aanstaat.</Melding> : null}

        {stroom.length === 0 ? (
          <div className="grid min-h-40 place-items-center rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground breed:min-h-[calc(100dvh-150px)]">Nog niets gezegd. Probeer: “Finn heeft dinsdag zwemmen, zwemzak mee”.</div>
        ) : (
          <ol className={cn("flex flex-col justify-end gap-3 breed:min-h-[calc(100dvh-150px)]", aantalOpen > 0 && "pb-12")} aria-label="Het gesprek">
            {beurten}
          </ol>
        )}

        <Invoer max={MAX_BERICHT} anderen={anderenTekst} namen={anderen.map((persoon) => persoon.naam)} boven={lade} />
        <Bijblijven regels={stroom.length} snel={snel} />
      </div>
    </div>
  );
}
