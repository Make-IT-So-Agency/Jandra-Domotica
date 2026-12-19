import type { Metadata } from "next";

import { GeenToegang } from "@/components/geen-toegang";
import { Ballonkop } from "@/components/jandra/ballon";
import { Kaartlijst, Kaartrij } from "@/components/jandra/kaartrij";
import { Melding } from "@/components/jandra/melding";
import { Paginakop, Paneel } from "@/components/jandra/paneel";
import { Dragerlabel } from "@/components/jandra/persoonsteken";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import { GEHEUGEN, ZEKERHEIDNAMEN, draagtTekst } from "@/lib/gezin/geheugen";
import { lijstKaarten } from "@/lib/gezin/geheugen-opslag";
import { lijstDragers, lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { BEGINRITME, PATROONNAMEN, geldendeRitmes, hoeVaak, openVoorstellen, zekerheidstekst, type OpenVoorstel } from "@/lib/gezin/ritmes";
import { gehouden, geleerdOver, lijstBeslist, lijstHerkend } from "@/lib/gezin/ritmes-opslag";
import { dragerVan } from "@/lib/gezin/week";
import { gezinslid } from "@/lib/toegang";

import { jaActie, neeActie, nogNodigActie, terughalenActie } from "./acties";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ritmes" };

const KEUZES = ["wekelijks", "tweewekelijks", "maandelijks", "jaarlijks"] as const;

export default async function Ritmespagina({ searchParams }: { searchParams: Promise<{ melding?: string; soort?: string }> }) {
  const hub = await leesHub();
  const { melding, soort } = await searchParams;
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const dag = vandaag();
  const [kaarten, taken, personen, dragers, beslist] = await Promise.all([lijstKaarten(lid.persoon.id), lijstTaken(), lijstPersonen(), lijstDragers(), lijstBeslist()]);
  const ritmes = geldendeRitmes(kaarten, dag);
  const [herkend, geleerd] = await Promise.all([lijstHerkend(lid.persoon.id, beslist), geleerdOver(ritmes.map((regel) => regel.kaart))]);
  const blijft = gehouden(beslist);
  const nogNodig = ritmes.filter((regel) => geleerd.get(regel.kaart.id)?.nogNodig && !blijft.has(regel.kaart.id));
  const open = openVoorstellen(taken, new Set(beslist.keys()), dag);
  const geweigerd = BEGINRITME.filter((voorstel) => beslist.get(voorstel.sleutel) === "nee");
  const taaknaam = new Map(taken.map((taak) => [taak.id, taak.naam]));

  // De voorstellen per taak, in de volgorde van de afspraak; wat geen taak heeft, komt achteraan.
  const groepen = new Map<string, OpenVoorstel[]>();
  for (const rij of open) {
    const naam = rij.taak?.naam ?? "Zonder taak in jullie afspraak";
    groepen.set(naam, [...(groepen.get(naam) ?? []), rij]);
  }
  const wieZiet = (rij: OpenVoorstel) => {
    if (!rij.taak) return "";
    const drager = dragerVan({ taak_id: rij.taak.id, draagt_soort: null, draagt_persoon_id: null } as Parameters<typeof dragerVan>[0], rij.dag, dragers, personen);
    return drager.naam ? `komt het bij ${drager.samen ? "jullie allebei" : drager.naam}` : "";
  };

  const hulp = "text-sm text-muted-foreground";
  const kleurVan = (naam: string) => personen.find((persoon) => persoon.naam === naam)?.kleur ?? null;
  /** Ja met een dag en hoe vaak, of nee: de twee knoppen bij een voorstel. */
  const jaNee = (sleutel: string, titel: string, dagwaarde: string, herhaling: string, keuzes: { waarde: string; naam: string }[], metTitel: boolean, wat: string) => (
    <>
      <form action={jaActie} className="flex min-w-0 flex-1 basis-72 items-center gap-2">
        <input type="hidden" name="sleutel" value={sleutel} />
        {metTitel ? <input type="hidden" name="titel" value={titel} /> : null}
        <Input name="dag" type="date" defaultValue={dagwaarde} required aria-label={`${wat} voor ${titel}`} className="min-w-0 flex-1 px-2" />
        <NativeSelect name="herhaling" defaultValue={herhaling} aria-label={`Hoe vaak voor ${titel}`} className="min-w-0 flex-1">
          {keuzes.map((keuze) => (
            <NativeSelectOption key={keuze.waarde} value={keuze.waarde}>
              {keuze.naam}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button type="submit">Ja</Button>
      </form>
      <form action={neeActie}>
        <input type="hidden" name="sleutel" value={sleutel} />
        <Button type="submit" variant="outline">
          Nee
        </Button>
      </form>
    </>
  );

  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop titel="Ritmes" onder="Wat in jullie gezin terugkomt: elke week, elke maand, elk jaar. De avond voor een ritme valt, staat het in de planning bij wie het draagt." />
      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}

      <Paneel titel="Jullie ritmes" id="gelden">
        {ritmes.length === 0 ? (
          <p className={hulp}>Nog geen ritmes. Zeg hieronder ja op een voorstel, of zeg in het gesprek wat terugkomt (“elke dinsdag zwemmen”).</p>
        ) : (
          <Kaartlijst plat>
            {ritmes.map(({ kaart, volgende }) => {
              const drager = draagtTekst(kaart, personen, hub.De) || (volgende ? dragerVan(kaart, volgende, dragers, personen, hub.De).naam : "");
              return (
                <Kaartrij
                  plat
                  key={kaart.id}
                  titel={kaart.titel}
                  href={`${GEHEUGEN}/kaart/${kaart.id}`}
                  onder={[
                    hoeVaak(kaart.herhaling!),
                    volgende ? `volgende keer ${dagTekst(volgende)}` : "geen vaste dag",
                    kaart.taak_id ? (taaknaam.get(kaart.taak_id) ?? "") : "",
                    zekerheidstekst(ZEKERHEIDNAMEN[kaart.zekerheid], geleerd.get(kaart.id)?.gedaan ?? 0),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  wie={drager ? <Dragerlabel naam={drager} kleur={kleurVan(drager)} /> : null}
                />
              );
            })}
          </Kaartlijst>
        )}
        <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">Een ritme wijzigen of stoppen doe je op zijn kaart: tik op de naam.</p>
      </Paneel>

      {nogNodig.length > 0 ? (
        <Paneel titel="Nog nodig?" id="nognodig" uitleg={`Bij deze ritmes zeiden jullie de laatste twee keren “niet nodig”. ${hub.De} stopt niets zelf.`}>
          <Kaartlijst plat>
            {nogNodig.map(({ kaart }) => (
              <Kaartrij
                plat
                key={kaart.id}
                titel={kaart.titel}
                href={`${GEHEUGEN}/kaart/${kaart.id}`}
                onder={hoeVaak(kaart.herhaling!)}
                knoppen={
                  <>
                    <form action={nogNodigActie}>
                      <input type="hidden" name="kaart" value={kaart.id} />
                      <input type="hidden" name="keuze" value="stop" />
                      <Button type="submit" size="sm">
                        Stop dit ritme
                      </Button>
                    </form>
                    <form action={nogNodigActie}>
                      <input type="hidden" name="kaart" value={kaart.id} />
                      <input type="hidden" name="keuze" value="houden" />
                      <Button type="submit" size="sm" variant="outline">
                        Houden
                      </Button>
                    </form>
                  </>
                }
              />
            ))}
          </Kaartlijst>
        </Paneel>
      ) : null}

      {herkend.length > 0 ? (
        <Paneel
          titel="Herkend uit wat jullie ingaven"
          id="herkend"
          uitleg={`Wat volgens ${hub.de} terugkomt, met het bewijs erbij. Bij elk staat hoe zeker ze is: na twee keer is het “misschien”, na drie of vier keer zonder gat wordt het zekerder. Zeg ja en ${hub.de} zet het voortaan zelf klaar; zeg nee en ze zwijgt erover.`}
        >
          <Kaartlijst plat>
            {herkend.map((rij) => (
              <Kaartrij
                plat
                key={rij.sleutel}
                titel={rij.titel}
                vlag={
                  <Badge variant="outline" className={rij.zekerheid === "zeker" || rij.zekerheid === "vrij zeker" ? "border-primary/30 bg-secondary text-primary" : "border-let-op/40 bg-let-op-zacht text-let-op"}>
                    {rij.zekerheid}
                  </Badge>
                }
                onder={`${PATROONNAMEN[rij.soort]}${rij.taak_id && taaknaam.get(rij.taak_id) ? ` · ${taaknaam.get(rij.taak_id)}` : ""} · gezien op ${rij.gezien.map(dagTekst).join(", ")}${rij.overgeslagen > 0 ? ` · ${rij.overgeslagen === 1 ? "één keer" : `${rij.overgeslagen} keer`} overgeslagen` : ""}`}
                knoppen={jaNee(rij.sleutel, rij.titel, rij.dag, rij.soort, [...KEUZES, "halfjaarlijks" as const].map((keuze) => ({ waarde: keuze, naam: PATROONNAMEN[keuze] })), true, "Volgende keer")}
              >
                {rij.zekerheid === "onzeker" || rij.reden ? (
                  <span className="flex flex-col text-xs text-muted-foreground">
                    {rij.zekerheid === "onzeker" ? <span>{hub.De} kon dit niet narekenen: de dagen liggen niet even ver uit elkaar. Het is een vermoeden van de AI.</span> : null}
                    {rij.reden ? <span>Volgens de AI: {rij.reden}</span> : null}
                  </span>
                ) : null}
              </Kaartrij>
            ))}
          </Kaartlijst>
        </Paneel>
      ) : null}

      <Paneel
        titel={`Voorstellen van ${hub.de}`}
        id="voorstellen"
        uitleg={open.length === 0 ? undefined : "Een beginritme bij jullie taken. Niets hiervan geldt tot een van jullie ja zegt; pas de dag en hoe vaak gerust aan. De dag die er staat is een aanzet."}
      >
        {open.length === 0 ? (
          <p className={hulp}>Geen voorstellen meer. Over alles is beslist.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {[...groepen.entries()].map(([naam, rijen]) => (
              <div key={naam} className="flex flex-col gap-2">
                <Ballonkop>{naam}</Ballonkop>
                <Kaartlijst plat>
                  {rijen.map((rij) => (
                    <Kaartrij
                      plat
                      key={rij.voorstel.sleutel}
                      titel={rij.voorstel.titel}
                      onder={`${rij.voorstel.reden}${wieZiet(rij) ? ` Bij een ja ${wieZiet(rij)}.` : ""}`}
                      knoppen={jaNee(rij.voorstel.sleutel, rij.voorstel.titel, rij.dag, rij.voorstel.herhaling, KEUZES.map((keuze) => ({ waarde: keuze, naam: hoeVaak(keuze) })), false, "Eerste keer")}
                    />
                  ))}
                </Kaartlijst>
              </div>
            ))}
            <form action={neeActie} className="border-t pt-3">
              {open.map((rij) => (
                <input key={rij.voorstel.sleutel} type="hidden" name="sleutel" value={rij.voorstel.sleutel} />
              ))}
              <Button type="submit" variant="destructive" size="sm">
                Nee op alles wat hier nog staat
              </Button>
            </form>
          </div>
        )}
      </Paneel>

      {geweigerd.length > 0 ? (
        <Paneel titel="Waar jullie nee op zeiden" id="geweigerd">
          <ul className="flex flex-col divide-y">
            {geweigerd.map((voorstel) => (
              <li key={voorstel.sleutel} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <span className="text-sm font-medium">{voorstel.titel}</span>
                <form action={terughalenActie}>
                  <input type="hidden" name="sleutel" value={voorstel.sleutel} />
                  <Button type="submit" size="sm" variant="outline">
                    Toch voorstellen
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </Paneel>
      ) : null}
    </div>
  );
}
