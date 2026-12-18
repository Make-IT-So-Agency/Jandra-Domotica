import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Feiten, Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Tegel, Tegels, Tussenkop, Veld } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp, Tabelvoet } from "@/components/jandra/tabel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Tekeningsvg } from "@/components/bouw/tekening";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { huispad } from "@/lib/bouw/paden";
import { laadTechnieken } from "@/lib/bouw/technieken/laden";
import { eendraadschema, situatieschema } from "@/lib/bouw/technieken/schema";
import { BATTERIJEN, DOMOTICASYSTEMEN, kwpIn3d } from "@/lib/bouw/technieken/voorstel";
import {
  BATTERIJNAMEN,
  DOMOTICANAMEN,
  aansluitingTekst,
  aansluitingen,
  beveiligingTekst,
  differentieelTekst,
  domoticaTekst,
  domoticakabelTekst,
  knxTekst,
  komma,
  laadpalen,
  meters,
  netwerkTekst,
  plaatsTekst,
  ruimtesTekst,
  tellingTekst,
} from "@/lib/bouw/technieken/weergave";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { bewaarTechniekenActie } from "./acties";
import { tekstlink } from "../../klapkaart";

export const dynamic = "force-dynamic";

export default async function Techniekenpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;
  const huis = await vereistHuis(params);
  const { melding, soort } = await searchParams;
  const { invoer, instellingen, bewaard, voorstel } = await laadTechnieken(huis);
  const { kringen, differentielen, verdeelkast, domotica, netwerk } = voorstel;
  const verdiepingen = invoer.verdiepingen;
  const kabel = voorstel.kabels.reduce((som, k) => som + k.lengte, 0);
  const zon3d = kwpIn3d(invoer.stukken);

  const klein = "text-xs text-muted-foreground";

  return (
    <Pagina breed>
      <Paginakop
        titel="Technieken"
        onder={
          <span>
            Een voorstel voor de elektriciteit, uit de punten op het plan en de toestellen in 3D: de kringen, de verdeelkast, de domoticakast,
            de netwerkkast en het eendraadschema. Om met de elektricien te bespreken: hij tekent het definitieve schema, en een erkend organisme
            keurt de installatie. Wat je bij{" "}
            <Link href={huispad(huis.id, "/punten")} className={tekstlink}>
              Punten
            </Link>{" "}
            verandert, staat hier meteen.
          </span>
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      {invoer.punten.length === 0 ? (
        <Paneel>
          <Leeg>
            Nog geen punten. Zet ze op het plan bij{" "}
            <Link href={huispad(huis.id, "/punten")} className={tekstlink}>
              Punten
            </Link>
            : daaruit volgt het voorstel.
          </Leeg>
        </Paneel>
      ) : (
        <>
          <Knoppenrij>
            <a className={buttonVariants()} href={`/api/bouw/technieken/pdf?huis=${huis.id}`}>
              PDF downloaden
            </a>
            <Link className={buttonVariants({ variant: "outline" })} href={huispad(huis.id, "/punten/wensenlijst")}>
              Wensenlijst
            </Link>
          </Knoppenrij>

          <Paneel titel="Uitgangspunten">
            <form action={bewaarTechniekenActie.bind(null, huis.id)} className="grid items-start gap-3 sm:grid-cols-2 breed:grid-cols-3">
              <Veld naam="Aansluiting" voor="aansluiting">
                <NativeSelect id="aansluiting" name="aansluiting" defaultValue={`${instellingen.fasen}x${instellingen.stroom}`}>
                  {aansluitingen().map((a) => (
                    <NativeSelectOption key={a.waarde} value={a.waarde}>
                      {a.naam}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Veld>
              <Veld naam="Domotica" voor="domotica">
                <NativeSelect id="domotica" name="domotica" defaultValue={instellingen.domotica}>
                  {DOMOTICASYSTEMEN.map((d) => (
                    <NativeSelectOption key={d} value={d}>
                      {DOMOTICANAMEN[d]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Veld>
              <Veld naam="Laadpaal" voor="laadpaal">
                <NativeSelect id="laadpaal" name="laadpaal" defaultValue={instellingen.laadpaal === null ? "" : String(instellingen.laadpaal)}>
                  {laadpalen().map((l) => (
                    <NativeSelectOption key={l.waarde} value={l.waarde}>
                      {l.naam}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Veld>
              <Veld
                naam="Zonnepanelen (kWp)"
                voor="zonnepanelen"
                uitleg={
                  zon3d.kwp > 0 ? (
                    <>
                      Op het dak in 3D: {zon3d.panelen} panelen, {komma(zon3d.kwp)} kWp.
                    </>
                  ) : undefined
                }
              >
                <Input
                  id="zonnepanelen"
                  name="zonnepanelen"
                  inputMode="decimal"
                  placeholder="Geen"
                  defaultValue={instellingen.zonnepanelen === null ? "" : komma(instellingen.zonnepanelen)}
                />
              </Veld>
              <Veld naam="Thuisbatterij" voor="batterij">
                <NativeSelect id="batterij" name="batterij" defaultValue={instellingen.batterij ?? ""}>
                  <NativeSelectOption value="">Geen thuisbatterij</NativeSelectOption>
                  {BATTERIJEN.map((b) => (
                    <NativeSelectOption key={b} value={b}>
                      {BATTERIJNAMEN[b]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Veld>
              <Knoppenrij className="col-span-full">
                <Button type="submit">Bewaren</Button>
              </Knoppenrij>
            </form>
            <Hulp className="mt-3">
              {bewaard
                ? "Zoals bewaard."
                : "De app koos dit zelf: drie fasen met een laadpaal of een warmtepomp, KNX als er drukknoppen op het plan staan, en de toestellen zoals in 3D. Bewaar om het vast te leggen."}{" "}
              Wat op het plan of in 3D staat, telt altijd mee. Hier zet je erbij wat er nog niet op staat, en het vermogen.
            </Hulp>
          </Paneel>

          <Tegels kolommen={3}>
            <Tegel naam="Kringen" waarde={kringen.length}>
              <span>
                {differentielen.length} differentiëlen · {aansluitingTekst(instellingen)}
              </span>
            </Tegel>
            <Tegel naam="Verdeelkast" waarde={<>{verdeelkast.rijen} rijen</>} klein>
              <span>
                {verdeelkast.modules} modules en {verdeelkast.reserve} vrij
              </span>
            </Tegel>
            {domotica ? (
              <Tegel naam={domotica.knx ? "KNX" : "Domotica"} waarde={<>{domotica.relais + domotica.dimmers + domotica.led + domotica.motoren} uitgangen</>} klein>
                <span>
                  {domotica.knx
                    ? `${domotica.knx.toestellen} toestellen op ${domotica.knx.lijnen === 1 ? "1 lijn" : `${domotica.knx.lijnen} lijnen`}`
                    : `${domotica.drukknoppen + domotica.melders} ingangen`}{" "}
                  · {domotica.kast.rijen} rijen
                </span>
              </Tegel>
            ) : null}
            <Tegel naam="Netwerk" waarde={<>{netwerk.totaal} poorten</>} klein>
              <span>
                {netwerk.poe} met PoE · rack van {netwerk.hoogte} U
              </span>
            </Tegel>
            <Tegel naam="Kabel" waarde={<>± {kabel} m</>} klein>
              <span>geschat, met 10% speling</span>
            </Tegel>
          </Tegels>

          {voorstel.opmerkingen.length > 0 ? (
            <Melding soort="let-op">
              <ul className="flex list-disc flex-col gap-1 pl-4.5">
                {voorstel.opmerkingen.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            </Melding>
          ) : null}

          <Paneel titel="Waar de kasten komen">
            <Feiten
              rijen={[
                ["Verdeelkast", plaatsTekst(voorstel.kast, verdiepingen)],
                ...(domotica
                  ? ([["Domoticakast", domotica.plaats?.bron === "domoticakast" ? plaatsTekst(domotica.plaats, verdiepingen) : "Naast de verdeelkast."]] as [string, string][])
                  : []),
                ["Netwerkkast", netwerk.plaats?.bron === "netwerkkast" ? plaatsTekst(netwerk.plaats, verdiepingen) : "Naast de verdeelkast."],
              ]}
            />
            <Hulp className="mt-3">
              Zet de verdeelkast, de domoticakast of de netwerkkast bij Inrichten in{" "}
              <Link href={huispad(huis.id, "/3d")} className={tekstlink}>
                3D
              </Link>{" "}
              (bij Elektriciteit en energie): dan rekent het voorstel de kabels vanaf daar.
            </Hulp>
          </Paneel>

          <Paneel titel="Kringen">
            <Tabel>
              <Tabelkop>
                <Rij>
                  <Kopcel>Kring</Kopcel>
                  <Kopcel>Wat</Kopcel>
                  <Kopcel>Automaat</Kopcel>
                  <Kopcel>Kabel</Kopcel>
                  <Kopcel>Differentieel</Kopcel>
                  <Kopcel>Punten</Kopcel>
                  <Kopcel getal>Lengte</Kopcel>
                </Rij>
              </Tabelkop>
              <Tabelromp>
                {kringen.map((k) => (
                  <Rij key={k.letter}>
                    <Cel>
                      <strong>{k.letter}</strong>
                    </Cel>
                    <Cel loopt className="min-w-48">
                      {k.naam}
                      {ruimtesTekst(k) ? <div className={klein}>{ruimtesTekst(k)}</div> : null}
                      {k.opmerking ? <div className={klein}>{k.opmerking}</div> : null}
                    </Cel>
                    <Cel>{beveiligingTekst(k.beveiliging)}</Cel>
                    <Cel>{k.kabel}</Cel>
                    <Cel loopt className="min-w-32">
                      {differentieelTekst(differentielen[k.differentieel], differentielen)}
                    </Cel>
                    <Cel loopt className="min-w-36">
                      {tellingTekst(k)}
                    </Cel>
                    <Cel getal>{meters(k.kabellengte)}</Cel>
                  </Rij>
                ))}
              </Tabelromp>
            </Tabel>
            <Hulp className="mt-3">
              Vuistregels uit het AREI: hoogstens 8 contactdozen per kring (een dubbele in één doos telt als één), 2,5 mm² op 20 A voor
              stopcontacten, 1,5 mm² op 16 A voor verlichting, een eigen kring voor elk groot toestel. Een badkamer met licht en stopcontacten
              samen: elk lichtpunt telt als een contactdoos, op 16 A. Spots in één ruimte gaan samen aan: ze tellen als één lichtpunt.
            </Hulp>
          </Paneel>

          <Paneel titel="Verdeelkast">
            <Tabel>
              <Tabelkop>
                <Rij>
                  <Kopcel>Wat</Kopcel>
                  <Kopcel getal>Aantal</Kopcel>
                  <Kopcel getal>Modules</Kopcel>
                </Rij>
              </Tabelkop>
              <Tabelromp>
                {verdeelkast.regels.map((r) => (
                  <Rij key={r.wat}>
                    <Cel loopt>{r.wat}</Cel>
                    <Cel getal>{r.aantal}</Cel>
                    <Cel getal>{r.aantal * r.breedte}</Cel>
                  </Rij>
                ))}
              </Tabelromp>
              <Tabelvoet>
                <Rij>
                  <Cel loopt>
                    Samen, met {verdeelkast.reserve} modules vrij voor later: een kast van {verdeelkast.rijen} rijen van 13 modules
                  </Cel>
                  <Cel />
                  <Cel getal>{verdeelkast.modules + verdeelkast.reserve}</Cel>
                </Rij>
              </Tabelvoet>
            </Tabel>
          </Paneel>

          <Paneel titel="Eendraadschema">
            {/* Een schema zoals op papier: wit, en schuiven als het breder is dan het scherm. */}
            <div className="mb-2 overflow-x-auto overscroll-x-contain rounded-md border border-border bg-[#ffffff]">
              <Tekeningsvg tekening={eendraadschema(voorstel)} titel="Eendraadschema" />
            </div>
            <Hulp className="mt-3">
              Elke kring hangt aan haar automaat, en de kringen achter een differentieel van 30 mA aan hun eigen bus. De punten staan langs de
              kabel, in de volgorde waarin ze doorgelust worden; hun nummer staat ook op het situatieschema.
            </Hulp>
          </Paneel>

          <Tussenkop>Situatieschema</Tussenkop>
          {verdiepingen.map((v) => {
            const tekening = situatieschema(voorstel, v);
            return tekening ? (
              <section key={v.id} className="rounded-xl border bg-card p-4 shadow-xs breed:p-5">
                <h3 className="mb-3 font-heading text-base font-semibold">{v.naam}</h3>
                <div className="mb-2 overflow-x-auto overscroll-x-contain rounded-md border border-border bg-[#ffffff]">
                  <Tekeningsvg tekening={tekening} titel={`Situatieschema ${v.naam}`} />
                </div>
              </section>
            ) : null;
          })}

          {domotica ? (
            <Paneel titel={`Domoticakast${domotica.knx ? ": KNX met Home Assistant" : ""}`}>
              <div className="flex flex-col gap-3">
                <p className="text-sm">
                  {domoticaTekst(domotica)}.{domotica.knx ? ` ${knxTekst(domotica.knx)}` : ""}
                </p>
                <Hulp>
                  {domotica.knx
                    ? "Elke lichtgroep heeft een eigen kabel naar een schakel- of dimactor (met een dimmer in de ruimte), spots samen één, en elk rolluik naar een jaloezieactor. Een waterlekmelder en de deurbel komen op een binaire ingang. De modules zijn die van gewone KNX-actoren: ze verschillen wat per merk."
                    : "Uitgangen en ingangen, los van het merk: elke lichtgroep een relais of een dimmer (met een dimmer in de ruimte), spots samen één, elk rolluik een motoruitgang, elke drukknop en melder een ingang. De modules zijn een ruwe schatting; elk systeem heeft zijn eigen."}
                </Hulp>
                <Tabel>
                  <Tabelkop>
                    <Rij>
                      <Kopcel>Ruimte</Kopcel>
                      <Kopcel getal>Relais</Kopcel>
                      <Kopcel getal>Dimmers</Kopcel>
                      <Kopcel getal>Led</Kopcel>
                      <Kopcel getal>Motoren</Kopcel>
                      <Kopcel getal>Drukknoppen</Kopcel>
                      <Kopcel getal>Melders</Kopcel>
                    </Rij>
                  </Tabelkop>
                  <Tabelromp>
                    {domotica.perRuimte.map((r) => (
                      <Rij key={`${r.verdieping}:${r.ruimte}`}>
                        <Cel>
                          {r.ruimte}
                          <div className={klein}>{r.verdieping}</div>
                        </Cel>
                        <Cel getal>{r.relais || ""}</Cel>
                        <Cel getal>{r.dimmers || ""}</Cel>
                        <Cel getal>{r.led || ""}</Cel>
                        <Cel getal>{r.motoren || ""}</Cel>
                        <Cel getal>{r.drukknoppen || ""}</Cel>
                        <Cel getal>{r.melders || ""}</Cel>
                      </Rij>
                    ))}
                  </Tabelromp>
                  <Tabelvoet>
                    <Rij>
                      <Cel>Totaal</Cel>
                      <Cel getal>{domotica.relais}</Cel>
                      <Cel getal>{domotica.dimmers}</Cel>
                      <Cel getal>{domotica.led}</Cel>
                      <Cel getal>{domotica.motoren}</Cel>
                      <Cel getal>{domotica.drukknoppen}</Cel>
                      <Cel getal>{domotica.melders}</Cel>
                    </Rij>
                  </Tabelvoet>
                </Tabel>
                <Tabel>
                  <Tabelkop>
                    <Rij>
                      <Kopcel>Module</Kopcel>
                      <Kopcel getal>Aantal</Kopcel>
                      <Kopcel getal>Modules</Kopcel>
                    </Rij>
                  </Tabelkop>
                  <Tabelromp>
                    {domotica.kast.regels.map((r) => (
                      <Rij key={r.wat}>
                        <Cel loopt>{r.wat}</Cel>
                        <Cel getal>{r.aantal}</Cel>
                        <Cel getal>{r.aantal * r.breedte}</Cel>
                      </Rij>
                    ))}
                  </Tabelromp>
                  <Tabelvoet>
                    <Rij>
                      <Cel loopt>
                        Samen, met {domotica.kast.reserve} vrij: {domotica.kast.rijen} rijen van 13 modules
                      </Cel>
                      <Cel />
                      <Cel getal>{domotica.kast.modules + domotica.kast.reserve}</Cel>
                    </Rij>
                  </Tabelvoet>
                </Tabel>
                <Hulp>
                  Kabels naar de kast: {domotica.kabels.map(domoticakabelTekst).join(", ")}.
                  {domotica.knx ? "" : " Bij een bus (KNX, Loxone Tree) lussen de drukknoppen en melders door op één buskabel."}
                </Hulp>
              </div>
            </Paneel>
          ) : null}

          <Paneel titel="Netwerkkast">
            {netwerk.totaal === 0 ? (
              <Leeg>Nog geen netwerkpunten, wifi of camera&apos;s op het plan.</Leeg>
            ) : (
              <>
                <Tabel>
                  <Tabelkop>
                    <Rij>
                      <Kopcel>Wat</Kopcel>
                      <Kopcel getal>Poorten</Kopcel>
                      <Kopcel>PoE</Kopcel>
                    </Rij>
                  </Tabelkop>
                  <Tabelromp>
                    {netwerk.poorten.map((p) => (
                      <Rij key={p.wat}>
                        <Cel loopt>{p.wat}</Cel>
                        <Cel getal>{p.aantal}</Cel>
                        <Cel>{p.poe ? "ja" : ""}</Cel>
                      </Rij>
                    ))}
                  </Tabelromp>
                  <Tabelvoet>
                    <Rij>
                      <Cel>Totaal</Cel>
                      <Cel getal>{netwerk.totaal}</Cel>
                      <Cel>{netwerk.poe} met PoE</Cel>
                    </Rij>
                  </Tabelvoet>
                </Tabel>
                <Hulp className="mt-3">{netwerkTekst(netwerk)}</Hulp>
              </>
            )}
          </Paneel>

          <Paneel titel="Kabels">
            <Tabel>
              <Tabelkop>
                <Rij>
                  <Kopcel>Kabel</Kopcel>
                  <Kopcel getal>Lengte</Kopcel>
                </Rij>
              </Tabelkop>
              <Tabelromp>
                {voorstel.kabels.map((k) => (
                  <Rij key={k.soort}>
                    <Cel loopt>{k.soort}</Cel>
                    <Cel getal>± {k.lengte} m</Cel>
                  </Rij>
                ))}
              </Tabelromp>
            </Tabel>
            <Hulp className="mt-3">
              Geschat: van de kast langs de muren naar elk punt (waterpas en haaks), de hoogte tussen de verdiepingen, telkens 1,5 m in de muur
              omhoog of omlaag, en 10% speling. Een kabel naar een ander gebouw telt niet mee.
            </Hulp>
          </Paneel>
        </>
      )}
    </Pagina>
  );
}
