import { Veld, Veldenrij } from "@/components/jandra/paneel";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { korteDatum } from "@/lib/bouw/kalender";
import {
  CATEGORIEEN_KEUZE,
  CATEGORIENAMEN_KEUZE,
  EENHEDEN,
  EENHEIDNAMEN,
  PATRONEN,
  PATROONNAMEN,
  type Eenheid,
  type Keuze,
  type Optie,
} from "@/lib/bouw/keuzes";
import type { Planningsitem } from "@/lib/bouw/planning";
import { PARTIJNAMEN, type Partij } from "@/lib/bouw/types";

/** De taak (of fase, of mijlpaal) waarvoor een keuze nodig is. */
export function Planningskeuze({
  voorvoegsel,
  planning,
  gekozen = null,
  label = "Nodig voor",
}: {
  voorvoegsel: string;
  planning: Planningsitem[];
  gekozen?: number | null;
  label?: string;
}) {
  return (
    <Veld naam={label} voor={`${voorvoegsel}-planning`}>
      <NativeSelect id={`${voorvoegsel}-planning`} name="planning_id" defaultValue={gekozen ?? ""}>
        <NativeSelectOption value="">— geen taak —</NativeSelectOption>
        {planning.map((item) => (
          <NativeSelectOption key={item.id} value={item.id}>
            {item.soort === "fase" ? "Fase: " : item.soort === "mijlpaal" ? "Mijlpaal: " : ""}
            {item.titel} · {korteDatum(item.begindatum)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Veld>
  );
}

export function Partijkeuze({
  voorvoegsel,
  naam,
  label,
  partijen,
  gekozen = null,
}: {
  voorvoegsel: string;
  naam: string;
  label: string;
  partijen: Partij[];
  gekozen?: number | null;
}) {
  return (
    <Veld naam={label} voor={`${voorvoegsel}-${naam}`}>
      <NativeSelect id={`${voorvoegsel}-${naam}`} name={naam} defaultValue={gekozen ?? ""}>
        <NativeSelectOption value="">—</NativeSelectOption>
        {partijen.map((partij) => (
          <NativeSelectOption key={partij.id} value={partij.id}>
            {partij.naam} ({PARTIJNAMEN[partij.soort].toLowerCase()})
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Veld>
  );
}

export function Keuzevelden({
  keuze,
  planning,
  partijen,
  voorvoegsel,
}: {
  keuze: Keuze;
  planning: Planningsitem[];
  partijen: Partij[];
  voorvoegsel: string;
}) {
  return (
    <>
      <Veldenrij kolommen={3}>
        <Veld naam="Titel" voor={`${voorvoegsel}-titel`}>
          <Input id={`${voorvoegsel}-titel`} name="titel" defaultValue={keuze.titel} required />
        </Veld>
        <Veld naam="Categorie" voor={`${voorvoegsel}-categorie`}>
          <NativeSelect id={`${voorvoegsel}-categorie`} name="categorie" defaultValue={keuze.categorie}>
            {CATEGORIEEN_KEUZE.map((categorie) => (
              <NativeSelectOption key={categorie} value={categorie}>
                {CATEGORIENAMEN_KEUZE[categorie]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Veld>
        <Partijkeuze voorvoegsel={voorvoegsel} naam="partij_id" label="Wie het uitvoert" partijen={partijen} gekozen={keuze.partij_id} />
      </Veldenrij>
      <Veldenrij kolommen={3}>
        <Veld naam="Beslissen tegen" voor={`${voorvoegsel}-deadline`}>
          <Input id={`${voorvoegsel}-deadline`} name="deadline" type="date" defaultValue={keuze.deadline ?? ""} />
        </Veld>
        <Planningskeuze voorvoegsel={voorvoegsel} planning={planning} gekozen={keuze.planning_id} />
        <Veld naam="Levertermijn (weken)" voor={`${voorvoegsel}-levertermijn`}>
          <Input
            id={`${voorvoegsel}-levertermijn`}
            name="levertermijn_weken"
            inputMode="numeric"
            defaultValue={keuze.levertermijn_weken ?? ""}
          />
        </Veld>
      </Veldenrij>
      <Veldenrij kolommen={3}>
        <Veld naam="Prijs van een optie" voor={`${voorvoegsel}-eenheid`}>
          <NativeSelect id={`${voorvoegsel}-eenheid`} name="eenheid" defaultValue={keuze.eenheid}>
            {EENHEDEN.map((eenheid) => (
              <NativeSelectOption key={eenheid} value={eenheid}>
                {EENHEIDNAMEN[eenheid]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Veld>
        <Veld naam="Hoeveelheid" voor={`${voorvoegsel}-hoeveelheid`}>
          <Input
            id={`${voorvoegsel}-hoeveelheid`}
            name="hoeveelheid"
            inputMode="decimal"
            defaultValue={keuze.hoeveelheid === null ? "" : String(keuze.hoeveelheid).replace(".", ",")}
            placeholder="uit de ruimtes"
          />
        </Veld>
        <Veld naam="Omschrijving" voor={`${voorvoegsel}-omschrijving`}>
          <Input id={`${voorvoegsel}-omschrijving`} name="omschrijving" defaultValue={keuze.omschrijving ?? ""} />
        </Veld>
      </Veldenrij>
    </>
  );
}

/* De velden van een optie staan ook in de smalle kaart van een optie. De rij
   telt daarom haar kolommen naar de breedte van haar vak, niet van het scherm. */
const OPTIERIJ = "grid items-start gap-3 @md:grid-cols-2 @2xl:grid-cols-3";
const VINKJE = "size-4.5 shrink-0 accent-(--accent)";
const KLEURVAK = "h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-input bg-vlak p-0.5";

export function Optievelden({
  optie,
  eenheid,
  partijen,
  voorvoegsel,
}: {
  optie?: Optie;
  eenheid: Eenheid;
  partijen: Partij[];
  voorvoegsel: string;
}) {
  return (
    <div className="@container flex flex-col gap-3">
      <div className={OPTIERIJ}>
        <Veld naam="Naam" voor={`${voorvoegsel}-naam`}>
          <Input id={`${voorvoegsel}-naam`} name="naam" defaultValue={optie?.naam ?? ""} required placeholder="Merk, type, kleur" />
        </Veld>
        <Partijkeuze voorvoegsel={voorvoegsel} naam="leverancier_id" label="Leverancier" partijen={partijen} gekozen={optie?.leverancier_id ?? null} />
        <Veld naam={`Prijs incl. btw, ${EENHEIDNAMEN[eenheid]}`} voor={`${voorvoegsel}-prijs`}>
          <Input
            id={`${voorvoegsel}-prijs`}
            name="prijs"
            inputMode="decimal"
            defaultValue={optie?.prijs === null || optie?.prijs === undefined ? "" : String(optie.prijs).replace(".", ",")}
            placeholder="€"
          />
        </Veld>
      </div>
      <div className={OPTIERIJ}>
        <Veld naam="Link naar het product" voor={`${voorvoegsel}-url`}>
          <Input id={`${voorvoegsel}-url`} name="url" type="url" defaultValue={optie?.url ?? ""} placeholder="https://" />
        </Veld>
        <Veld naam="Kleur voor het 3D-model" voor={`${voorvoegsel}-kleur`}>
          <div className="flex h-10 items-center gap-2">
            <input type="checkbox" name="met_kleur" value="ja" defaultChecked={!!optie?.kleur} aria-label="Een kleur gebruiken" className={VINKJE} />
            <input id={`${voorvoegsel}-kleur`} name="kleur" type="color" defaultValue={optie?.kleur ?? "#a0522d"} className={KLEURVAK} />
          </div>
        </Veld>
        <Veld naam="Patroon in 3D" voor={`${voorvoegsel}-patroon`}>
          <NativeSelect id={`${voorvoegsel}-patroon`} name="patroon" defaultValue={optie?.patroon ?? ""}>
            <NativeSelectOption value="">Egaal</NativeSelectOption>
            {PATRONEN.map((patroon) => (
              <NativeSelectOption key={patroon} value={patroon}>
                {PATROONNAMEN[patroon]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Veld>
        <Veld naam="Voeg (baksteen, tegels)" voor={`${voorvoegsel}-voegkleur`}>
          <div className="flex h-10 items-center gap-2">
            <input type="checkbox" name="met_voeg" value="ja" defaultChecked={!!optie?.voegkleur} aria-label="Een voegkleur gebruiken" className={VINKJE} />
            <input id={`${voorvoegsel}-voegkleur`} name="voegkleur" type="color" defaultValue={optie?.voegkleur ?? "#c9c2b8"} className={KLEURVAK} />
          </div>
        </Veld>
        <Veld naam="Opmerking" voor={`${voorvoegsel}-opmerking`}>
          <Input id={`${voorvoegsel}-opmerking`} name="opmerking" defaultValue={optie?.opmerking ?? ""} />
        </Veld>
      </div>
    </div>
  );
}
