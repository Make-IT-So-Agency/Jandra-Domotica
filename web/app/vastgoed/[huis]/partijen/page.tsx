import { GeenToegang } from "@/components/geen-toegang";
import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { lijstPartijen } from "@/lib/bouw/opslag";
import { PARTIJNAMEN, SOORTEN_PARTIJ, type Partij } from "@/lib/bouw/types";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { verwijderPartijActie, voegPartijToeActie, wijzigPartijActie } from "./acties";
import { Klapkaart, tekstlink } from "../../klapkaart";

export const dynamic = "force-dynamic";

/** Een website zonder https:// werkt niet als link. */
function alsLink(website: string): string {
  return /^https?:\/\//i.test(website) ? website : `https://${website}`;
}

function Velden({ partij, voorvoegsel }: { partij?: Partij; voorvoegsel: string }) {
  const tekstveld = (naam: keyof Partij, label: string, opties: { type?: string; placeholder?: string } = {}) => (
    <Veld naam={label} voor={`${voorvoegsel}-${naam}`}>
      <Input
        id={`${voorvoegsel}-${naam}`}
        name={naam}
        type={opties.type ?? "text"}
        defaultValue={(partij?.[naam] as string | null | undefined) ?? ""}
        placeholder={opties.placeholder}
      />
    </Veld>
  );

  return (
    <>
      <Veldenrij kolommen={3}>
        <Veld naam="Soort" voor={`${voorvoegsel}-soort`}>
          <NativeSelect id={`${voorvoegsel}-soort`} name="soort" defaultValue={partij?.soort ?? "aannemer"}>
            {SOORTEN_PARTIJ.map((soort) => (
              <NativeSelectOption key={soort} value={soort}>
                {PARTIJNAMEN[soort]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Veld>
        <Veld naam="Naam" voor={`${voorvoegsel}-naam`}>
          <Input id={`${voorvoegsel}-naam`} name="naam" defaultValue={partij?.naam ?? ""} required />
        </Veld>
        {tekstveld("vak", "Vak", { placeholder: "ruwbouw, elektriciteit, EPB…" })}
      </Veldenrij>
      <Veldenrij kolommen={3}>
        {tekstveld("contactpersoon", "Contactpersoon")}
        {tekstveld("email", "E-mail", { type: "email" })}
        {tekstveld("telefoon", "Telefoon", { type: "tel" })}
      </Veldenrij>
      <Veldenrij kolommen={3}>
        {tekstveld("adres", "Adres")}
        {tekstveld("website", "Website")}
        {tekstveld("btw_nummer", "Btw-nummer", { placeholder: "BE0123.456.789" })}
      </Veldenrij>
      <Veld naam="Opmerking" voor={`${voorvoegsel}-opmerking`}>
        <Textarea id={`${voorvoegsel}-opmerking`} name="opmerking" rows={2} defaultValue={partij?.opmerking ?? ""} />
      </Veld>
    </>
  );
}

export default async function Partijenpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string }>;
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const { melding, soort } = await searchParams;
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  let partijen: Partij[];
  try {
    partijen = await lijstPartijen(huis.id);
  } catch (fout) {
    return (
      <Pagina>
        <Paginakop titel="Partijen" />
        <Melding soort="fout">{fout instanceof Error ? fout.message : "Lezen mislukt."}</Melding>
      </Pagina>
    );
  }

  return (
    <Pagina>
      <Paginakop
        titel="Partijen"
        onder="Iedereen met wie we voor de bouw te maken hebben: de architect, de aannemers, de leveranciers, de adviseurs, de nutsbedrijven en de bank."
      />

      <Urlmelding soort={soort} melding={melding} />

      {partijen.length === 0 ? (
        <Paneel>
          <Leeg>Nog geen partijen. Begin met de architect.</Leeg>
        </Paneel>
      ) : (
        <div className="flex flex-col gap-2">
          {partijen.map((partij) => (
            <Klapkaart
              key={partij.id}
              kop={
                <>
                  <span className="font-semibold">{partij.naam}</span>
                  <span className="text-xs text-muted-foreground">
                    {PARTIJNAMEN[partij.soort]}
                    {partij.vak ? ` · ${partij.vak}` : ""}
                    {partij.contactpersoon ? ` · ${partij.contactpersoon}` : ""}
                  </span>
                </>
              }
            >
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm empty:hidden">
                {partij.telefoon ? (
                  <a href={`tel:${partij.telefoon.replace(/\s/g, "")}`} className={tekstlink}>
                    {partij.telefoon}
                  </a>
                ) : null}
                {partij.email ? (
                  <a href={`mailto:${partij.email}`} className={`${tekstlink} break-all`}>
                    {partij.email}
                  </a>
                ) : null}
                {partij.website ? (
                  <a href={alsLink(partij.website)} target="_blank" rel="noreferrer" className={`${tekstlink} break-all`}>
                    {partij.website}
                  </a>
                ) : null}
              </p>
              <form action={wijzigPartijActie.bind(null, huis.id)} className="flex flex-col gap-3">
                <input type="hidden" name="id" value={partij.id} />
                <Velden partij={partij} voorvoegsel={`p${partij.id}`} />
                <Knoppenrij>
                  <Button type="submit">Bewaren</Button>
                  <Button type="submit" variant="destructive" formAction={verwijderPartijActie.bind(null, huis.id)} formNoValidate>
                    Verwijderen
                  </Button>
                </Knoppenrij>
              </form>
            </Klapkaart>
          ))}
        </div>
      )}

      <Paneel titel="Partij toevoegen">
        <form action={voegPartijToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <Velden voorvoegsel="nieuw" />
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>
    </Pagina>
  );
}
