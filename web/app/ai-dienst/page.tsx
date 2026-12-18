import type { Metadata } from "next";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Tegel, Tegels, Veld } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import { MAX_ASSISTENTNAAM, noem } from "@/lib/gezin/assistent";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { lijstInstellingen, lijstVerbruik } from "@/lib/gezin/ai/opslag";
import {
  DIENSTEN,
  INSPANNINGEN,
  INSPANNINGNAMEN,
  WERKNAMEN,
  WERKUITLEG,
  dollar,
  duurTekst,
  isWerk,
  keuzeVan,
  perDag,
  perModelEnWerk,
  totaal,
  zoekModel,
} from "@/lib/gezin/ai/soorten";
import { kluisstand } from "@/lib/gezin/kluis";
import { KLUIS_CLAUDE, MAX_SLEUTEL, bronVanSleutel } from "@/lib/gezin/kluisregels";
import { magAiDienstBeheren } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { bewaarAiInstellingenActie, bewaarAiSleutelActie, bewaarAssistentnaamActie, testAiActie, wisAiSleutelActie } from "./acties";

export const dynamic = "force-dynamic";
// Een test wacht op het antwoord van de dienst; dat mag even duren.
export const maxDuration = 60;
export const metadata: Metadata = { title: "AI-dienst" };

const DAGEN = 30;

function dagenTerug(dag: string, aantal: number): string {
  const datum = new Date(`${dag}T12:00:00Z`);
  datum.setUTCDate(datum.getUTCDate() - aantal);
  return datum.toISOString().slice(0, 10);
}

function getal(waarde: number): string {
  return waarde.toLocaleString("nl-BE");
}

export default async function AiDienstpagina({
  searchParams,
}: {
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const ik = await vereistGebruiker();
  if (!magAiDienstBeheren(ik)) return <GeenToegang wat="De AI-dienst" />;

  const { melding, soort } = await searchParams;
  const hub = await leesHub();
  const [instellingen, verbruik] = await Promise.all([lijstInstellingen(), lijstVerbruik(dagenTerug(vandaag(), DAGEN - 1))]);
  const som = totaal(verbruik);
  const regels = perModelEnWerk(verbruik);
  const dagen = perDag(verbruik);
  // Vandaag is er één dienst; haar sleutel zit in de kluis of in de omgeving.
  const kluis = await kluisstand(KLUIS_CLAUDE);
  const bron = bronVanSleutel(kluis.aanwezig, kluis.leesbaar, Boolean(process.env.ANTHROPIC_API_KEY?.trim()));
  const aanwezig = bron === "app" || bron === "omgeving";

  return (
    <Pagina breed>
      <Paginakop titel="AI-dienst" onder="Welk model het denkwerk van Gezin doet, of het werkt, en wat het kost." />

      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}

      <Tegels kolommen={3}>
        {DIENSTEN.map((dienst) => (
          <Tegel key={dienst.id} naam={`Sleutel ${dienst.naam}`} waarde={aanwezig ? "Ingesteld" : bron === "onleesbaar" ? "Onleesbaar" : "Ontbreekt"} klein>
            <span>{bron === "app" ? `in de app, eindigt op ${kluis.zichtbaar}` : bron === "omgeving" ? "een geheim bij Vercel" : "geef hem hieronder in"}</span>
          </Tegel>
        ))}
        <Tegel naam="Kost" waarde={dollar(som.kost)}>
          <span>laatste {DAGEN} dagen</span>
        </Tegel>
        <Tegel naam="Oproepen" waarde={getal(som.oproepen)}>
          <span>waarvan mislukt: {getal(som.mislukt)}</span>
        </Tegel>
      </Tegels>

      {!aanwezig ? (
        <Melding soort="fout">
          {bron === "onleesbaar"
            ? "De bewaarde sleutel is niet meer te lezen (AUTH_SECRET is gewijzigd). Geef hem hieronder opnieuw in."
            : "Zonder sleutel doet Gezin geen denkwerk. Maak een sleutel bij de AI-dienst en geef hem hieronder in."}
        </Melding>
      ) : null}

      <Paneel
        titel="De naam van de assistent"
        id="naam-titel"
        uitleg={
          <>
            Nu: <strong>{hub.naam ?? "de hub"}</strong>. Met een eigen naam heet hij overal zo, en spreek je hem in het gesprek zo aan: “{hub.naam ?? "Bert"}, wat eten we vanavond?”. Kies één woord dat jullie
            anders niet gebruiken, en niet de naam van iemand van het gezin. Leeg laten zet hem terug op “de hub”.
          </>
        }
      >
        <form action={bewaarAssistentnaamActie}>
          <Veld naam="Naam" voor="assistentnaam">
            <div className="flex flex-wrap gap-2">
              <Input id="assistentnaam" name="naam" defaultValue={hub.naam ?? ""} maxLength={MAX_ASSISTENTNAAM} autoComplete="off" placeholder="bijvoorbeeld Bert" className="min-w-40 flex-1" />
              <Button type="submit">Bewaren</Button>
            </div>
          </Veld>
        </form>
      </Paneel>

      <Paneel titel="De sleutel" id="sleutel-titel">
        <div className="flex flex-col gap-3">
          <form action={bewaarAiSleutelActie}>
            <Veld naam={bron === "app" ? `Een nieuwe sleutel (de huidige eindigt op ${kluis.zichtbaar})` : "De sleutel van Claude (Anthropic)"} voor="sleutel">
              <div className="flex flex-wrap gap-2">
                <Input id="sleutel" name="sleutel" type="password" autoComplete="off" spellCheck={false} maxLength={MAX_SLEUTEL} placeholder="sk-ant-…" required className="min-w-40 flex-1" />
                <Button type="submit">{bron === "app" ? "Vervangen" : "Bewaren"}</Button>
              </div>
            </Veld>
          </form>
          <Hulp>
            De sleutel gaat versleuteld de databank in; de sleutel om hem te lezen staat enkel bij Vercel. Na het bewaren zie je alleen nog de laatste vier tekens.
            {bron === "omgeving" ? " Nu geldt het geheim bij Vercel; wat je hier ingeeft, gaat voor." : ""}
            {bron === "app" && process.env.ANTHROPIC_API_KEY?.trim() ? " Er staat ook een geheim bij Vercel; dat geldt weer als je deze wist." : ""}
          </Hulp>
          {kluis.aanwezig ? (
            <form action={wisAiSleutelActie}>
              <Button type="submit" size="sm" variant="destructive">
                Sleutel uit de app wissen
              </Button>
            </form>
          ) : null}
        </div>
      </Paneel>

      <Paneel titel="Per soort werk" id="werk-titel">
        <form action={bewaarAiInstellingenActie} className="flex flex-col gap-3">
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Werk</Kopcel>
                <Kopcel>Model</Kopcel>
                <Kopcel>Inspanning</Kopcel>
                <Kopcel>Test</Kopcel>
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {instellingen.map((instelling) => (
                <Rij key={instelling.werk}>
                  <Cel loopt className="min-w-56">
                    <strong>{WERKNAMEN[instelling.werk]}</strong>
                    <div className="text-xs text-muted-foreground">{noem(WERKUITLEG[instelling.werk], hub)}</div>
                  </Cel>
                  <Cel>
                    <NativeSelect name={`model-${instelling.werk}`} defaultValue={keuzeVan(instelling)} aria-label={`Model voor ${WERKNAMEN[instelling.werk].toLowerCase()}`} className="min-w-60">
                      {DIENSTEN.map((dienst) => (
                        <NativeSelectOptGroup key={dienst.id} label={dienst.naam}>
                          {dienst.modellen.map((model) => (
                            <NativeSelectOption key={model.id} value={keuzeVan({ dienst: dienst.id, model: model.id })}>
                              {model.naam} · $ {getal(model.prijsIn)} / $ {getal(model.prijsUit)}
                            </NativeSelectOption>
                          ))}
                        </NativeSelectOptGroup>
                      ))}
                    </NativeSelect>
                  </Cel>
                  <Cel>
                    <NativeSelect
                      name={`inspanning-${instelling.werk}`}
                      defaultValue={instelling.inspanning}
                      aria-label={`Inspanning voor ${WERKNAMEN[instelling.werk].toLowerCase()}`}
                    >
                      {INSPANNINGEN.map((inspanning) => (
                        <NativeSelectOption key={inspanning} value={inspanning}>
                          {INSPANNINGNAMEN[inspanning]}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Cel>
                  <Cel>
                    <Button
                      type="submit"
                      variant="outline"
                      // De soort werk reist mee met de actie zelf: de naam van een knop met een eigen actie is van React.
                      formAction={testAiActie.bind(null, instelling.werk)}
                      disabled={!aanwezig}
                    >
                      Test
                    </Button>
                  </Cel>
                </Rij>
              ))}
            </Tabelromp>
          </Tabel>
          <Hulp>
            De prijs is in dollar per miljoen tokens: wat erin gaat / wat eruit komt. Een test stelt één korte vraag met de bewaarde keuze en telt mee in het
            verbruik. Voor Opus en Sonnet staat de uitwijk van Anthropic aan: weigert het model een vraag, dan antwoordt een ander model van Anthropic.
          </Hulp>
          <Knoppenrij>
            <Button type="submit">Bewaren</Button>
          </Knoppenrij>
        </form>
      </Paneel>

      <Paneel titel="Verbruik per model en werk" id="verbruik-titel">
        {regels.length === 0 ? (
          <Leeg>Nog geen oproepen in de laatste {DAGEN} dagen.</Leeg>
        ) : (
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Model</Kopcel>
                <Kopcel>Werk</Kopcel>
                <Kopcel getal>Oproepen</Kopcel>
                <Kopcel getal>Mislukt</Kopcel>
                <Kopcel getal>Tokens in / uit</Kopcel>
                <Kopcel getal>Gemiddelde duur</Kopcel>
                <Kopcel getal>Kost</Kopcel>
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {regels.map((regel) => (
                <Rij key={`${regel.dienst}|${regel.model}|${regel.werk}`}>
                  <Cel>{zoekModel(regel.dienst, regel.model)?.naam ?? regel.model}</Cel>
                  <Cel>{isWerk(regel.werk) ? WERKNAMEN[regel.werk] : regel.werk}</Cel>
                  <Cel getal>{getal(regel.oproepen)}</Cel>
                  <Cel getal>{getal(regel.mislukt)}</Cel>
                  <Cel getal>
                    {getal(regel.tokensIn)} / {getal(regel.tokensUit)}
                  </Cel>
                  <Cel getal>{duurTekst(regel.duur)}</Cel>
                  <Cel getal>{dollar(regel.kost)}</Cel>
                </Rij>
              ))}
            </Tabelromp>
          </Tabel>
        )}
      </Paneel>

      {dagen.length > 0 ? (
        <Paneel titel="Verbruik per dag" id="dagen-titel">
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Dag</Kopcel>
                <Kopcel getal>Oproepen</Kopcel>
                <Kopcel getal>Mislukt</Kopcel>
                <Kopcel getal>Kost</Kopcel>
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {dagen.map((dag) => (
                <Rij key={dag.dag}>
                  <Cel>{dagTekst(dag.dag)}</Cel>
                  <Cel getal>{getal(dag.oproepen)}</Cel>
                  <Cel getal>{getal(dag.mislukt)}</Cel>
                  <Cel getal>{dollar(dag.kost)}</Cel>
                </Rij>
              ))}
            </Tabelromp>
          </Tabel>
        </Paneel>
      ) : null}
    </Pagina>
  );
}
