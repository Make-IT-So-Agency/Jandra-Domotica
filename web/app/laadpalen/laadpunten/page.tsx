import Link from "next/link";

import { Melding } from "@/components/jandra/melding";
import { Knoppenrij, Leeg, Pagina, Paginakop, Paneel } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { db } from "@/lib/supabase";
import type { Laadpaal, Vennootschap } from "@/lib/types";

import { bewaarKoppelingen } from "./acties";
import { GeenToegang } from "@/components/geen-toegang";
import { magInstellingenBeheren } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

export const dynamic = "force-dynamic";

const REGIOS = [
  { waarde: "vlaanderen", naam: "Vlaanderen" },
  { waarde: "brussel", naam: "Brussel" },
  { waarde: "wallonie", naam: "Wallonië" },
];

export default async function Laadpalenpagina() {
  const ik = await vereistGebruiker();
  if (!magInstellingenBeheren(ik)) return <GeenToegang wat="Laadpalen koppelen" />;

  const [palenResultaat, vennResultaat] = await Promise.all([
    db().from("loadpoints").select("*").order("name"),
    db().from("companies").select("*").order("name"),
  ]);

  if (palenResultaat.error || vennResultaat.error) {
    return (
      <Pagina>
        <Paginakop titel="Laadpunten" />
        <Melding soort="fout">
          {palenResultaat.error?.message ?? vennResultaat.error?.message}
        </Melding>
      </Pagina>
    );
  }

  const laadpalen = (palenResultaat.data ?? []) as Laadpaal[];
  const vennootschappen = (vennResultaat.data ?? []) as Vennootschap[];

  return (
    <Pagina>
      <Paginakop
        titel="Laadpunten"
        onder="Elke laadpaal hoort bij één vennootschap. Alles wat op die paal geladen wordt, komt op het rapport van die vennootschap. Nieuwe palen verschijnen hier vanzelf zodra Home Assistant er een sessie van doorstuurt."
      />

      {vennootschappen.length === 0 ? (
        <Melding soort="let-op">
          Voeg eerst je vennootschappen toe bij{" "}
          <Link href="/laadpalen/vennootschappen" className="font-medium underline underline-offset-2">
            Vennootschappen
          </Link>
          ; daarna kan je hier koppelen.
        </Melding>
      ) : null}

      <Paneel>
        {laadpalen.length === 0 ? (
          <Leeg>
            Nog geen laadpalen bekend. Die verschijnen automatisch na de eerste
            synchronisatie vanuit Home Assistant.
          </Leeg>
        ) : (
          <form action={bewaarKoppelingen} className="flex flex-col gap-4">
            <Tabel>
              <Tabelkop>
                <Rij>
                  <Kopcel>Naam in evcc</Kopcel>
                  <Kopcel>Naam op het rapport</Kopcel>
                  <Kopcel>Vennootschap</Kopcel>
                  <Kopcel>Gewest</Kopcel>
                </Rij>
              </Tabelkop>
              <Tabelromp>
                {laadpalen.map((laadpaal) => (
                  <Rij key={laadpaal.id}>
                    <Cel className="align-middle">
                      <input type="hidden" name="laadpaal_id" value={laadpaal.id} />
                      <strong>{laadpaal.name}</strong>
                    </Cel>
                    <Cel>
                      <Input
                        className="min-w-40"
                        name={`naam-${laadpaal.id}`}
                        defaultValue={laadpaal.display_name ?? ""}
                        placeholder={laadpaal.name}
                        aria-label={`Weergavenaam voor ${laadpaal.name}`}
                      />
                    </Cel>
                    <Cel>
                      <NativeSelect
                        name={`vennootschap-${laadpaal.id}`}
                        defaultValue={laadpaal.company_id ?? ""}
                        aria-label={`Vennootschap voor ${laadpaal.name}`}
                      >
                        <NativeSelectOption value="">— nog niet gekoppeld —</NativeSelectOption>
                        {vennootschappen.map((vennootschap) => (
                          <NativeSelectOption key={vennootschap.id} value={vennootschap.id}>
                            {vennootschap.name}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </Cel>
                    <Cel>
                      <NativeSelect
                        name={`regio-${laadpaal.id}`}
                        defaultValue={laadpaal.region}
                        aria-label={`Gewest voor ${laadpaal.name}`}
                      >
                        {REGIOS.map((regio) => (
                          <NativeSelectOption key={regio.waarde} value={regio.waarde}>
                            {regio.naam}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </Cel>
                  </Rij>
                ))}
              </Tabelromp>
            </Tabel>
            <Knoppenrij>
              <Button type="submit">Koppelingen bewaren</Button>
            </Knoppenrij>
          </form>
        )}
      </Paneel>
    </Pagina>
  );
}
