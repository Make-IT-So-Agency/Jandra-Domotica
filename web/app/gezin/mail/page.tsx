import type { Metadata } from "next";

import { GeenToegang } from "@/components/geen-toegang";
import { Kaartlijst, Kaartrij } from "@/components/jandra/kaartrij";
import { Melding } from "@/components/jandra/melding";
import { Paginakop, Paneel, Stappen, Veld } from "@/components/jandra/paneel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { vandaag } from "@/lib/gezin/afspraak";
import { GEHEUGEN, ondertitel } from "@/lib/gezin/geheugen";
import { kaartenMetNummers } from "@/lib/gezin/geheugen-opslag";
import { kluisstand } from "@/lib/gezin/kluis";
import { MAX_SLEUTEL } from "@/lib/gezin/kluisregels";
import { KLUIS_MAILGEHEIM, KLUIS_MAILSLEUTEL, MAILINGANG, MAX_MAILS_PER_DAG, REDENNAMEN, domeinVan } from "@/lib/gezin/mail-in";
import { heeftResendSleutel, lijstAfzenders, lijstMail, type Mail } from "@/lib/gezin/mail-opslag";
import { lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { isHoofdbeheerder } from "@/lib/rollen";
import { gezinslid } from "@/lib/toegang";

import { beslisMailActie, bewaarMailgeheimActie, herneemMailActie, voegAfzenderToeActie, wisAfzenderActie, wisMailgeheimActie } from "./acties";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mail" };

const moment = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }).format(new Date(tijd));

/** Eén knop is één formulier: de keuze reist mee als verborgen veld. */
function keuzeknop(actie: (formulier: FormData) => Promise<void>, id: string, keuze: string, tekst: string, soort: "eerste" | "gewoon" | "gevaar" = "gewoon") {
  return (
    <form action={actie} key={keuze}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="keuze" value={keuze} />
      <Button type="submit" size="sm" variant={soort === "eerste" ? "default" : soort === "gevaar" ? "destructive" : "outline"} className="h-auto min-h-8 py-1 whitespace-normal">
        {tekst}
      </Button>
    </form>
  );
}

const afzender = (mail: Mail) => (mail.van_naam ? `${mail.van_naam} · ${mail.van}` : mail.van);

export default async function Mailpagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const hub = await leesHub();
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const [mails, afzenders, personen, taken, geheim, sleutel, resend] = await Promise.all([
    lijstMail(),
    lijstAfzenders(),
    lijstPersonen(),
    lijstTaken(),
    kluisstand(KLUIS_MAILGEHEIM),
    kluisstand(KLUIS_MAILSLEUTEL),
    heeftResendSleutel(),
  ]);
  const beheerder = isHoofdbeheerder(lid.gebruiker);
  const taaknaam = new Map(taken.map((taak) => [taak.id, taak.naam]));
  const dag = vandaag();
  const wachtend = mails.filter((mail) => mail.staat === "wacht");
  const bezig = mails.filter((mail) => mail.staat === "te_lezen" || mail.staat === "mislukt");
  const gelezen = mails.filter((mail) => mail.staat === "verwerkt").slice(0, 30);
  const gevonden = await kaartenMetNummers(
    lid.persoon.id,
    gelezen.flatMap((mail) => mail.bewijs.kaarten.map((kaart) => kaart.id)),
  );
  const kaart = new Map(gevonden.map((rij) => [rij.id, rij]));
  const ingesteld = geheim.aanwezig && geheim.leesbaar;
  const adres = (process.env.AUTH_URL ?? "").trim().replace(/\/+$/, "");

  const hulp = "text-xs text-muted-foreground";

  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop
        titel="Mail"
        onder={`Wat jullie naar ${hub.de} doorsturen, leest ze zoals een bericht in het gesprek: een factuur wordt iets te doen met bedrag en vervaldag, een brief van school een gebeurtenis. De mail zelf blijft in jullie mailbox.`}
      />

      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}
      {!ingesteld ? (
        <Melding soort="let-op">
          {geheim.aanwezig ? "Het geheim van Resend is niet meer te lezen (AUTH_SECRET is gewijzigd). Geef het opnieuw in." : "Mail ontvangen is nog niet ingesteld."} {beheerder ? "Dat doe je onderaan deze pagina." : "De hoofdbeheerder doet dat één keer."}
        </Melding>
      ) : null}

      {wachtend.length > 0 ? (
        <Paneel titel="Wacht op jullie keuze" id="wacht" uitleg={`${hub.De} las deze mails nog niet. Ze kent enkel de afzender en het onderwerp.`}>
          <Kaartlijst plat>
            {wachtend.map((mail) => (
              <Kaartrij
                plat
                key={mail.id}
                titel={mail.onderwerp || "(geen onderwerp)"}
                onder={[afzender(mail), moment(mail.created_at), mail.bijlagen > 0 ? (mail.bijlagen === 1 ? "1 bijlage" : `${mail.bijlagen} bijlagen`) : ""].filter(Boolean).join(" · ")}
                knoppen={
                  <>
                    {keuzeknop(beslisMailActie, mail.id, "altijd", "Altijd van dit adres", "eerste")}
                    {keuzeknop(beslisMailActie, mail.id, "domein", `Altijd van ${domeinVan(mail.van)}`)}
                    {keuzeknop(beslisMailActie, mail.id, "melding", `Enkel melden, met een knop naar ${domeinVan(mail.van).slice(1)}`)}
                    {keuzeknop(beslisMailActie, mail.id, "eens", "Enkel deze")}
                    {keuzeknop(beslisMailActie, mail.id, "weg", "Weg")}
                    {keuzeknop(beslisMailActie, mail.id, "nooit", "Nooit van dit adres", "gevaar")}
                  </>
                }
              >
                {REDENNAMEN[mail.reden ?? "onbekend"]}
              </Kaartrij>
            ))}
          </Kaartlijst>
        </Paneel>
      ) : null}

      {bezig.length > 0 ? (
        <Paneel titel="Nog te lezen" id="bezig">
          <Kaartlijst plat>
            {bezig.map((mail) => (
              <Kaartrij
                plat
                key={mail.id}
                titel={mail.onderwerp || "(geen onderwerp)"}
                vlag={mail.staat === "mislukt" ? <Badge variant="destructive">lezen mislukt</Badge> : null}
                onder={[afzender(mail), moment(mail.created_at), mail.staat === "mislukt" ? "" : `${hub.de} leest ze zo meteen, of vannacht`].filter(Boolean).join(" · ")}
                knoppen={
                  <>
                    {keuzeknop(herneemMailActie, mail.id, "opnieuw", "Nu lezen")}
                    {keuzeknop(herneemMailActie, mail.id, "weg", "Weg")}
                  </>
                }
              >
                {mail.laatste_fout || null}
              </Kaartrij>
            ))}
          </Kaartlijst>
        </Paneel>
      ) : null}

      <Paneel titel="Gelezen" id="gelezen">
        {gelezen.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nog niets. Stuur een mail door naar het ontvangstadres van {hub.de}.</p>
        ) : (
          <Kaartlijst plat>
            {gelezen.map((mail) => {
              const onthouden = mail.bewijs.kaarten.flatMap((rij) => (kaart.has(rij.id) ? [{ rij: kaart.get(rij.id)!, wat: rij.wat }] : []));
              const gewist = mail.bewijs.kaarten.length > 0 && onthouden.length === 0;
              return (
                <Kaartrij
                  plat
                  key={mail.id}
                  titel={mail.onderwerp || "(geen onderwerp)"}
                  onder={[afzender(mail), mail.van_persoon_id ? `doorgestuurd door ${personen.find((persoon) => persoon.id === mail.van_persoon_id)?.naam ?? "een gezinslid"}` : "", moment(mail.created_at)].filter(Boolean).join(" · ")}
                >
                  <div className="flex flex-col gap-1.5">
                    {onthouden.length > 0 ? (
                      <Kaartlijst>
                        {onthouden.map(({ rij, wat }) => (
                          <Kaartrij key={rij.id} titel={rij.titel} href={`${GEHEUGEN}/kaart/${rij.id}`} onder={[ondertitel(rij, personen, dag, hub.De), wat === "bijgewerkt" ? "bijgewerkt" : ""].filter(Boolean).join(" · ")} />
                        ))}
                      </Kaartlijst>
                    ) : (
                      <span className={hulp}>{gewist ? `Wat ${hub.de} hieruit onthield, is intussen gewist.` : mail.bewijs.dubbels.length > 0 ? `Dat wist ${hub.de} al.` : "Niets om te onthouden."}</span>
                    )}
                    {mail.overgeslagen > 0 ? <span className={hulp}>{mail.overgeslagen === 1 ? `Eén bijlage las ${hub.de} niet` : `${mail.overgeslagen} bijlagen las ${hub.de} niet`}: te groot, te veel, of geen pdf of foto.</span> : null}
                  </div>
                </Kaartrij>
              );
            })}
          </Kaartlijst>
        )}
        <p className={`${hulp} mt-3 border-t pt-3`}>
          Klopt er iets niet, open dan de kaart en verbeter of wis ze daar. {hub.De} leest hoogstens {MAX_MAILS_PER_DAG} mails per dag; wat erbovenop komt, leest ze de volgende nacht.
        </p>
      </Paneel>

      <Paneel
        titel={`Van wie ${hub.de} mail leest`}
        id="afzenders"
        uitleg={`Wat jullie zelf doorsturen vanaf het adres waarmee jullie aanmelden, leest ${hub.de} altijd. Van ieder ander enkel als die hier toegelaten is; al de rest wacht op jullie keuze.`}
      >
        <div className="flex flex-col gap-4">
          {afzenders.length > 0 ? (
            <Kaartlijst plat>
              {afzenders.map((regel) => (
                <Kaartrij
                  plat
                  key={regel.adres}
                  titel={regel.adres.startsWith("@") ? `iedereen van ${regel.adres}` : regel.adres}
                  onder={
                    regel.staat === "toegelaten"
                      ? `toegelaten: ${hub.de} leest wat van hier komt`
                      : regel.staat === "melding"
                        ? `enkel melden: een kaart met een knop naar ${regel.site ?? (regel.adres.startsWith("@") ? regel.adres.slice(1) : domeinVan(regel.adres).slice(1))}${regel.taak_id && taaknaam.get(regel.taak_id) ? `, bij de taak “${taaknaam.get(regel.taak_id)}”` : ", bij geen taak"}`
                        : "geblokkeerd"
                  }
                  knoppen={
                    <form action={wisAfzenderActie}>
                      <input type="hidden" name="adres" value={regel.adres} />
                      <Button type="submit" size="sm" variant="outline">
                        Weghalen
                      </Button>
                    </form>
                  }
                />
              ))}
            </Kaartlijst>
          ) : null}
          <form action={voegAfzenderToeActie} className={`flex flex-col gap-3 ${afzenders.length > 0 ? "border-t pt-4" : ""}`}>
            <Veld naam="Een adres of een domein" voor="adres">
              <Input id="adres" name="adres" type="text" inputMode="email" autoComplete="off" spellCheck={false} maxLength={320} placeholder="juf@school.be of @school.be" required />
            </Veld>
            <Veld
              naam={`Wat ${hub.de} ermee doet`}
              voor="staat"
              uitleg="“Enkel melden” is voor wie enkel een verwittiging met een link stuurt, zoals het platform van de school: het bericht zelf lees je daar. De twee velden hieronder gelden enkel dan."
            >
              <NativeSelect id="staat" name="staat" defaultValue="toegelaten">
                <NativeSelectOption value="toegelaten">Toelaten: {hub.de} leest wat van hier komt</NativeSelectOption>
                <NativeSelectOption value="melding">Enkel melden: geen lezen, wel een kaart met een knop naar hun site</NativeSelectOption>
                <NativeSelectOption value="geblokkeerd">Blokkeren: wat van hier komt, gaat ongelezen weg</NativeSelectOption>
              </NativeSelect>
            </Veld>
            <div className="grid gap-3 sm:grid-cols-2">
              <Veld naam="Site waar de knop naartoe mag" voor="site" uitleg="Enkel als die anders is dan het domein.">
                <Input id="site" name="site" type="text" autoComplete="off" spellCheck={false} maxLength={253} placeholder="gimme.eu" />
              </Veld>
              <Veld naam="Hoort bij taak" voor="taak">
                <NativeSelect id="taak" name="taak" defaultValue="">
                  <NativeSelectOption value="">geen: het komt bij jullie allebei</NativeSelectOption>
                  {taken
                    .filter((taak) => taak.actief)
                    .map((taak) => (
                      <NativeSelectOption key={taak.id} value={taak.id}>
                        {taak.naam}
                      </NativeSelectOption>
                    ))}
                </NativeSelect>
              </Veld>
            </div>
            <Button type="submit" className="self-start">
              Bewaren
            </Button>
          </form>
        </div>
      </Paneel>

      {beheerder ? (
        <Paneel titel="Instellen" id="instellen">
          <div className="flex flex-col gap-4">
            <Stappen>
              <li>Zet bij Resend ontvangen aan en noteer het ontvangstadres (het eindigt op .resend.app, of op een eigen domein).</li>
              <li>
                Maak bij Resend een webhook voor “email.received” naar <strong>{adres ? `${adres}${MAILINGANG}` : `het adres van de app, gevolgd door ${MAILINGANG}`}</strong>.
              </li>
              <li>Plak het geheim van die webhook hieronder.</li>
              <li>Laat de gezinsmailbox alles doorsturen naar het ontvangstadres, of stuur zelf door wat {hub.de} moet lezen.</li>
            </Stappen>
            <form action={bewaarMailgeheimActie} className="flex flex-col gap-2">
              <input type="hidden" name="welk" value="geheim" />
              <Veld naam={ingesteld ? `Een nieuw geheim van de webhook (het huidige eindigt op ${geheim.zichtbaar})` : "Het geheim van de webhook"} voor="geheim">
                <div className="flex flex-wrap gap-2">
                  <Input id="geheim" name="waarde" type="password" autoComplete="off" spellCheck={false} maxLength={MAX_SLEUTEL} placeholder="whsec_…" required className="min-w-40 flex-1" />
                  <Button type="submit">{ingesteld ? "Vervangen" : "Bewaren"}</Button>
                </div>
              </Veld>
            </form>
            {geheim.aanwezig ? (
              <form action={wisMailgeheimActie}>
                <input type="hidden" name="welk" value="geheim" />
                <Button type="submit" size="sm" variant="destructive">
                  Geheim wissen
                </Button>
              </form>
            ) : null}

            <form action={bewaarMailgeheimActie} className="flex flex-col gap-2 border-t pt-4">
              <input type="hidden" name="welk" value="sleutel" />
              <Veld naam={sleutel.aanwezig ? `Een nieuwe sleutel van Resend (de huidige eindigt op ${sleutel.zichtbaar})` : "Een sleutel van Resend om ontvangen mail te lezen"} voor="resend">
                <div className="flex flex-wrap gap-2">
                  <Input id="resend" name="waarde" type="password" autoComplete="off" spellCheck={false} maxLength={MAX_SLEUTEL} placeholder="re_…" required className="min-w-40 flex-1" />
                  <Button type="submit" variant="outline">
                    {sleutel.aanwezig ? "Vervangen" : "Bewaren"}
                  </Button>
                </div>
              </Veld>
            </form>
            <p className={hulp}>
              {resend === "app"
                ? `${hub.De} leest ontvangen mail met de sleutel die hier bewaard is.`
                : resend === "omgeving"
                  ? `${hub.De} gebruikt nu de sleutel waarmee ze mail verstuurt. Mag die enkel versturen, geef hier dan een sleutel met volledige toegang in.`
                  : `Er is nog geen sleutel van Resend. Zonder kan ${hub.de} geen mail ophalen.`}{" "}
              Beide gaan versleuteld de databank in; daarna zie je enkel de laatste vier tekens.
            </p>
            {sleutel.aanwezig ? (
              <form action={wisMailgeheimActie}>
                <input type="hidden" name="welk" value="sleutel" />
                <Button type="submit" size="sm" variant="destructive">
                  Sleutel wissen
                </Button>
              </form>
            ) : null}
          </div>
        </Paneel>
      ) : null}
    </div>
  );
}
