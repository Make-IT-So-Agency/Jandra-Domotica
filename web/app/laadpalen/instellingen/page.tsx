import { Urlmelding } from "@/components/jandra/melding";
import { Hulp, Pagina, Paginakop, Paneel, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { datumTijd } from "@/lib/format";
import { leesInstellingen } from "@/lib/settings";
import { db } from "@/lib/supabase";

import { bewaarInstellingenActie } from "./acties";
import { GeenToegang } from "@/components/geen-toegang";
import { magInstellingenBeheren } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

export const dynamic = "force-dynamic";

const GOED = "border-primary/30 bg-secondary text-primary";
const LET_OP = "border-let-op/40 bg-let-op-zacht text-let-op";

export default async function Instellingenpagina({
  searchParams,
}: {
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const ik = await vereistGebruiker();
  if (!magInstellingenBeheren(ik)) return <GeenToegang wat="De instellingen" />;

  const { melding, soort } = await searchParams;
  const instellingen = await leesInstellingen();

  const { data: laatste } = await db()
    .from("ingest_log")
    .select("received_at, session_count, error")
    .order("received_at", { ascending: false })
    .limit(5);

  const sleutelIngesteld = Boolean(process.env.INGEST_API_KEY);

  return (
    <Pagina>
      <Paginakop
        titel="Instellingen"
        onder="Deze gegevens komen op elk rapport terecht als de partij aan wie terugbetaald wordt."
      />

      <Urlmelding soort={soort} melding={melding} />

      <Paneel titel="Terug te betalen aan" id="begunstigde">
        <form action={bewaarInstellingenActie} className="flex flex-col gap-3">
          <Veldenrij kolommen={3}>
            <Veld naam="Naam" voor="naam">
              <Input id="naam" name="naam" defaultValue={instellingen.begunstigde.naam} />
            </Veld>
            <Veld naam="E-mail" voor="email">
              <Input
                id="email"
                name="email"
                type="email"
                defaultValue={instellingen.begunstigde.email}
              />
            </Veld>
            <Veld naam="Btw-nummer (indien van toepassing)" voor="btw_nummer">
              <Input
                id="btw_nummer"
                name="btw_nummer"
                defaultValue={instellingen.begunstigde.btw_nummer}
              />
            </Veld>
          </Veldenrij>
          <Veldenrij>
            <Veld naam="Adres" voor="adres">
              <Input id="adres" name="adres" defaultValue={instellingen.begunstigde.adres} />
            </Veld>
            <Veld naam="Rekeningnummer" voor="rekeningnummer">
              <Input
                id="rekeningnummer"
                name="rekeningnummer"
                placeholder="BE00 0000 0000 0000"
                defaultValue={instellingen.begunstigde.rekeningnummer}
              />
            </Veld>
          </Veldenrij>

          <h3 className="mt-2 font-heading text-base font-semibold">Tarieven</h3>
          <Veldenrij kolommen={3}>
            <Veld naam="Gewest" voor="regio" uitleg="Bepaalt welk maximumtarief van toepassing is.">
              <NativeSelect id="regio" name="regio" defaultValue={instellingen.regio}>
                <NativeSelectOption value="vlaanderen">Vlaanderen</NativeSelectOption>
                <NativeSelectOption value="brussel">Brussel</NativeSelectOption>
                <NativeSelectOption value="wallonie">Wallonië</NativeSelectOption>
              </NativeSelect>
            </Veld>
            <div className="breed:col-span-2">
              <Veld
                naam="Bron voor het automatische tarief"
                voor="tarief_bron_url"
                uitleg="Standaard het CSV-bestand van CREG: daarin staan jaar, maand en gewest met naam, dus daar valt niets te raden. Verhuist het bestand, dan pas je hier het adres aan. Zet je hier een gewone webpagina, dan zoekt de app het bedrag in de tekst — dat lukt minder vaak."
              >
                <Input
                  id="tarief_bron_url"
                  name="tarief_bron_url"
                  defaultValue={instellingen.tarief_bron_url}
                />
              </Veld>
            </div>
          </Veldenrij>

          <Button type="submit" className="self-start">
            Bewaren
          </Button>
        </form>
      </Paneel>

      <Paneel titel="Koppeling met Home Assistant" id="koppeling">
        <div className="flex flex-col gap-3 text-sm">
          <p>
            In Home Assistant vul je bij de integratie <strong>Laadkosten rapportage</strong>{" "}
            het adres van deze app in, samen met de API-sleutel.
          </p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            API-sleutel op de server:{" "}
            {sleutelIngesteld ? (
              <Badge variant="outline" className={GOED}>
                ingesteld
              </Badge>
            ) : (
              <Badge variant="outline" className={LET_OP}>
                ontbreekt
              </Badge>
            )}
          </p>
          {!sleutelIngesteld ? (
            <Hulp className="[&_code]:rounded [&_code]:bg-muted [&_code]:px-1">
              Zet <code>INGEST_API_KEY</code> bij de omgevingsvariabelen van je Vercel-project
              en start een nieuwe implementatie.
            </Hulp>
          ) : null}

          <h3 className="mt-2 font-heading text-base font-semibold">Laatste synchronisaties</h3>
          {(laatste ?? []).length === 0 ? (
            <Hulp>Er is nog niets binnengekomen.</Hulp>
          ) : (
            <Tabel>
              <Tabelkop>
                <Rij>
                  <Kopcel>Wanneer</Kopcel>
                  <Kopcel getal>Sessies</Kopcel>
                  <Kopcel>Resultaat</Kopcel>
                </Rij>
              </Tabelkop>
              <Tabelromp>
                {(laatste ?? []).map((rij) => (
                  <Rij key={String(rij.received_at)}>
                    <Cel>{datumTijd(String(rij.received_at))}</Cel>
                    <Cel getal>{rij.session_count}</Cel>
                    <Cel loopt>
                      {rij.error ? (
                        // Een foutmelding kan lang zijn: het label mag over meer regels lopen.
                        <Badge variant="outline" className={`h-auto rounded-lg text-left whitespace-normal ${LET_OP}`}>
                          {rij.error}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className={GOED}>
                          gelukt
                        </Badge>
                      )}
                    </Cel>
                  </Rij>
                ))}
              </Tabelromp>
            </Tabel>
          )}
        </div>
      </Paneel>
    </Pagina>
  );
}
