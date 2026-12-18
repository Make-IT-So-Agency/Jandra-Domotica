import { Melding } from "@/components/jandra/melding";
import { Knoppenrij, Pagina, Paginakop, Paneel, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/supabase";
import type { Vennootschap } from "@/lib/types";

import { bewerkVennootschap, verwijderVennootschap, voegVennootschapToe } from "./acties";
import { GeenToegang } from "@/components/geen-toegang";
import { magInstellingenBeheren } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

export const dynamic = "force-dynamic";

export default async function Vennootschappenpagina() {
  const ik = await vereistGebruiker();
  if (!magInstellingenBeheren(ik)) return <GeenToegang wat="Vennootschappen beheren" />;

  const { data, error } = await db().from("companies").select("*").order("name");

  if (error) {
    return (
      <Pagina>
        <Paginakop titel="Vennootschappen" />
        <Melding soort="fout">{error.message}</Melding>
      </Pagina>
    );
  }

  const vennootschappen = (data ?? []) as Vennootschap[];

  return (
    <Pagina>
      <Paginakop
        titel="Vennootschappen"
        onder="De vennootschappen die hun deel van de laadkosten terugbetalen. Naam, btw-nummer en adres komen op het rapport terecht."
      />

      {vennootschappen.map((vennootschap) => (
        <Paneel key={vennootschap.id}>
          <form action={bewerkVennootschap} className="flex flex-col gap-3">
            <input type="hidden" name="id" value={vennootschap.id} />
            <Veldenrij kolommen={3}>
              <Veld naam="Naam" voor={`naam-${vennootschap.id}`}>
                <Input
                  id={`naam-${vennootschap.id}`}
                  name="naam"
                  defaultValue={vennootschap.name}
                  required
                />
              </Veld>
              <Veld naam="Btw-nummer" voor={`btw-${vennootschap.id}`}>
                <Input
                  id={`btw-${vennootschap.id}`}
                  name="btw_nummer"
                  defaultValue={vennootschap.vat_number ?? ""}
                  placeholder="BE0123.456.789"
                />
              </Veld>
              <Veld naam="E-mail" voor={`email-${vennootschap.id}`}>
                <Input
                  id={`email-${vennootschap.id}`}
                  name="email"
                  type="email"
                  defaultValue={vennootschap.email ?? ""}
                />
              </Veld>
            </Veldenrij>
            <Veld naam="Adres" voor={`adres-${vennootschap.id}`}>
              <Input
                id={`adres-${vennootschap.id}`}
                name="adres"
                defaultValue={vennootschap.address ?? ""}
                placeholder="Straat 1, 9000 Gent"
              />
            </Veld>
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
              <Button
                type="submit"
                variant="destructive"
                formAction={verwijderVennootschap}
                formNoValidate
              >
                Verwijderen
              </Button>
            </Knoppenrij>
          </form>
        </Paneel>
      ))}

      <Paneel titel="Vennootschap toevoegen" id="toevoegen">
        <form action={voegVennootschapToe} className="flex flex-col gap-3">
          <Veldenrij kolommen={3}>
            <Veld naam="Naam" voor="nieuw-naam">
              <Input id="nieuw-naam" name="naam" required placeholder="Jandra BV" />
            </Veld>
            <Veld naam="Btw-nummer" voor="nieuw-btw">
              <Input id="nieuw-btw" name="btw_nummer" placeholder="BE0123.456.789" />
            </Veld>
            <Veld naam="E-mail" voor="nieuw-email">
              <Input id="nieuw-email" name="email" type="email" />
            </Veld>
          </Veldenrij>
          <Veld naam="Adres" voor="nieuw-adres">
            <Input id="nieuw-adres" name="adres" placeholder="Straat 1, 9000 Gent" />
          </Veld>
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>
    </Pagina>
  );
}
