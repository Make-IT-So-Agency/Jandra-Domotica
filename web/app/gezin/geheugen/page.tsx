import type { Metadata } from "next";

import { Search } from "lucide-react";

import { GeenToegang } from "@/components/geen-toegang";
import { Kaartlijst, Kaartrij } from "@/components/jandra/kaartrij";
import { Melding } from "@/components/jandra/melding";
import { Keuzebalk, Paginakop, Paneel, Uitklap, Veld, Vinkveld } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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

  const leeg = (tekst: string) => <p className="text-sm text-muted-foreground">{tekst}</p>;

  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop titel="Geheugen" onder={`Alles wat ${hub.de} weet: na te kijken, te verbeteren en te wissen, tot op de bron.`} />

      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}

      <form method="get" action={GEHEUGEN} className="flex flex-wrap items-center gap-x-3 gap-y-1" role="search">
        <div className="flex min-w-56 flex-1 gap-2">
          <Input type="search" name="q" defaultValue={zoek} placeholder="Zoek, bijvoorbeeld zwemmen" aria-label="Zoeken in het geheugen" maxLength={100} />
          <Button type="submit">
            <Search aria-hidden="true" />
            Zoeken
          </Button>
        </div>
        {filter !== "alles" ? <input type="hidden" name="toon" value={filter} /> : null}
        {filter !== "dingen" ? (
          <Vinkveld name="voorbij" value="ja" defaultChecked={ookVoorbij}>
            ook wat voorbij is
          </Vinkveld>
        ) : null}
      </form>

      <Keuzebalk
        wat="Soort"
        keuzes={[
          { href: pad("alles"), naam: "Alles", actief: filter === "alles" },
          ...KAARTSOORTEN.map((kaartsoort) => ({ href: pad(kaartsoort), naam: KAARTSOORTFILTERS[kaartsoort], actief: filter === kaartsoort })),
          { href: pad("dingen"), naam: "Dingen", actief: filter === "dingen" },
        ]}
      />

      {filter !== "dingen" ? (
        <Paneel>
          {kaarten.length === 0 ? (
            leeg(zoek ? `Niets gevonden voor “${zoek}”.` : "Hier staat nog niets. Voeg hieronder iets toe.")
          ) : (
            <div aria-label="Kaarten">
              <Kaartlijst plat>
                {kaarten.map((kaart) => (
                  <Kaartrij plat key={kaart.id} titel={kaart.titel} href={`${GEHEUGEN}/kaart/${kaart.id}`} onder={`${ondertitel(kaart, personen, dag, hub.De)}${prive.has(kaart.id) ? " · enkel voor jou" : ""}`} />
                ))}
              </Kaartlijst>
            </div>
          )}
        </Paneel>
      ) : null}

      {dingen.length > 0 ? (
        <Paneel titel={filter === "alles" ? "Dingen" : undefined} id="dingen">
          <Kaartlijst plat>
            {dingen.map((ding) => (
              <Kaartrij
                plat
                key={ding.id}
                titel={ding.naam}
                href={`${GEHEUGEN}/ding/${ding.id}`}
                onder={[
                  `ding${ding.soort ? `: ${ding.soort}` : ""}`,
                  ding.kaarten === 1 ? "1 kaart" : `${ding.kaarten} kaarten`,
                  [...ding.bijnamen, ...ding.opgegaan].length > 0 ? `ook: ${[...ding.bijnamen, ...ding.opgegaan].join(", ")}` : "",
                  ding.prive ? "enkel voor jou" : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            ))}
          </Kaartlijst>
        </Paneel>
      ) : filter === "dingen" ? (
        <Paneel>{leeg(zoek ? `Geen ding gevonden voor “${zoek}”.` : "Er zijn nog geen dingen. Ze ontstaan als een kaart ergens over gaat.")}</Paneel>
      ) : null}

      <Paneel titel="Iets toevoegen" id="toevoegen">
        <form action={voegKaartToeActie} className="flex flex-col gap-3">
          <Veld naam={`Wat moet ${hub.de} onthouden`} voor="nieuw-zin" uitleg="Zo blijft het bewaard als bron. De eerste regel wordt de titel. Zonder meer is het een weetje.">
            <Textarea id="nieuw-zin" name="zin" required maxLength={4000} placeholder="Finn heeft dinsdag zwemmen, zwemzak mee" />
          </Veld>
          <Fotoveld />
          <Uitklap titel="Meer aangeven: wat het is, wanneer, wie het draagt">
            <Kaartvelden voor="nieuw" personen={personen} taken={taken} />
          </Uitklap>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Vinkveld name="prive" value="ja">
              Enkel voor mij
            </Vinkveld>
            <Button type="submit">Onthouden</Button>
          </div>
        </form>
      </Paneel>

      <p className="text-xs text-muted-foreground">
        {nazichtTekst(nazicht, (tijd) =>
          new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long", timeStyle: "short" }).format(new Date(tijd)),
        )}
      </p>
    </div>
  );
}
