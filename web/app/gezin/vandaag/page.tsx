import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Kaartlijst, Kaartrij } from "@/components/jandra/kaartrij";
import { Melding } from "@/components/jandra/melding";
import { Paginakop, Paneel, Uitklap, Veld } from "@/components/jandra/paneel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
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

import { Dragerknop } from "../dragerknop";
import { Teller } from "./teller";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { hernoem, noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
// Wat je hier ingeeft, wordt na het antwoord aan de browser begrepen, in dezelfde functie.
export const maxDuration = 300;
export const metadata: Metadata = { title: "Vandaag" };

const moment = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long", timeStyle: "short" }).format(new Date(tijd));

export default async function Vandaagpagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const hub = await leesHub();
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

  const knop = (tekst: string, eerste = false) => (
    <Button type="submit" size="sm" variant={eerste ? "default" : "outline"}>
      {tekst}
    </Button>
  );
  const hulp = "text-xs text-muted-foreground";
  const link = "font-semibold underline underline-offset-2";

  const regel = (rij: Vandaagregel, uitgesteld: boolean) => {
    const { signaal, kaart } = rij;
    const teLaat = signaal.soort === "te_doen" && kaart?.wanneer && signaal.dag < dag;
    return (
      <Kaartrij
        plat
        key={signaal.id}
        titel={kaart ? kaart.titel : hernoem(signaal.tekst, hub)}
        href={kaart ? `${GEHEUGEN}/kaart/${kaart.id}` : undefined}
        onder={ondertitel(rij)}
        vlag={teLaat ? <Badge variant="destructive">te laat</Badge> : null}
        links={kaart ? leesLinks(kaart.kenmerken) : []}
        wie={kaart ? <Dragerknop kaart={kaart} personen={personen} naar="vandaag" /> : null}
        knoppen={
          uitgesteld ? (
            <form action={haalTerugActie} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="signaal" value={signaal.id} />
              <span className={hulp}>
                {signaal.reactie ? REACTIENAMEN[signaal.reactie] : "Later"}: komt terug op {signaal.later_tot ? dagTekst(signaal.later_tot) : "een latere dag"}
              </span>
              {knop("Nu terughalen")}
            </form>
          ) : (
            knoppenVoor(signaal.soort).map((keuze, index) => (
              <form action={reageerActie} key={keuze.reactie}>
                <input type="hidden" name="signaal" value={signaal.id} />
                <input type="hidden" name="reactie" value={keuze.reactie} />
                {knop(keuze.naam, index === 0)}
              </form>
            ))
          )
        }
      >
        {kaart?.tekst && leesLinks(kaart.kenmerken).length === 0 ? kaart.tekst : null}
      </Kaartrij>
    );
  };

  const nu = beeld.nu.filter((rij) => rij.signaal.dag <= dag);
  const straks = beeld.nu.filter((rij) => rij.signaal.dag > dag);
  const komtTerug = uitgesteldeVragen > 0 ? <p className={hulp}>{uitgesteldeVragen === 1 ? "1 vraag komt morgen terug." : `${uitgesteldeVragen} vragen komen morgen terug.`}</p> : null;

  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop titel="Vandaag" onder={`${dagVoluit(dag)}. Wat ${hub.de} voor jou klaarzette, en niets meer.`} />
      <Teller aantal={nu.length} />

      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}

      {lopend.map((pauze) => (
        <form action={hefPauzeOpActie} key={pauze.id}>
          <input type="hidden" name="pauze" value={pauze.id} />
          <Melding soort="let-op" actie={knop("Opheffen")}>
            Op pauze: <strong>{pauze.taak_id ? (taaknaam.get(pauze.taak_id) ?? "een taak") : "het hele gezin"}</strong>
            {pauze.tot ? ` tot en met ${dagTekst(pauze.tot)}` : ", tot je ze opheft"}.
          </Melding>
        </form>
      ))}

      {nieuwInChat > 0 ? (
        <Melding soort="let-op">
          <Link href={GEZINSCHAT} className={link}>
            {nieuwInChat === 1 ? "1 nieuw bericht" : `${nieuwInChat} nieuwe berichten`} in het gesprek
          </Link>
        </Melding>
      ) : null}

      {agendaVerlopen ? (
        <Melding soort="let-op">
          <Link href={AGENDA} className={link}>
            Je Google Agenda is losgeraakt
          </Link>
          : koppel opnieuw om ze bij te houden.
        </Melding>
      ) : null}

      {vragenVanHub > 0 ? (
        <Melding>
          <Link href={ONDERHOUD} className={link}>
            {vragenVanHub === 1 ? `1 vraag van ${hub.de}` : `${vragenVanHub} vragen van ${hub.de}`}
          </Link>{" "}
          over het geheugen.
        </Melding>
      ) : null}

      {wachtendeMail > 0 ? (
        <Melding soort="let-op">
          <Link href={MAIL} className={link}>
            {wachtendeMail === 1 ? "1 mail wacht" : `${wachtendeMail} mails wachten`} op jullie keuze
          </Link>
        </Melding>
      ) : null}

      {aanMij.length > 0 || vanMij.length > 0 ? (
        <Paneel titel="Vragen" id="vragen">
          <Kaartlijst plat>
            {aanMij.map(({ vraag }) => (
              <Kaartrij
                plat
                key={vraag.id}
                titel={hernoem(vraag.tekst, hub)}
                onder={`${persoonsnaam(vraag.van_persoon_id)} vraagt het je · ${dagTekst(vraag.created_at.slice(0, 10))}`}
                knoppen={(["ja", "nee", "later"] as const).map((keuze, index) => (
                  <form action={antwoordVraagActie} key={keuze}>
                    <input type="hidden" name="vraag" value={vraag.id} />
                    <input type="hidden" name="keuze" value={keuze} />
                    {knop(keuze === "ja" ? "Ja" : keuze === "nee" ? "Nee" : "Later", index === 0)}
                  </form>
                ))}
              />
            ))}
            {vanMij.map(({ vraag, stand }) => (
              <Kaartrij
                plat
                key={vraag.id}
                titel={hernoem(vraag.tekst, hub)}
                vlag={stand === "seintje" ? <Badge variant="destructive">geen antwoord</Badge> : null}
                onder={
                  stand === "beantwoord"
                    ? `${persoonsnaam(vraag.aan_persoon_id)} zei ${vraag.antwoord}`
                    : stand === "seintje"
                      ? `${persoonsnaam(vraag.aan_persoon_id)} antwoordde nog niet, sinds ${dagTekst(vraag.created_at.slice(0, 10))}. Spreek er even over.`
                      : `Gevraagd aan ${persoonsnaam(vraag.aan_persoon_id)}, nog geen antwoord`
                }
                knoppen={
                  <form action={bergVraagOpActie}>
                    <input type="hidden" name="vraag" value={vraag.id} />
                    {knop(stand === "beantwoord" ? "Gezien" : "Intrekken")}
                  </form>
                }
              />
            ))}
          </Kaartlijst>
          {komtTerug ? <div className="mt-3 border-t pt-3">{komtTerug}</div> : null}
        </Paneel>
      ) : (
        komtTerug
      )}

      <Paneel titel="Nu" id="nu">
        {nu.length === 0 ? <p className="text-sm text-muted-foreground">{beeld.opPauze > 0 ? "Niets: wat er stond, zwijgt door de pauze." : "Niets. Je bent mee."}</p> : <Kaartlijst plat>{nu.map((rij) => regel(rij, false))}</Kaartlijst>}
      </Paneel>

      {straks.length > 0 ? (
        <Paneel titel="Komt eraan" id="straks">
          <Kaartlijst plat>{straks.map((rij) => regel(rij, false))}</Kaartlijst>
        </Paneel>
      ) : null}

      <Paneel titel="Snel iets doorgeven" id="doorgeven">
        <form action={stuurBerichtActie} className="flex flex-col gap-3">
          <label htmlFor="bericht" className="sr-only">
            Snel iets doorgeven
          </label>
          <Textarea id="bericht" name="bericht" maxLength={MAX_BERICHT} placeholder="Bijvoorbeeld: vrijdag turnzak mee voor Noé" required rows={2} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="checkbox" name="prive" value="ja" className="size-4.5 accent-(--accent)" />
              Enkel voor mij
            </label>
            <Button type="submit">Doorgeven</Button>
          </div>
          <p className={hulp}>
            Je komt daarna in het{" "}
            <Link href={CHAT} className="underline underline-offset-2">
              gesprek
            </Link>
            , waar {hub.de} zegt wat hij onthield.
          </p>
        </form>
      </Paneel>

      {anderen.length > 0 ? (
        <Uitklap titel={`Iets vragen aan ${anderen.map((persoon) => persoon.naam).join(" of ")}`}>
          <Paneel>
            <form action={stelVraagActie} className="flex flex-col gap-3">
              {anderen.length === 1 ? (
                <input type="hidden" name="aan" value={anderen[0].id} />
              ) : (
                <Veld naam="Aan wie" voor="aan">
                  <NativeSelect id="aan" name="aan">
                    {anderen.map((persoon) => (
                      <NativeSelectOption key={persoon.id} value={persoon.id}>
                        {persoon.naam}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Veld>
              )}
              <Veld
                naam="Je vraag, voor een ja of een nee"
                voor="vraag"
                uitleg={`De vraag komt op Vandaag en in de eerstvolgende melding. Antwoordt er na twee dagen niemand, dan zie jij dat hier; de ander krijgt geen tweede melding. In het gesprek kan het ook: “vraag ${anderen[0].naam} of …”.`}
              >
                <Input id="vraag" name="vraag" maxLength={MAX_VRAAG} placeholder="Bijvoorbeeld: kan jij dinsdag Finn naar het zwemmen brengen?" required />
              </Veld>
              <Button type="submit" className="self-start">
                Vragen
              </Button>
            </form>
          </Paneel>
        </Uitklap>
      ) : null}

      {beeld.later.length > 0 ? (
        <Uitklap titel={`Uitgesteld (${beeld.later.length})`}>
          <Paneel>
            <Kaartlijst plat>{beeld.later.map((rij) => regel(rij, true))}</Kaartlijst>
          </Paneel>
        </Uitklap>
      ) : null}

      <Uitklap titel="Even pauze">
        <Paneel>
          <form action={zetPauzeActie} className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">Ziek, op reis, of even genoeg: zolang een pauze loopt, zet {hub.de} niets nieuws klaar en zwijgt wat er stond. Niets gaat verloren. Een pauze geldt voor iedereen.</p>
            <Veld naam="Wat" voor="wat">
              <NativeSelect id="wat" name="wat" defaultValue="gezin">
                <NativeSelectOption value="gezin">Het hele gezin</NativeSelectOption>
                {taken.map((taak) => (
                  <NativeSelectOption key={taak.id} value={taak.id}>
                    {taak.naam}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Veld>
            <div className="grid gap-3 sm:grid-cols-2">
              <Veld naam="Vanaf" voor="van">
                <Input id="van" name="van" type="date" defaultValue={dag} min={dag} required />
              </Veld>
              <Veld naam="Tot en met" voor="tot" uitleg="Leeg: tot je ze opheft.">
                <Input id="tot" name="tot" type="date" min={dag} />
              </Veld>
            </div>
            <Button type="submit" className="self-start">
              Pauze aanzetten
            </Button>
          </form>
        </Paneel>
        {pauzes
          .filter((pauze) => pauze.van > dag)
          .map((pauze) => (
            <form action={hefPauzeOpActie} key={pauze.id}>
              <input type="hidden" name="pauze" value={pauze.id} />
              <Melding soort="let-op" actie={knop("Schrappen")}>
                Gepland: {pauze.taak_id ? (taaknaam.get(pauze.taak_id) ?? "een taak") : "het hele gezin"} vanaf {dagTekst(pauze.van)}
                {pauze.tot ? ` tot en met ${dagTekst(pauze.tot)}` : ""}.
              </Melding>
            </form>
          ))}
      </Uitklap>

      <p className={hulp}>{noem(rondeTekst(ronde, moment), hub)}</p>
    </div>
  );
}
