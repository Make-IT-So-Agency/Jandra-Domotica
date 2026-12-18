import type { Metadata } from "next";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding } from "@/components/jandra/melding";
import { Feiten, Paginakop, Paneel } from "@/components/jandra/paneel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { lijstHuizen } from "@/lib/bouw/huizen";
import { BRONNAMEN } from "@/lib/gezin/meelezen";
import { lijstBronnen } from "@/lib/gezin/meelezen-opslag";
import { isHoofdbeheerder } from "@/lib/rollen";
import { gezinslid } from "@/lib/toegang";

import { leesNuActie, zetBronActie } from "./acties";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Meelezen" };

const moment = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }).format(new Date(tijd));

export default async function Meeleespagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const hub = await leesHub();
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const beheerder = isHoofdbeheerder(lid.gebruiker);
  const [bronnen, huizen] = await Promise.all([lijstBronnen(), beheerder ? lijstHuizen() : Promise.resolve([])]);

  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop
        titel="Meelezen"
        onder={`${hub.De} leest mee uit wat andere delen van de app al bijhouden, zodat niemand het twee keer moet ingeven. Wat ze leest, wordt een gewone kaart voor het hele gezin: ze staat op Vandaag en in De week, met haar bron erbij.`}
      />
      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}

      {bronnen.map((stand) => (
        <Paneel
          key={stand.bron}
          titel={BRONNAMEN[stand.bron].naam}
          id={`bron-${stand.bron}`}
          uitleg={BRONNAMEN[stand.bron].uitleg}
          actie={stand.aan ? <Badge>aan</Badge> : <Badge variant="outline">uit</Badge>}
        >
          <div className="flex flex-col gap-3">
            <Feiten
              rijen={[
                ["Kaarten uit deze bron", String(stand.kaarten)],
                ["Laatst gelezen", stand.gelopen_op ? moment(stand.gelopen_op) : "nog niet"],
              ]}
            />
            {stand.fout ? <Melding soort="fout">De laatste ronde mislukte: {stand.fout}</Melding> : null}
            {beheerder ? (
              <form action={zetBronActie} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="bron" value={stand.bron} />
                <input type="hidden" name="aan" value={stand.aan ? "nee" : "ja"} />
                {stand.bron === "woning" && !stand.aan ? (
                  huizen.length === 0 ? (
                    <span className="text-sm text-muted-foreground">Er is nog geen huis in het woningdossier.</span>
                  ) : (
                    <NativeSelect name="huis" defaultValue={stand.huis_id ?? huizen[0].id} aria-label={`Het huis waarvan ${hub.de} meeleest`}>
                      {huizen.map((huis) => (
                        <NativeSelectOption key={huis.id} value={huis.id}>
                          {huis.naam}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  )
                ) : null}
                {stand.aan ? (
                  <Button type="submit" variant="destructive">
                    Uitzetten
                  </Button>
                ) : stand.bron === "woning" && huizen.length === 0 ? null : (
                  <Button type="submit">Aanzetten</Button>
                )}
              </form>
            ) : (
              <p className="text-xs text-muted-foreground">De hoofdbeheerder zet een bron aan of uit.</p>
            )}
          </div>
        </Paneel>
      ))}

      <Paneel titel="Hoe het werkt" id="hoe">
        <div className="flex flex-col gap-4">
          <Feiten
            rijen={[
              ["Wanneer", "Elke nacht, en meteen als je een bron aanzet."],
              ["Wat wijzigt in de bron", "De kaart krijgt een nieuwe versie; de oude blijft bewaard."],
              ["Wat uit de bron verdwijnt", "De kaart wordt afgesloten als ze nog moest komen. Wat voorbij is, blijft."],
              ["Een meegelezen kaart wissen", "Kan zoals elke kaart. Ze komt niet terug tot de bron zelf wijzigt."],
              ["AI-dienst", "Komt hier niet aan te pas: het is overnemen, niet begrijpen."],
            ]}
          />
          <form action={leesNuActie}>
            <Button type="submit" variant="outline">
              Nu meelezen
            </Button>
          </form>
        </div>
      </Paneel>
    </div>
  );
}
