import { Melding } from "@/components/jandra/melding";
import { Hulp, Pagina, Paginakop, Paneel, Veld, Veldenrij, Vinkveld } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { datum, procent, tariefPerKwh } from "@/lib/format";
import { kwartaalPeriode, kwartaalVan } from "@/lib/periods";
import { leesInstellingen } from "@/lib/settings";
import { leesTarieven } from "@/lib/tariffs";
import type { Tarief } from "@/lib/types";

import { bevestigTariefActie, bewaarHandmatigTarief, haalTariefAutomatischOp } from "./acties";
import { GeenToegang } from "@/components/geen-toegang";
import { magInstellingenBeheren } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

export const dynamic = "force-dynamic";

const GOED = "border-primary/30 bg-secondary text-primary";
const LET_OP = "border-let-op/40 bg-let-op-zacht text-let-op";

/** De laatste acht kwartalen, nieuwste eerst. */
function recenteKwartalen(nu: Date): Array<{ jaar: number; kwartaal: number }> {
  const { jaar, kwartaal } = kwartaalVan(nu);
  const reeks: Array<{ jaar: number; kwartaal: number }> = [];

  let lopendJaar = jaar;
  let lopendKwartaal = kwartaal;
  for (let index = 0; index < 8; index += 1) {
    reeks.push({ jaar: lopendJaar, kwartaal: lopendKwartaal });
    lopendKwartaal -= 1;
    if (lopendKwartaal === 0) {
      lopendKwartaal = 4;
      lopendJaar -= 1;
    }
  }
  return reeks;
}

export default async function Tarievenpagina({
  searchParams,
}: {
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const ik = await vereistGebruiker();
  if (!magInstellingenBeheren(ik)) return <GeenToegang wat="Tarieven beheren" />;

  const { melding, soort } = await searchParams;
  const instellingen = await leesInstellingen();
  const tarieven = await leesTarieven(instellingen.regio);

  const nu = new Date();
  const kwartalen = recenteKwartalen(nu);
  const huidig = kwartaalVan(nu);

  const perStart = new Map<string, Tarief>();
  for (const tarief of tarieven) perStart.set(tarief.period_start, tarief);

  return (
    <Pagina breed>
      <Paginakop
        titel="Tarieven"
        onder="Het maximumbedrag per kWh waaraan thuisladen terugbetaald mag worden. Dat bedrag wijzigt elk kwartaal. De app probeert het zelf op te halen, maar rekent er pas mee nadat jij het bevestigd hebt — zo factureer je nooit met een verkeerd cijfer."
      />

      {melding ? (
        <Melding soort={soort === "fout" ? "fout" : soort === "goed" ? "goed" : "info"}>
          {melding}
        </Melding>
      ) : null}

      <Paneel>
        <Tabel>
          <Tabelkop>
            <Rij>
              <Kopcel>Kwartaal</Kopcel>
              <Kopcel>Periode</Kopcel>
              <Kopcel getal>Tarief</Kopcel>
              <Kopcel>Btw</Kopcel>
              <Kopcel>Herkomst</Kopcel>
              <Kopcel>Status</Kopcel>
              <Kopcel>Actie</Kopcel>
            </Rij>
          </Tabelkop>
          <Tabelromp>
            {kwartalen.map(({ jaar, kwartaal }) => {
              const periode = kwartaalPeriode(jaar, kwartaal);
              const tarief = perStart.get(periode.start);
              const isHuidig = jaar === huidig.jaar && kwartaal === huidig.kwartaal;

              return (
                <Rij key={periode.start}>
                  <Cel className="align-middle">
                    <strong>
                      Q{kwartaal} {jaar}
                    </strong>
                    {isHuidig ? (
                      <Badge variant="outline" className={`ml-2 ${GOED}`}>
                        nu
                      </Badge>
                    ) : null}
                  </Cel>
                  <Cel className="align-middle">
                    {datum(periode.start)} – {datum(periode.eind)}
                  </Cel>
                  <Cel getal className="align-middle">
                    {tarief ? tariefPerKwh(Number(tarief.eur_per_kwh)) : "—"}
                  </Cel>
                  <Cel className="align-middle">
                    {tarief
                      ? `${procent(Number(tarief.vat_rate))} ${
                          tarief.includes_vat ? "inbegrepen" : "erbij"
                        }`
                      : "—"}
                  </Cel>
                  <Cel className="align-middle">
                    {tarief
                      ? tarief.source === "auto"
                        ? "automatisch"
                        : "handmatig"
                      : "—"}
                  </Cel>
                  <Cel className="align-middle">
                    {!tarief ? (
                      <Badge variant="outline" className={LET_OP}>
                        ontbreekt
                      </Badge>
                    ) : tarief.confirmed_at ? (
                      <Badge variant="outline" className={GOED}>
                        bevestigd
                      </Badge>
                    ) : (
                      <Badge variant="outline" className={LET_OP}>
                        nakijken
                      </Badge>
                    )}
                  </Cel>
                  <Cel className="align-middle">
                    {!tarief ? (
                      <form action={haalTariefAutomatischOp}>
                        <input type="hidden" name="jaar" value={jaar} />
                        <input type="hidden" name="kwartaal" value={kwartaal} />
                        <Button variant="outline" size="sm" type="submit">
                          Automatisch zoeken
                        </Button>
                      </form>
                    ) : tarief.confirmed_at ? (
                      <span className="text-xs text-muted-foreground">{datum(tarief.confirmed_at)}</span>
                    ) : (
                      <form action={bevestigTariefActie}>
                        <input type="hidden" name="id" value={tarief.id} />
                        <Button size="sm" type="submit">
                          Bevestigen
                        </Button>
                      </form>
                    )}
                  </Cel>
                </Rij>
              );
            })}
          </Tabelromp>
        </Tabel>
      </Paneel>

      {tarieven.some((tarief) => !tarief.confirmed_at && tarief.note) ? (
        <Paneel
          titel="Wat de app gevonden heeft"
          id="gevonden"
          uitleg="Lees de zin na waaruit het bedrag gehaald is. Klopt het niet? Vul het dan hieronder handmatig in; dat overschrijft de automatische vondst."
        >
          <div className="flex flex-col gap-3">
            {tarieven
              .filter((tarief) => !tarief.confirmed_at && tarief.note)
              .map((tarief) => (
                <blockquote key={tarief.id} className="border-l-[3px] pl-3 text-sm">
                  <strong>{tarief.period_start.slice(0, 7)}</strong> — {tarief.note}
                  {tarief.source_url ? (
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      <a href={tarief.source_url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                        Bron openen
                      </a>
                    </div>
                  ) : null}
                </blockquote>
              ))}
          </div>
        </Paneel>
      ) : null}

      <Paneel titel="Tarief zelf invullen" id="zelf-invullen">
        <form action={bewaarHandmatigTarief} className="flex flex-col gap-3">
          <Veldenrij kolommen={4}>
            <Veld naam="Jaar" voor="jaar">
              <Input
                id="jaar"
                name="jaar"
                type="number"
                min={2020}
                max={2100}
                defaultValue={huidig.jaar}
                required
              />
            </Veld>
            <Veld naam="Kwartaal" voor="kwartaal">
              <NativeSelect id="kwartaal" name="kwartaal" defaultValue={huidig.kwartaal}>
                {[1, 2, 3, 4].map((nummer) => (
                  <NativeSelectOption key={nummer} value={nummer}>
                    Q{nummer}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Veld>
            <Veld naam="Bedrag per kWh" voor="eur_per_kwh">
              <Input id="eur_per_kwh" name="eur_per_kwh" placeholder="0,2809" required />
            </Veld>
            <Veld naam="Btw-percentage" voor="btw_voet">
              <Input id="btw_voet" name="btw_voet" defaultValue="6" />
            </Veld>
          </Veldenrij>
          <Vinkveld id="inclusief_btw" name="inclusief_btw" value="ja" defaultChecked>
            Het bedrag hierboven is inclusief btw
          </Vinkveld>
          <Veld naam="Notitie (optioneel)" voor="notitie">
            <Input
              id="notitie"
              name="notitie"
              placeholder="Bijvoorbeeld: overgenomen uit de circulaire van 12 juni"
            />
          </Veld>
          <Hulp>
            Het gepubliceerde maximumtarief is een consumentenprijs en dus doorgaans inclusief
            btw. Vink het vakje uit als jouw bedrag exclusief btw is.
          </Hulp>
          <Button type="submit" className="self-start">
            Bewaren en bevestigen
          </Button>
        </form>
      </Paneel>
    </Pagina>
  );
}
