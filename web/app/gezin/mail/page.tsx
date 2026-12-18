import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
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
function keuzeknop(actie: (formulier: FormData) => Promise<void>, id: string, keuze: string, tekst: string, klasse: string) {
  return (
    <form action={actie} key={keuze}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="keuze" value={keuze} />
      <button type="submit" className={klasse}>
        {tekst}
      </button>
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

  return (
    <>
      <h1>Mail</h1>
      <p className="inleiding">
        Wat jullie naar {hub.de} doorsturen, leest ze zoals een bericht in de chat: een factuur wordt iets te doen met bedrag en vervaldag, een brief van school een gebeurtenis. De mail zelf blijft in jullie mailbox.
      </p>

      {melding ? <div className={`melding ${soort === "fout" ? "fout" : "goed"}`}>{noem(melding, hub)}</div> : null}
      {!ingesteld ? (
        <div className="melding let-op">
          {geheim.aanwezig ? "Het geheim van Resend is niet meer te lezen (AUTH_SECRET is gewijzigd). Geef het opnieuw in." : "Mail ontvangen is nog niet ingesteld."} {beheerder ? "Dat doe je onderaan deze pagina." : "De hoofdbeheerder doet dat één keer."}
        </div>
      ) : null}

      {wachtend.length > 0 ? (
        <section className="kaart vandaagblok" aria-labelledby="wacht">
          <h2 id="wacht">Wacht op jullie keuze</h2>
          <p className="hulp">{hub.De} las deze mails nog niet. Ze kent enkel de afzender en het onderwerp.</p>
          <ul className="signalen">
            {wachtend.map((mail) => (
              <li key={mail.id} className="signaal">
                <div>
                  <strong>{mail.onderwerp || "(geen onderwerp)"}</strong>
                  <span className="hulp">{[afzender(mail), moment(mail.created_at), mail.bijlagen > 0 ? (mail.bijlagen === 1 ? "1 bijlage" : `${mail.bijlagen} bijlagen`) : ""].filter(Boolean).join(" · ")}</span>
                  <p>{REDENNAMEN[mail.reden ?? "onbekend"]}</p>
                </div>
                <div className="knoppenrij">
                  {keuzeknop(beslisMailActie, mail.id, "altijd", "Altijd van dit adres", "klein")}
                  {keuzeknop(beslisMailActie, mail.id, "domein", `Altijd van ${domeinVan(mail.van)}`, "stil klein")}
                  {keuzeknop(beslisMailActie, mail.id, "melding", `Enkel melden, met een knop naar ${domeinVan(mail.van).slice(1)}`, "stil klein")}
                  {keuzeknop(beslisMailActie, mail.id, "eens", "Enkel deze", "stil klein")}
                  {keuzeknop(beslisMailActie, mail.id, "weg", "Weg", "stil klein")}
                  {keuzeknop(beslisMailActie, mail.id, "nooit", "Nooit van dit adres", "stil klein gevaar")}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {bezig.length > 0 ? (
        <section className="kaart vandaagblok" aria-labelledby="bezig">
          <h2 id="bezig">Nog te lezen</h2>
          <ul className="signalen">
            {bezig.map((mail) => (
              <li key={mail.id} className={mail.staat === "mislukt" ? "signaal te-laat" : "signaal"}>
                <div>
                  <strong>{mail.onderwerp || "(geen onderwerp)"}</strong>
                  <span className="hulp">{[afzender(mail), moment(mail.created_at), mail.staat === "mislukt" ? "lezen mislukt" : `${hub.de} leest ze zo meteen, of vannacht`].join(" · ")}</span>
                  {mail.laatste_fout ? <p>{mail.laatste_fout}</p> : null}
                </div>
                <div className="knoppenrij">
                  {keuzeknop(herneemMailActie, mail.id, "opnieuw", "Nu lezen", "stil klein")}
                  {keuzeknop(herneemMailActie, mail.id, "weg", "Weg", "stil klein")}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="kaart vandaagblok" aria-labelledby="gelezen">
        <h2 id="gelezen">Gelezen</h2>
        {gelezen.length === 0 ? (
          <p className="leeg">Nog niets. Stuur een mail door naar het ontvangstadres van {hub.de}.</p>
        ) : (
          <ul className="signalen">
            {gelezen.map((mail) => {
              const onthouden = mail.bewijs.kaarten.flatMap((rij) => (kaart.has(rij.id) ? [{ rij: kaart.get(rij.id)!, wat: rij.wat }] : []));
              const gewist = mail.bewijs.kaarten.length > 0 && onthouden.length === 0;
              return (
                <li key={mail.id} className="signaal">
                  <div>
                    <strong>{mail.onderwerp || "(geen onderwerp)"}</strong>
                    <span className="hulp">
                      {[afzender(mail), mail.van_persoon_id ? `doorgestuurd door ${personen.find((persoon) => persoon.id === mail.van_persoon_id)?.naam ?? "een gezinslid"}` : "", moment(mail.created_at)].filter(Boolean).join(" · ")}
                    </span>
                    {onthouden.length > 0 ? (
                      <ul className="bewijs">
                        {onthouden.map(({ rij, wat }) => (
                          <li key={rij.id}>
                            <Link href={`${GEHEUGEN}/kaart/${rij.id}`}>{rij.titel}</Link>
                            <span className="hulp"> {[ondertitel(rij, personen, dag), wat === "bijgewerkt" ? "bijgewerkt" : ""].filter(Boolean).join(" · ")}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="hulp">{gewist ? `Wat ${hub.de} hieruit onthield, is intussen gewist.` : mail.bewijs.dubbels.length > 0 ? `Dat wist ${hub.de} al.` : "Niets om te onthouden."}</p>
                    )}
                    {mail.overgeslagen > 0 ? <p className="hulp">{mail.overgeslagen === 1 ? `Eén bijlage las ${hub.de} niet` : `${mail.overgeslagen} bijlagen las ${hub.de} niet`}: te groot, te veel, of geen pdf of foto.</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="hulp">Klopt er iets niet, open dan de kaart en verbeter of wis ze daar. {hub.De} leest hoogstens {MAX_MAILS_PER_DAG} mails per dag; wat erbovenop komt, leest ze de volgende nacht.</p>
      </section>

      <section className="kaart vandaagblok" aria-labelledby="afzenders">
        <h2 id="afzenders">Van wie {hub.de} mail leest</h2>
        <p className="hulp">
          Wat jullie zelf doorsturen vanaf het adres waarmee jullie aanmelden, leest {hub.de} altijd. Van ieder ander enkel als die hier toegelaten is; al de rest wacht op jullie keuze.
        </p>
        {afzenders.length > 0 ? (
          <ul className="signalen">
            {afzenders.map((regel) => (
              <li key={regel.adres} className="signaal">
                <div>
                  <strong>{regel.adres.startsWith("@") ? `iedereen van ${regel.adres}` : regel.adres}</strong>
                  <span className="hulp">
                    {regel.staat === "toegelaten"
                      ? `toegelaten: ${hub.de} leest wat van hier komt`
                      : regel.staat === "melding"
                        ? `enkel melden: een kaart met een knop naar ${regel.site ?? (regel.adres.startsWith("@") ? regel.adres.slice(1) : domeinVan(regel.adres).slice(1))}${regel.taak_id && taaknaam.get(regel.taak_id) ? `, bij de taak “${taaknaam.get(regel.taak_id)}”` : ", bij geen taak"}`
                        : "geblokkeerd"}
                  </span>
                </div>
                <form action={wisAfzenderActie} className="knoppenrij">
                  <input type="hidden" name="adres" value={regel.adres} />
                  <button type="submit" className="stil klein">
                    Weghalen
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : null}
        <form action={voegAfzenderToeActie} style={{ marginTop: 14 }}>
          <label htmlFor="adres">Een adres of een domein</label>
          <input id="adres" name="adres" type="text" inputMode="email" autoComplete="off" spellCheck={false} maxLength={320} placeholder="juf@school.be of @school.be" required />
          <label htmlFor="staat">Wat {hub.de} ermee doet</label>
          <select id="staat" name="staat" defaultValue="toegelaten">
            <option value="toegelaten">Toelaten: {hub.de} leest wat van hier komt</option>
            <option value="melding">Enkel melden: geen lezen, wel een kaart met een knop naar hun site</option>
            <option value="geblokkeerd">Blokkeren: wat van hier komt, gaat ongelezen weg</option>
          </select>
          <p className="hulp">
            “Enkel melden” is voor wie enkel een verwittiging met een link stuurt, zoals het platform van de school: het bericht zelf lees je daar. De twee velden hieronder gelden enkel dan.
          </p>
          <div className="veldenrij">
            <div>
              <label htmlFor="site">Site waar de knop naartoe mag (als die anders is dan het domein)</label>
              <input id="site" name="site" type="text" autoComplete="off" spellCheck={false} maxLength={253} placeholder="gimme.eu" />
            </div>
            <div>
              <label htmlFor="taak">Hoort bij taak</label>
              <select id="taak" name="taak" defaultValue="">
                <option value="">geen: het komt bij jullie allebei</option>
                {taken
                  .filter((taak) => taak.actief)
                  .map((taak) => (
                    <option key={taak.id} value={taak.id}>
                      {taak.naam}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <div className="knoppenrij">
            <button type="submit">Bewaren</button>
          </div>
        </form>
      </section>

      {beheerder ? (
        <section className="kaart vandaagblok" aria-labelledby="instellen">
          <h2 id="instellen">Instellen</h2>
          <ol className="hulp">
            <li>Zet bij Resend ontvangen aan en noteer het ontvangstadres (het eindigt op .resend.app, of op een eigen domein).</li>
            <li>
              Maak bij Resend een webhook voor “email.received” naar <strong>{adres ? `${adres}${MAILINGANG}` : `het adres van de app, gevolgd door ${MAILINGANG}`}</strong>.
            </li>
            <li>Plak het geheim van die webhook hieronder.</li>
            <li>Laat de gezinsmailbox alles doorsturen naar het ontvangstadres, of stuur zelf door wat {hub.de} moet lezen.</li>
          </ol>
          <form action={bewaarMailgeheimActie}>
            <input type="hidden" name="welk" value="geheim" />
            <label htmlFor="geheim">{ingesteld ? `Een nieuw geheim van de webhook (het huidige eindigt op ${geheim.zichtbaar})` : "Het geheim van de webhook"}</label>
            <input id="geheim" name="waarde" type="password" autoComplete="off" spellCheck={false} maxLength={MAX_SLEUTEL} placeholder="whsec_…" required />
            <div className="knoppenrij">
              <button type="submit">{ingesteld ? "Vervangen" : "Bewaren"}</button>
            </div>
          </form>
          {geheim.aanwezig ? (
            <form action={wisMailgeheimActie} className="knoppenrij" style={{ marginTop: "0.75rem" }}>
              <input type="hidden" name="welk" value="geheim" />
              <button type="submit" className="stil klein gevaar">
                Geheim wissen
              </button>
            </form>
          ) : null}

          <form action={bewaarMailgeheimActie} style={{ marginTop: 18 }}>
            <input type="hidden" name="welk" value="sleutel" />
            <label htmlFor="resend">{sleutel.aanwezig ? `Een nieuwe sleutel van Resend (de huidige eindigt op ${sleutel.zichtbaar})` : "Een sleutel van Resend om ontvangen mail te lezen"}</label>
            <input id="resend" name="waarde" type="password" autoComplete="off" spellCheck={false} maxLength={MAX_SLEUTEL} placeholder="re_…" required />
            <div className="knoppenrij">
              <button type="submit" className="stil">
                {sleutel.aanwezig ? "Vervangen" : "Bewaren"}
              </button>
            </div>
          </form>
          <p className="hulp" style={{ margin: "0.75rem 0 0" }}>
            {resend === "app"
              ? `${hub.De} leest ontvangen mail met de sleutel die hier bewaard is.`
              : resend === "omgeving"
                ? `${hub.De} gebruikt nu de sleutel waarmee ze mail verstuurt. Mag die enkel versturen, geef hier dan een sleutel met volledige toegang in.`
                : `Er is nog geen sleutel van Resend. Zonder kan ${hub.de} geen mail ophalen.`}{" "}
            Beide gaan versleuteld de databank in; daarna zie je enkel de laatste vier tekens.
          </p>
          {sleutel.aanwezig ? (
            <form action={wisMailgeheimActie} className="knoppenrij" style={{ marginTop: "0.75rem" }}>
              <input type="hidden" name="welk" value="sleutel" />
              <button type="submit" className="stil klein gevaar">
                Sleutel wissen
              </button>
            </form>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
