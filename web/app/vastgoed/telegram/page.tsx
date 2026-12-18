import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Stappen, Tussenkop, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { botMagHier, laadKoppeling, leesToegang, type Botstand, type Toegang } from "@/lib/bouw/telegram-koppeling";
import { COMMANDOS } from "@/lib/bouw/telegramregels";
import { datumTijd } from "@/lib/format";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import {
  herinneringenHierActie,
  idToevoegenActie,
  intrekkenActie,
  koppelActie,
  ontkoppelActie,
  opnieuwKoppelenActie,
  testberichtActie,
  toelatenActie,
  vergeetAanvraagActie,
} from "./acties";
import { Klapkaart, opsomming, tekstlink } from "../klapkaart";

export const dynamic = "force-dynamic";

const tussentitel = "font-heading text-base font-semibold";
/** Wie de bot mag gebruiken, of erom vroeg: naam links, knoppen rechts. */
const chatlijst = "divide-y rounded-xl border bg-card";
const chatrij = "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3.5 py-2.5 text-sm [overflow-wrap:anywhere]";
const letOp = "border-let-op/40 bg-let-op-zacht text-let-op";

/** Stap 1 en 2: een bot maken bij BotFather, en zijn token hier plakken. */
function Koppelen({ hier }: { hier: boolean }) {
  return (
    <>
      <Paneel titel="Stap 1: maak een bot in Telegram">
        <div className="flex flex-col gap-3">
          <Stappen>
            <li>
              Open Telegram en zoek <strong>@BotFather</strong>, of tik op{" "}
              <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer" className={tekstlink}>
                t.me/BotFather
              </a>
              . Dat is de bot van Telegram zelf om bots te maken; hij heeft een blauw vinkje.
            </li>
            <li>
              Stuur <code>/newbot</code>.
            </li>
            <li>
              Geef een naam die iedereen mag zien, <strong>zonder straatnaam of adres</strong>, bv. <em>Jandra Bouw</em>.
            </li>
            <li>
              Geef een gebruikersnaam die op <code>bot</code> eindigt, bv. <em>jandra_bouw_bot</em>. Is ze al bezet, kies
              dan een andere.
            </li>
            <li>
              BotFather antwoordt met een <strong>token</strong>: een lange code zoals <code>123456789:AAH…</code>. Tik erop
              om het te kopiëren.
            </li>
          </Stappen>
          <Melding soort="let-op">
            Het token is het wachtwoord van de bot. Plak het enkel hieronder: niet in een chat, een mail of een gesprek met
            Claude. Kwam het toch ergens terecht, vraag dan bij BotFather een nieuw met <code>/revoke</code> en koppel
            opnieuw.
          </Melding>
        </div>
      </Paneel>

      <Paneel titel="Stap 2: koppel de bot">
        <form action={koppelActie} className="flex flex-col gap-3">
          <Veld
            naam="Token van BotFather"
            voor="token"
            uitleg={
              <>
                De app kijkt het token na bij Telegram, zet de webhook en de commando&apos;s, en bewaart het token versleuteld in
                de databank. Het is een andere bot dan die van Opvang: dat token weigert de app.
              </>
            }
          >
            <Input id="token" name="token" type="password" autoComplete="off" spellCheck={false} required placeholder="123456789:AAH…" disabled={!hier} />
          </Veld>
          <Knoppenrij>
            <Button type="submit" disabled={!hier}>
              Koppelen
            </Button>
          </Knoppenrij>
        </form>
      </Paneel>
    </>
  );
}

function Stand({ stand, toegang }: { stand: Botstand; toegang: Toegang }) {
  const bot = stand.bot ? `https://t.me/${stand.bot}` : null;
  const herinneringen = toegang.toegelaten.find((chat) => chat.id === toegang.chat);
  return (
    <Paneel titel="Stand">
      <div className="flex flex-col gap-3 text-sm">
        <p>
          Gekoppeld met{" "}
          {bot ? (
            <a href={bot} target="_blank" rel="noopener noreferrer" className={tekstlink}>
              @{stand.bot}
            </a>
          ) : (
            "de bot"
          )}
          .
        </p>
        {stand.fout ? <Melding soort="fout">{stand.fout}</Melding> : null}
        {stand.webhook ? (
          <ul className="flex flex-col gap-1">
            <li>
              {stand.webhook.juist ? (
                <Badge variant="secondary">berichten komen in de app toe</Badge>
              ) : (
                <Badge variant="outline" className={`h-auto whitespace-normal ${letOp}`}>
                  berichten gaan naar {stand.webhook.url || "nergens"}: koppel opnieuw
                </Badge>
              )}
            </li>
            {stand.webhook.wachtend > 0 ? (
              <li>{stand.webhook.wachtend === 1 ? "1 bericht wacht" : `${stand.webhook.wachtend} berichten wachten`} bij Telegram</li>
            ) : null}
            {stand.webhook.laatsteFout ? (
              <li>
                Laatste fout{stand.webhook.laatsteFoutOp ? ` (${datumTijd(stand.webhook.laatsteFoutOp)})` : ""}:{" "}
                {stand.webhook.laatsteFout}
              </li>
            ) : null}
          </ul>
        ) : null}
        <p>
          Herinneringen gaan naar:{" "}
          {herinneringen ? (
            <strong>{herinneringen.naam}</strong>
          ) : (
            <span className="text-xs text-muted-foreground">nog geen chat gekozen (zie stap 3)</span>
          )}
        </p>
        <form className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="outline" formAction={opnieuwKoppelenActie}>
            Opnieuw koppelen
          </Button>
          {herinneringen ? (
            <Button type="submit" variant="outline" formAction={testberichtActie}>
              Testbericht sturen
            </Button>
          ) : null}
          <Bevestigknop vraag="De bot ontkoppelen? Hij stuurt dan niets meer tot je opnieuw koppelt." formAction={ontkoppelActie}>
            Ontkoppelen
          </Bevestigknop>
        </form>
      </div>
    </Paneel>
  );
}

function Toegangslijsten({ toegang, bot }: { toegang: Toegang; bot: string | null }) {
  const link = bot ? `https://t.me/${bot}` : null;
  return (
    <>
      <Paneel titel="Stap 3: wie de bot mag gebruiken" id="toegang">
        <Stappen>
          <li>
            Open{" "}
            {link ? (
              <a href={link} target="_blank" rel="noopener noreferrer" className={tekstlink}>
                @{bot}
              </a>
            ) : (
              "de bot"
            )}{" "}
            in Telegram en tik op <strong>Start</strong>. Sandra doet hetzelfde op haar gsm.
          </li>
          <li>
            Maak in Telegram een groep met jullie twee, voeg de bot toe als lid
            {bot ? (
              <>
                {" "}
                (zoek op <code>@{bot}</code>)
              </>
            ) : null}
            , en typ in de groep <code>/start</code>.
          </li>
          <li>
            <Link href="/vastgoed/telegram#toegang" className={tekstlink}>
              Vernieuw deze pagina
            </Link>
            : wie vroeg, staat hieronder. Laat jullie allebei <strong>en</strong> de groep toe: in een groep moeten de groep en elke
            persoon toegelaten zijn.
          </li>
          <li>
            Kies bij de groep <strong>Herinneringen hierheen</strong>. <code>/hier</code> typen in de groep doet hetzelfde.
          </li>
        </Stappen>
      </Paneel>

      <h3 className={tussentitel}>Wacht op toegang</h3>
      {toegang.aanvragen.length === 0 ? (
        <Leeg>Niemand.</Leeg>
      ) : (
        <ul className={chatlijst}>
          {toegang.aanvragen.map((aanvraag) => (
            <li key={aanvraag.id}>
              <form action={toelatenActie} className={chatrij}>
                <input type="hidden" name="chat_id" value={aanvraag.id} />
                <span>
                  <strong>{aanvraag.naam}</strong>{" "}
                  <span className="text-xs text-muted-foreground">
                    {aanvraag.soort} · {datumTijd(aanvraag.op)} · id {aanvraag.id}
                  </span>
                </span>
                <Knoppenrij>
                  <Button type="submit" size="sm">
                    Toelaten
                  </Button>
                  {aanvraag.soort === "groep" ? (
                    <Button type="submit" name="herinneringen" value="ja" variant="outline" size="sm">
                      Toelaten, met de herinneringen
                    </Button>
                  ) : null}
                  <Button type="submit" variant="outline" size="sm" formAction={vergeetAanvraagActie}>
                    Negeren
                  </Button>
                </Knoppenrij>
              </form>
            </li>
          ))}
        </ul>
      )}

      <h3 className={tussentitel}>Toegelaten</h3>
      {toegang.toegelaten.length === 0 ? (
        <Leeg>Nog niemand.</Leeg>
      ) : (
        <ul className={chatlijst}>
          {toegang.toegelaten.map((chat) => (
            <li key={chat.id}>
              <form action={intrekkenActie} className={chatrij}>
                <input type="hidden" name="chat_id" value={chat.id} />
                <span>
                  <strong>{chat.naam}</strong>{" "}
                  <span className="text-xs text-muted-foreground">
                    {chat.soort} · id {chat.id}
                  </span>{" "}
                  {toegang.chat === chat.id ? (
                    <Badge variant="secondary" className="align-middle">
                      herinneringen
                    </Badge>
                  ) : null}
                </span>
                <Knoppenrij>
                  {toegang.chat !== chat.id ? (
                    <Button type="submit" variant="outline" size="sm" formAction={herinneringenHierActie}>
                      Herinneringen hierheen
                    </Button>
                  ) : null}
                  <Bevestigknop vraag={`${chat.naam} de toegang tot de bot afnemen?`} variant="outline" size="sm">
                    Intrekken
                  </Bevestigknop>
                </Knoppenrij>
              </form>
            </li>
          ))}
        </ul>
      )}

      <Klapkaart kop="Een id met de hand toevoegen">
        <form action={idToevoegenActie} className="flex flex-col gap-3">
          <Veldenrij kolommen={3}>
            <Veld naam="Telegram-id" voor="telegram_id">
              <Input id="telegram_id" name="telegram_id" inputMode="numeric" required placeholder="-100123456789" />
            </Veld>
            <Veld naam="Naam" voor="chatnaam">
              <Input id="chatnaam" name="naam" required maxLength={80} placeholder="Sandra" />
            </Veld>
            <Veld naam="Soort" voor="chatsoort">
              <NativeSelect id="chatsoort" name="soort" defaultValue="persoon">
                <NativeSelectOption value="persoon">Persoon</NativeSelectOption>
                <NativeSelectOption value="groep">Groep</NativeSelectOption>
              </NativeSelect>
            </Veld>
          </Veldenrij>
          <Hulp>De bot geeft het id met /id. Dat van een groep begint met een minteken.</Hulp>
          <Knoppenrij>
            <Button type="submit">Toelaten</Button>
          </Knoppenrij>
        </form>
      </Klapkaart>
    </>
  );
}

export default async function Telegrampagina({
  searchParams,
}: {
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const { melding, soort } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const hier = botMagHier();
  let stand: Botstand;
  let toegang: Toegang;
  try {
    [stand, toegang] = await Promise.all([laadKoppeling(), leesToegang()]);
  } catch (fout) {
    return (
      <Pagina>
        <Paginakop titel="Telegram" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }
  const gekoppeld = stand.token === "leesbaar";

  return (
    <Pagina>
      <Paginakop
        titel="Telegram"
        onder="De bot van Bouw stuurt elke ochtend naar jullie groep in Telegram wat er moet gebeuren: keuzes met een deadline, facturen, actiepunten, onderhoud en garanties, wat morgen begint, en op maandag de week. Het is een andere bot dan die van Opvang. Je koppelt hem hier, in drie stappen; enkel de bot zelf maak je in Telegram. Zonder bot werkt de rest van Bouw gewoon."
      />

      <Urlmelding soort={soort} melding={melding} />

      {!hier ? (
        <Melding soort="let-op">Dit is een testversie van de app. De bot werkt enkel in de gewone app: koppel en beheer hem daar.</Melding>
      ) : null}

      {stand.token === "onleesbaar" ? (
        <Melding soort="let-op">
          Er staat een token, maar het is niet meer te lezen: wellicht veranderde de geheime sleutel van de app
          (AUTH_SECRET). Plak het token hieronder opnieuw.
        </Melding>
      ) : null}

      {gekoppeld ? (
        <>
          <Stand stand={stand} toegang={toegang} />
          <Toegangslijsten toegang={toegang} bot={stand.bot} />
          <Klapkaart kop="Een andere bot koppelen">
            <Koppelen hier={hier} />
          </Klapkaart>
        </>
      ) : (
        <>
          <Koppelen hier={hier} />
          {toegang.toegelaten.length > 0 || toegang.aanvragen.length > 0 ? (
            <Toegangslijsten toegang={toegang} bot={stand.bot} />
          ) : null}
        </>
      )}

      <Tussenkop>Hoe het werkt</Tussenkop>
      <Klapkaart kop="Wat de bot stuurt">
        <p className="text-sm">Elke ochtend om half negen (in de winter half acht), naar de chat voor de herinneringen:</p>
        <ul className={opsomming}>
          <li>een keuze waarvan de deadline nadert: 14, 7, 3 en 1 dag vooraf, op de dag zelf en de dag erna;</li>
          <li>een factuur: 3 dagen voor de vervaldag, op de dag zelf en de dag erna;</li>
          <li>een actiepunt: de dag ervoor, op de dag zelf en de dag erna;</li>
          <li>onderhoud: een week vooraf en op de dag zelf, en elke maand zolang het te laat is;</li>
          <li>een garantie die afloopt: twee maanden, een maand en een week vooraf;</li>
          <li>wat morgen begint, een mijlpaal van vandaag, en op maandag de week.</li>
        </ul>
        <p className="text-sm">
          Elke melding vertrekt maar één keer. Meteen, zonder te wachten op de ochtend: wat een architect of aannemer via
          zijn link instuurt, en wat een aannemer hersteld meldt.
        </p>
      </Klapkaart>
      <Klapkaart kop={<>Commando&apos;s</>}>
        <ul className={opsomming}>
          {COMMANDOS.map(({ commando, uitleg }) => (
            <li key={commando}>
              <code>/{commando}</code>: {uitleg}
            </li>
          ))}
        </ul>
        <Hulp>Typ ze met de schuine streep ervoor: gewone berichten leest de bot niet.</Hulp>
      </Klapkaart>
      <Klapkaart kop="Komt er niets aan?">
        <ul className={opsomming}>
          <li>Staat er bij Stand een fout, of gaan de berichten naar een ander adres? Tik op Opnieuw koppelen.</li>
          <li>Staan jullie allebei én de groep bij Toegelaten?</li>
          <li>Is er een chat gekozen voor de herinneringen? Stuur dan een testbericht.</li>
          <li>Werd de bot uit de groep gezet? Voeg hem opnieuw toe.</li>
          <li>Een nieuw token, na /revoke bij BotFather? Plak het bij Een andere bot koppelen.</li>
        </ul>
      </Klapkaart>
    </Pagina>
  );
}
