import type { Metadata } from "next";
import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Kaartlijst, Kaartrij } from "@/components/jandra/kaartrij";
import { Melding } from "@/components/jandra/melding";
import { Paginakop, Paneel } from "@/components/jandra/paneel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { GEHEUGEN } from "@/lib/gezin/geheugen";
import { REGELS, STANDNAMEN, isZeker, kiesVragen, type Regelnaam, type Regelstand } from "@/lib/gezin/onderhoud";
import { lijstGedaan, lijstOpen, lijstRegels, metavragen } from "@/lib/gezin/onderhoud-opslag";
import { gezinslid } from "@/lib/toegang";

import { beslisActie, draaiTerugActie, zetRegelActie } from "./acties";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Onderhoud" };

const moment = (tijd: string) => new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }).format(new Date(tijd));

/** Eén knop is één formulier: de keuze reist mee als verborgen veld. */
function regelknop(regel: Regelnaam, stand: Regelstand, tekst: string, eerste: boolean) {
  return (
    <form action={zetRegelActie} key={stand}>
      <input type="hidden" name="regel" value={regel} />
      <input type="hidden" name="stand" value={stand} />
      <Button type="submit" size="sm" variant={eerste ? "default" : "outline"}>
        {tekst}
      </Button>
    </form>
  );
}

export default async function Onderhoudspagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const hub = await leesHub();
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const [open, gedaan, regels] = await Promise.all([lijstOpen(lid.persoon.id), lijstGedaan(lid.persoon.id), lijstRegels()]);
  const { tonen, rest } = kiesVragen(open);
  const meta = metavragen(regels);

  const hulp = "text-xs text-muted-foreground";

  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop
        titel="Onderhoud"
        onder={`${hub.De} houdt het geheugen proper en stelt voor wat ze niet zelf durft te beslissen. Uit jullie antwoorden leert ze: wat jullie telkens goedkeuren, mag ze na een tijd zelf doen; waar jullie telkens nee op zeggen, vraagt ze niet meer.`}
      />
      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}

      {meta.length > 0 ? (
        <Paneel titel={`Mag ${hub.de} hier zelf over beslissen?`} id="leren">
          <Kaartlijst plat>
            {meta.map(({ regel, vraag }) => (
              <Kaartrij
                plat
                key={regel}
                titel={REGELS[regel].naam}
                onder={
                  vraag === "vanzelf"
                    ? `Jullie zeiden hier drie keer op rij ja op. Zal ${hub.de} dit voortaan zelf doen? Wat ze doet, staat hieronder en is terug te draaien.`
                    : `Jullie zeiden hier drie keer op rij nee op. Zal ${hub.de} hier niet meer naar vragen?`
                }
                knoppen={
                  <>
                    {vraag === "vanzelf" ? regelknop(regel, "vanzelf", "Ja, doe het zelf", true) : regelknop(regel, "nooit", "Ja, vraag het niet meer", true)}
                    {regelknop(regel, "vragen", "Blijf het vragen", false)}
                  </>
                }
              />
            ))}
          </Kaartlijst>
        </Paneel>
      ) : null}

      <Paneel titel={`Vragen van ${hub.de}`} id="vragen">
        {tonen.length === 0 ? (
          <p className="text-sm text-muted-foreground">Geen vragen. {hub.De} kijkt elke nacht opnieuw.</p>
        ) : (
          <>
            <Kaartlijst plat>
              {tonen.map((rij) => (
                <Kaartrij
                  plat
                  key={rij.id}
                  titel={rij.titel}
                  href={`${GEHEUGEN}/kaart/${rij.kaart_id}`}
                  vlag={
                    isZeker(rij.regel) ? null : (
                      <Badge variant="outline" className="border-let-op/40 bg-let-op-zacht text-let-op">
                        niet zeker
                      </Badge>
                    )
                  }
                  onder={noem(rij.reden, hub)}
                  knoppen={
                    <>
                      <form action={beslisActie}>
                        <input type="hidden" name="id" value={rij.id} />
                        <input type="hidden" name="antwoord" value="ja" />
                        <Button type="submit" size="sm">
                          {REGELS[rij.regel].ja}
                        </Button>
                      </form>
                      <form action={beslisActie}>
                        <input type="hidden" name="id" value={rij.id} />
                        <input type="hidden" name="antwoord" value="nee" />
                        <Button type="submit" size="sm" variant="outline">
                          {REGELS[rij.regel].nee}
                        </Button>
                      </form>
                    </>
                  }
                >
                  {rij.ander_kaart_id ? (
                    <span className={hulp}>
                      Bij samenvoegen blijft{" "}
                      <Link href={`${GEHEUGEN}/kaart/${rij.ander_kaart_id}`} className="underline underline-offset-2">
                        de volledigste kaart
                      </Link>
                      ; de andere gaat naar wat voorbij is.
                    </span>
                  ) : null}
                </Kaartrij>
              ))}
            </Kaartlijst>
            {rest > 0 ? (
              <p className={`${hulp} mt-3 border-t pt-3`}>
                Nog {rest === 1 ? "1 vraag wacht" : `${rest} vragen wachten`}. {hub.De} toont er hoogstens vijf tegelijk, de zekerste eerst.
              </p>
            ) : null}
          </>
        )}
      </Paneel>

      {gedaan.length > 0 ? (
        <Paneel titel="Wat er gebeurde" id="gedaan" uitleg={`De laatste twee weken. Niets is gewist: terugdraaien zet alles zoals het was, en ${hub.de} leert ervan.`}>
          <Kaartlijst plat>
            {gedaan.map((rij) => (
              <Kaartrij
                plat
                key={rij.id}
                titel={rij.titel}
                href={`${GEHEUGEN}/kaart/${rij.kaart_id}`}
                vlag={rij.staat === "vanzelf" ? <Badge variant="secondary">door {hub.de} zelf</Badge> : null}
                onder={`${REGELS[rij.regel].ja}${rij.beslist_op ? ` · ${moment(rij.beslist_op)}` : ""} · ${noem(rij.reden, hub)}`}
                knoppen={
                  <form action={draaiTerugActie}>
                    <input type="hidden" name="id" value={rij.id} />
                    <Button type="submit" size="sm" variant="outline">
                      Terugdraaien
                    </Button>
                  </form>
                }
              />
            ))}
          </Kaartlijst>
        </Paneel>
      ) : null}

      <Paneel titel={`Hoe ${hub.de} het aanpakt`} id="regels" uitleg={`Per soort voorstel: wat jullie tot nu antwoordden en wat ${hub.de} ermee doet. Je kan het hier altijd zelf wijzigen.`}>
        <ul className="flex flex-col divide-y">
          {(Object.keys(REGELS) as Regelnaam[]).map((regel) => {
            const geheugen = regels.get(regel)!;
            return (
              <li key={regel} className="grid gap-2 py-3 first:pt-0 last:pb-0 breed:grid-cols-[1fr_auto] breed:items-center breed:gap-4">
                <div>
                  <p className="text-sm font-semibold">{REGELS[regel].naam}</p>
                  <p className={hulp}>
                    {geheugen.ja} keer ja · {geheugen.nee} keer nee
                    {REGELS[regel].magVanzelf ? "" : ` · hier is ${hub.de} niet zeker genoeg van om het ooit zelf te doen`}
                  </p>
                </div>
                <form action={zetRegelActie} className="flex gap-2">
                  <input type="hidden" name="regel" value={regel} />
                  <NativeSelect name="stand" defaultValue={geheugen.stand} aria-label={`Wat ${hub.de} doet met: ${REGELS[regel].naam}`} className="min-w-44 flex-1">
                    <NativeSelectOption value="vragen">{STANDNAMEN.vragen}</NativeSelectOption>
                    {REGELS[regel].magVanzelf ? <NativeSelectOption value="vanzelf">{STANDNAMEN.vanzelf}</NativeSelectOption> : null}
                    <NativeSelectOption value="nooit">{STANDNAMEN.nooit}</NativeSelectOption>
                  </NativeSelect>
                  <Button type="submit" variant="outline">
                    Bewaren
                  </Button>
                </form>
              </li>
            );
          })}
        </ul>
      </Paneel>
    </div>
  );
}
