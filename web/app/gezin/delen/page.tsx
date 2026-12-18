import type { Metadata } from "next";
import { headers } from "next/headers";

import { GeenToegang } from "@/components/geen-toegang";
import { MAX_BERICHT } from "@/lib/gezin/begrijpen";
import { INGANG } from "@/lib/gezin/delen";
import { lijstIngangen } from "@/lib/gezin/ingangen-opslag";
import { gezinslid } from "@/lib/toegang";

import { wisIngangActie } from "./acties";
import { Gedeeld } from "./gedeeld";
import { Sleutelmaker } from "./sleutelmaker";
import { leesHub } from "@/lib/gezin/assistent-opslag";

export const dynamic = "force-dynamic";
// Wat je hier verstuurt, wordt na het antwoord aan de browser begrepen, in dezelfde functie.
export const maxDuration = 300;
export const metadata: Metadata = { title: "Delen" };

const moment = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }).format(new Date(tijd));

export default async function Delenpagina({ searchParams }: { searchParams: Promise<{ tekst?: string; zonder?: string; gedeeld?: string }> }) {
  const hub = await leesHub();
  const { tekst, zonder, gedeeld } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const ingangen = await lijstIngangen(lid.persoon.id);
  const kop = await headers();
  const adres = `${process.env.AUTH_URL?.trim() || `https://${kop.get("host") ?? ""}`}${INGANG}`;

  return (
    <>
      <h1>Delen</h1>
      <p className="inleiding">Een bericht, een link of een foto uit een andere app naar {hub.de} sturen, zonder over te typen.</p>

      <Gedeeld tekst={(tekst ?? "").slice(0, MAX_BERICHT)} zonderFotos={zonder === "fotos"} verwacht={gedeeld === "1"} />

      <section className="kaart vandaagblok" aria-labelledby="android">
        <h2 id="android">Op Android</h2>
        <p>Zet Jandra op je beginscherm (in Chrome: menu, “App installeren”). Daarna staat Jandra in het deelblad van elke app: tik op Delen, kies Jandra, en je komt hier uit met alles al ingevuld.</p>
      </section>

      <section className="kaart vandaagblok" aria-labelledby="apple">
        <h2 id="apple">Op iPhone en iPad</h2>
        <p>Daar kan een web-app niet in het deelblad staan. Een Opdracht doet hetzelfde: je maakt ze één keer, met een sleutel die enkel van jou is.</p>
        <ol>
          <li>Maak hieronder een sleutel en kopieer ze.</li>
          <li>Open de app Opdrachten, tik op + en noem ze “Naar Jandra”. Zet in de details “Toon in deelblad” aan.</li>
          <li>
            Voeg de taak “Vraag inhoud van URL op” toe, met adres <code style={{ wordBreak: "break-all" }}>{adres}</code>, methode POST, en bij Kopteksten: <code>Authorization</code> met waarde <code>Bearer</code>, een spatie en je sleutel.
          </li>
          <li>
            Kies bij Aanvraagtekst “Formulier”. Voeg een tekstveld <code>tekst</code> toe met de invoer van de opdracht, en voor foto&apos;s een bestandsveld <code>foto</code>.
          </li>
          <li>Voor foto&apos;s: zet er de taken “Pas afbeeldingsgrootte aan” (1600 breed) en “Converteer afbeelding” (JPEG) voor.</li>
          <li>Voeg “Toon melding” toe met het antwoord, zodat je ziet dat het aankwam.</li>
        </ol>
        <p className="hulp">Met “Hé Siri, Naar Jandra” werkt dezelfde Opdracht ook met je stem, als je er de taak “Vraag om invoer” in zet voor als er niets gedeeld is.</p>

        <h3>Jouw sleutels</h3>
        {ingangen.length === 0 ? (
          <p className="leeg">Nog geen sleutel.</p>
        ) : (
          <ul className="signalen" style={{ marginBottom: 16 }}>
            {ingangen.map((ingang) => (
              <li key={ingang.id} className="signaal">
                <div>
                  <strong>{ingang.naam}</strong>
                  <span className="hulp">
                    {ingang.laatst_gebruikt ? `werkte laatst op ${moment(ingang.laatst_gebruikt)} · ${ingang.gebruikt} keer gebruikt` : "nog niet gebruikt"} · gemaakt op {moment(ingang.created_at)}
                  </span>
                </div>
                <form action={wisIngangActie} className="knoppenrij">
                  <input type="hidden" name="id" value={ingang.id} />
                  <button type="submit" className="stil klein">
                    Weghalen
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <Sleutelmaker />
        <p className="hulp">Wie de sleutel heeft, kan in jouw naam iets naar {hub.de} sturen, maar niets lezen. Toestel kwijt: haal de sleutel hier weg.</p>
      </section>
    </>
  );
}
