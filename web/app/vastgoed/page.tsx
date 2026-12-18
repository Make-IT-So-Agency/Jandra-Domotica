import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Tussenkop, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { heeftGegevens, lijstHuizen } from "@/lib/bouw/huizen";
import { huispad } from "@/lib/bouw/paden";
import { HUISSOORTNAMEN, SOORTEN_HUIS, type Huis } from "@/lib/bouw/types";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { archiveerHuisActie, verwijderHuisActie, voegHuisToeActie, wijzigHuisActie, zetHuisTerugActie } from "./acties";
import { Klapkaart, tekstlink } from "./klapkaart";

export const dynamic = "force-dynamic";

/** Wat het soort voor de pagina's betekent, naast de keuze. */
const SOORTUITLEG = "Een bestaand huis heeft geen keuzes, planning en werf. Het soort kan later nog wijzigen; wat er al was, blijft bewaard.";

function Soortkeuze({ id, huis }: { id: string; huis?: Huis }) {
  return (
    <NativeSelect id={id} name="soort" defaultValue={huis?.soort ?? "bestaand"}>
      {SOORTEN_HUIS.map((soort) => (
        <NativeSelectOption key={soort} value={soort}>
          {HUISSOORTNAMEN[soort]}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

function Huisbeheer({ huis, leeg }: { huis: Huis; leeg: boolean }) {
  const gearchiveerd = huis.gearchiveerd_op !== null;
  return (
    <Klapkaart
      kop={
        <>
          <strong>{huis.naam}</strong>
          <span className="text-xs text-muted-foreground">
            {" "}
            · {HUISSOORTNAMEN[huis.soort]}
            {gearchiveerd ? " · gearchiveerd" : ""}
          </span>
        </>
      }
    >
      <p className="text-sm">
        <Link href={huispad(huis.id)} className={tekstlink}>
          Naar {huis.naam}
        </Link>
      </p>
      <form action={wijzigHuisActie} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={huis.id} />
        <Veldenrij kolommen={3}>
          <Veld naam="Naam in het menu" voor={`h${huis.id}-naam`}>
            <Input id={`h${huis.id}-naam`} name="naam" defaultValue={huis.naam} maxLength={60} required />
          </Veld>
          <Veld naam="Soort" voor={`h${huis.id}-soort`}>
            <Soortkeuze id={`h${huis.id}-soort`} huis={huis} />
          </Veld>
          <Veld naam="Volgorde" voor={`h${huis.id}-volgorde`}>
            <Input id={`h${huis.id}-volgorde`} name="volgorde" inputMode="numeric" defaultValue={String(huis.volgorde)} />
          </Veld>
        </Veldenrij>
        <Knoppenrij>
          <Button type="submit">Bewaren</Button>
          {gearchiveerd ? (
            <Button type="submit" variant="outline" formAction={zetHuisTerugActie} formNoValidate>
              Terugzetten
            </Button>
          ) : (
            <Bevestigknop
              vraag={`${huis.naam} archiveren? Het verdwijnt uit het menu en uit de bot, en zijn links werken niet meer. Alles blijft bewaard.`}
              formAction={archiveerHuisActie}
              variant="outline"
            >
              Archiveren
            </Bevestigknop>
          )}
          {leeg ? (
            <Bevestigknop vraag={`${huis.naam} verwijderen? Het huis is leeg.`} formAction={verwijderHuisActie}>
              Verwijderen
            </Bevestigknop>
          ) : null}
        </Knoppenrij>
      </form>
      {leeg ? null : <Hulp>Verwijderen kan enkel met een leeg huis. Een huis met gegevens archiveer je.</Hulp>}
    </Klapkaart>
  );
}

/** De huizen onder Vastgoed: toevoegen, wijzigen, archiveren, en een leeg huis verwijderen. */
export default async function Huizenpagina({
  searchParams,
}: {
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const { melding, soort } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Vastgoed" />;

  let huizen: Huis[];
  let leeg: Map<number, boolean>;
  try {
    huizen = await lijstHuizen({ ookGearchiveerd: true });
    leeg = new Map(await Promise.all(huizen.map(async (huis) => [huis.id, !(await heeftGegevens(huis.id))] as const)));
  } catch (fout) {
    return (
      <Pagina>
        <Paginakop titel="Huizen" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }
  const actief = huizen.filter((huis) => huis.gearchiveerd_op === null);
  const gearchiveerd = huizen.filter((huis) => huis.gearchiveerd_op !== null);

  return (
    <Pagina>
      <Paginakop
        titel="Huizen"
        onder="Elk huis heeft zijn eigen plannen, partijen, geld, werf en onderhoud. Het menu toont de actieve huizen, in deze volgorde; de bot volgt ze allemaal."
      />

      <Urlmelding soort={soort} melding={melding} />

      {actief.length === 0 ? (
        <Paneel>
          <Leeg>Geen actieve huizen.</Leeg>
        </Paneel>
      ) : (
        actief.map((huis) => <Huisbeheer key={huis.id} huis={huis} leeg={leeg.get(huis.id) ?? false} />)
      )}

      {gearchiveerd.length > 0 ? (
        <>
          <Tussenkop>Gearchiveerd</Tussenkop>
          <Hulp>
            Niet in het menu en niet bij de bot, en hun links werken niet. Alles is nog te bekijken, en terugzetten
            kan altijd.
          </Hulp>
          {gearchiveerd.map((huis) => (
            <Huisbeheer key={huis.id} huis={huis} leeg={leeg.get(huis.id) ?? false} />
          ))}
        </>
      ) : null}

      <Paneel titel="Huis toevoegen">
        <form action={voegHuisToeActie} className="flex flex-col gap-3">
          <Veldenrij>
            <Veld naam="Naam in het menu" voor="nieuw-naam">
              <Input id="nieuw-naam" name="naam" maxLength={60} placeholder="Huidig huis" required />
            </Veld>
            <Veld naam="Soort" voor="nieuw-soort">
              <Soortkeuze id="nieuw-soort" />
            </Veld>
          </Veldenrij>
          <Hulp>
            {SOORTUITLEG} De naam staat enkel in de databank; het adres en de projectnaam vul je in op het overzicht
            van het huis.
          </Hulp>
          <Knoppenrij>
            <Button type="submit">Toevoegen</Button>
          </Knoppenrij>
        </form>
      </Paneel>
    </Pagina>
  );
}
