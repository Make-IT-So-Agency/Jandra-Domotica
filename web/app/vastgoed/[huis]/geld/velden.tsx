import { Veld, Veldenrij, Vinkveld } from "@/components/jandra/paneel";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { vandaag } from "@/lib/bouw/kalender";
import { CATEGORIEEN_POST, CATEGORIENAMEN_POST, type Factuur, type Offerte, type Post } from "@/lib/bouw/geld";
import type { Planningsitem } from "@/lib/bouw/planning";
import type { Partij } from "@/lib/bouw/types";

import { Partijkeuze, Planningskeuze } from "../keuzes/velden";
import { Documentveld } from "./documentveld";

/** Een bedrag zoals het in een invoerveld hoort: "1.250,50". */
export function bedragVeld(waarde: number | null | undefined): string {
  if (waarde === null || waarde === undefined) return "";
  return waarde.toLocaleString("nl-BE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function Postvelden({
  post,
  partijen,
  planning,
  voorvoegsel,
}: {
  post?: Post;
  partijen: Partij[];
  planning: Planningsitem[];
  voorvoegsel: string;
}) {
  return (
    <>
      <Veldenrij kolommen={3}>
        <Veld naam="Naam" voor={`${voorvoegsel}-naam`}>
          <Input id={`${voorvoegsel}-naam`} name="naam" defaultValue={post?.naam ?? ""} required placeholder="Ruwbouw" />
        </Veld>
        <Veld naam="Categorie" voor={`${voorvoegsel}-categorie`}>
          <NativeSelect id={`${voorvoegsel}-categorie`} name="categorie" defaultValue={post?.categorie ?? "werken"}>
            {CATEGORIEEN_POST.map((categorie) => (
              <NativeSelectOption key={categorie} value={categorie}>
                {CATEGORIENAMEN_POST[categorie]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Veld>
        <Veld naam="Raming (€, incl. btw)" voor={`${voorvoegsel}-raming`}>
          <Input
            id={`${voorvoegsel}-raming`}
            name="raming"
            inputMode="decimal"
            defaultValue={bedragVeld(post?.raming)}
            placeholder="85.000"
          />
        </Veld>
      </Veldenrij>
      <Veldenrij kolommen={3}>
        <Partijkeuze voorvoegsel={voorvoegsel} naam="partij_id" label="Wie het uitvoert" partijen={partijen} gekozen={post?.partij_id} />
        <Planningskeuze voorvoegsel={voorvoegsel} planning={planning} gekozen={post?.planning_id} label="Taak in de planning" />
        <Veld naam="Opmerking" voor={`${voorvoegsel}-opmerking`}>
          <Input id={`${voorvoegsel}-opmerking`} name="opmerking" defaultValue={post?.opmerking ?? ""} />
        </Veld>
      </Veldenrij>
    </>
  );
}

export function Offertevelden({
  huisId,
  offerte,
  partijen,
  voorvoegsel,
  metDocument = false,
}: {
  huisId: number;
  offerte?: Offerte;
  partijen: Partij[];
  voorvoegsel: string;
  metDocument?: boolean;
}) {
  return (
    <>
      <Veldenrij kolommen={3}>
        <Partijkeuze voorvoegsel={voorvoegsel} naam="partij_id" label="Van" partijen={partijen} gekozen={offerte?.partij_id} />
        <Veld naam="Bedrag (€, incl. btw)" voor={`${voorvoegsel}-bedrag`}>
          <Input
            id={`${voorvoegsel}-bedrag`}
            name="bedrag"
            inputMode="decimal"
            defaultValue={bedragVeld(offerte?.bedrag)}
            required
            placeholder="92.400,00"
          />
        </Veld>
        <Veld naam="Omschrijving" voor={`${voorvoegsel}-omschrijving`}>
          <Input id={`${voorvoegsel}-omschrijving`} name="omschrijving" defaultValue={offerte?.omschrijving ?? ""} />
        </Veld>
      </Veldenrij>
      <Veldenrij kolommen={3}>
        <Veld naam="Datum" voor={`${voorvoegsel}-datum`}>
          <Input id={`${voorvoegsel}-datum`} name="datum" type="date" defaultValue={offerte?.datum ?? ""} />
        </Veld>
        <Veld naam="Geldig tot" voor={`${voorvoegsel}-geldig`}>
          <Input id={`${voorvoegsel}-geldig`} name="geldig_tot" type="date" defaultValue={offerte?.geldig_tot ?? ""} />
        </Veld>
        <Veld naam="Opmerking" voor={`${voorvoegsel}-opmerking`}>
          <Input id={`${voorvoegsel}-opmerking`} name="opmerking" defaultValue={offerte?.opmerking ?? ""} />
        </Veld>
      </Veldenrij>
      {metDocument ? <Documentveld huisId={huisId} id={`${voorvoegsel}-pdf`} label="PDF van de offerte" /> : null}
    </>
  );
}

export function Factuurvelden({
  huisId,
  factuur,
  posten,
  partijen,
  vennootschappen,
  voorvoegsel,
  vastePost,
}: {
  huisId: number;
  factuur?: Factuur;
  posten: Post[];
  partijen: Partij[];
  vennootschappen: { id: string; naam: string }[];
  voorvoegsel: string;
  /** Bij de facturen van één post: geen keuze. */
  vastePost?: Post;
}) {
  const creditnota = (factuur?.bedrag ?? 0) < 0;
  return (
    <>
      <Veldenrij kolommen={3}>
        {vastePost ? (
          <input type="hidden" name="post_id" value={vastePost.id} />
        ) : (
          <Veld naam="Post" voor={`${voorvoegsel}-post`}>
            <NativeSelect id={`${voorvoegsel}-post`} name="post_id" defaultValue={factuur?.post_id ?? ""}>
              <NativeSelectOption value="">— geen post —</NativeSelectOption>
              {posten.map((post) => (
                <NativeSelectOption key={post.id} value={post.id}>
                  {post.naam}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Veld>
        )}
        <Partijkeuze voorvoegsel={voorvoegsel} naam="partij_id" label="Van" partijen={partijen} gekozen={factuur?.partij_id ?? vastePost?.partij_id} />
        <Veld naam="Factuurnummer" voor={`${voorvoegsel}-nummer`}>
          <Input id={`${voorvoegsel}-nummer`} name="nummer" defaultValue={factuur?.nummer ?? ""} placeholder="2026-031" />
        </Veld>
      </Veldenrij>
      <Veldenrij kolommen={3}>
        <Veld naam="Bedrag (€, incl. btw)" voor={`${voorvoegsel}-bedrag`}>
          <Input
            id={`${voorvoegsel}-bedrag`}
            name="bedrag"
            inputMode="decimal"
            defaultValue={factuur ? bedragVeld(Math.abs(factuur.bedrag)) : ""}
            required
            placeholder="12.100,00"
          />
          <Vinkveld name="creditnota" value="ja" defaultChecked={creditnota}>
            Creditnota
          </Vinkveld>
        </Veld>
        <Veld naam="Factuurdatum" voor={`${voorvoegsel}-factuurdatum`}>
          <Input
            id={`${voorvoegsel}-factuurdatum`}
            name="factuurdatum"
            type="date"
            defaultValue={factuur?.factuurdatum ?? vandaag()}
            required
          />
        </Veld>
        <Veld naam="Vervaldag" voor={`${voorvoegsel}-vervaldag`}>
          <Input id={`${voorvoegsel}-vervaldag`} name="vervaldag" type="date" defaultValue={factuur?.vervaldag ?? ""} />
        </Veld>
      </Veldenrij>
      <Veldenrij kolommen={3}>
        <Veld naam="Betaald op" voor={`${voorvoegsel}-betaald`}>
          <Input id={`${voorvoegsel}-betaald`} name="betaald_op" type="date" defaultValue={factuur?.betaald_op ?? ""} />
        </Veld>
        {vennootschappen.length > 0 ? (
          <Veld naam="Ten laste van" voor={`${voorvoegsel}-vennootschap`}>
            <NativeSelect id={`${voorvoegsel}-vennootschap`} name="vennootschap_id" defaultValue={factuur?.vennootschap_id ?? ""}>
              <NativeSelectOption value="">wijzelf</NativeSelectOption>
              {vennootschappen.map((vennootschap) => (
                <NativeSelectOption key={vennootschap.id} value={vennootschap.id}>
                  {vennootschap.naam}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Veld>
        ) : null}
        <Veld naam="Omschrijving" voor={`${voorvoegsel}-omschrijving`}>
          <Input id={`${voorvoegsel}-omschrijving`} name="omschrijving" defaultValue={factuur?.omschrijving ?? ""} placeholder="Voorschot 2" />
        </Veld>
      </Veldenrij>
      <Veldenrij>
        <Veld naam="Opmerking" voor={`${voorvoegsel}-opmerking`}>
          <Input id={`${voorvoegsel}-opmerking`} name="opmerking" defaultValue={factuur?.opmerking ?? ""} />
        </Veld>
        {factuur ? null : <Documentveld huisId={huisId} id={`${voorvoegsel}-pdf`} label="PDF van de factuur" />}
      </Veldenrij>
    </>
  );
}
