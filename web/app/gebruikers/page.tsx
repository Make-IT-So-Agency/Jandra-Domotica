import { Melding, Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Tussenkop, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { datumTijd } from "@/lib/format";
import { lijstGebruikers } from "@/lib/gebruikers";
import {
  ROLNAMEN,
  ROLUITLEG,
  isHoofdbeheerder,
  magGebruikerBeheren,
  magGezinsledenAanduiden,
  toewijsbareRollen,
  zichtbareVennootschappen,
} from "@/lib/rollen";
import { lijstPersonen } from "@/lib/gezin/opslag";
import { db } from "@/lib/supabase";
import { vereistGebruiker } from "@/lib/toegang";
import type { Vennootschap } from "@/lib/types";

import { koppelGezinslidActie, nodigGebruikerUit, verwijderGebruikerActie, wijzigGebruikerActie } from "./acties";

export const dynamic = "force-dynamic";

export default async function Gebruikerspagina({
  searchParams,
}: {
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const { melding, soort } = await searchParams;
  const ik = await vereistGebruiker();

  if (toewijsbareRollen(ik).length === 0) {
    return (
      <Pagina>
        <Paginakop titel="Gebruikers" />
        <Melding soort="let-op">
          Je hebt geen rechten om gebruikers te beheren. Vraag het aan de beheerder van je
          vennootschap.
        </Melding>
      </Pagina>
    );
  }

  const beperking = zichtbareVennootschappen(ik);
  const [gebruikers, vennResultaat] = await Promise.all([
    lijstGebruikers(beperking),
    db().from("companies").select("*").order("name"),
  ]);

  const alleVennootschappen = (vennResultaat.data ?? []) as Vennootschap[];
  // Een vennootschapsbeheerder mag enkel de eigen vennootschap kiezen.
  const kiesbareVennootschappen = isHoofdbeheerder(ik)
    ? alleVennootschappen
    : alleVennootschappen.filter((vennootschap) => vennootschap.id === ik.vennootschap_id);

  const rollen = toewijsbareRollen(ik);

  // Wie een gezinslid is, duidt enkel de hoofdbeheerder aan. Lukt het lezen
  // niet, dan valt enkel die kolom weg en niet de hele pagina.
  const gezin = magGezinsledenAanduiden(ik)
    ? (await lijstPersonen().catch(() => [])).filter((persoon) => persoon.soort === "volwassene")
    : [];

  return (
    <Pagina breed>
      <Paginakop
        titel="Gebruikers"
        onder={
          isHoofdbeheerder(ik)
            ? "Wie toegang heeft tot de app, en tot wat. Iemand toevoegen volstaat: die persoon meldt zich aan met Google op hetzelfde e-mailadres."
            : "Wie van jouw vennootschap toegang heeft tot de app. Iemand toevoegen volstaat: die persoon meldt zich aan met Google op hetzelfde e-mailadres."
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      <Paneel>
        {gebruikers.length === 0 ? (
          <Leeg>Er is nog niemand toegevoegd.</Leeg>
        ) : (
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Persoon</Kopcel>
                <Kopcel>Rol</Kopcel>
                <Kopcel>Vennootschap</Kopcel>
                <Kopcel>Laatst aangemeld</Kopcel>
                {gezin.length > 0 ? <Kopcel>Gezinslid</Kopcel> : null}
                <Kopcel>Wijzigen</Kopcel>
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {gebruikers.map((gebruiker) => {
                const beheerbaar = magGebruikerBeheren(ik, gebruiker);
                const benIkDit = gebruiker.email.toLowerCase() === ik.email.toLowerCase();

                return (
                  <Rij key={gebruiker.id}>
                    <Cel>
                      <strong>{gebruiker.naam ?? gebruiker.email}</strong>
                      {gebruiker.naam ? <div className="text-xs text-muted-foreground">{gebruiker.email}</div> : null}
                      {benIkDit ? (
                        <Badge variant="secondary" className="mt-1 flex">
                          jij
                        </Badge>
                      ) : null}
                    </Cel>
                    <Cel>
                      {ROLNAMEN[gebruiker.rol]}
                      {gebruiker.vasteBeheerder ? (
                        <div className="text-xs text-muted-foreground">vast ingesteld op de server</div>
                      ) : null}
                    </Cel>
                    <Cel>
                      {gebruiker.rol === "hoofdbeheerder"
                        ? "alle vennootschappen"
                        : (gebruiker.vennootschap_naam ?? "—")}
                    </Cel>
                    <Cel>
                      {gebruiker.laatste_aanmelding
                        ? datumTijd(gebruiker.laatste_aanmelding)
                        : "nog nooit"}
                    </Cel>
                    {gezin.length > 0 ? (
                      <Cel>
                        <form action={koppelGezinslidActie}>
                          <input type="hidden" name="id" value={gebruiker.id} />
                          <div className="flex flex-col items-start gap-2">
                            <NativeSelect
                              name="persoon"
                              defaultValue={gezin.find((persoon) => persoon.gebruiker_id === gebruiker.id)?.id ?? ""}
                              aria-label={`Gezinslid achter ${gebruiker.email}`}
                            >
                              <NativeSelectOption value="">— geen gezinslid —</NativeSelectOption>
                              {gezin.map((persoon) => (
                                <NativeSelectOption key={persoon.id} value={persoon.id}>
                                  {persoon.naam}
                                </NativeSelectOption>
                              ))}
                            </NativeSelect>
                            <Button type="submit" variant="outline">
                              Bewaren
                            </Button>
                          </div>
                        </form>
                      </Cel>
                    ) : null}
                    <Cel loopt={!beheerbaar.toegestaan || gebruiker.vasteBeheerder}>
                      {!beheerbaar.toegestaan ? (
                        <span className="inline-block min-w-40 text-xs text-muted-foreground">{beheerbaar.reden}</span>
                      ) : gebruiker.vasteBeheerder ? (
                        <span className="inline-block min-w-40 text-xs text-muted-foreground">
                          Wijzig dit via TOEGELATEN_EMAILS bij je hosting.
                        </span>
                      ) : (
                        <form action={wijzigGebruikerActie} className="flex flex-col gap-2">
                          <input type="hidden" name="id" value={gebruiker.id} />
                          <div className="flex flex-wrap gap-2">
                            <NativeSelect
                              name="rol"
                              defaultValue={gebruiker.rol}
                              aria-label={`Rol van ${gebruiker.email}`}
                            >
                              {rollen.map((rol) => (
                                <NativeSelectOption key={rol} value={rol}>
                                  {ROLNAMEN[rol]}
                                </NativeSelectOption>
                              ))}
                            </NativeSelect>
                            <NativeSelect
                              name="vennootschap"
                              defaultValue={gebruiker.vennootschap_id ?? ""}
                              aria-label={`Vennootschap van ${gebruiker.email}`}
                            >
                              <NativeSelectOption value="">— alle vennootschappen —</NativeSelectOption>
                              {kiesbareVennootschappen.map((vennootschap) => (
                                <NativeSelectOption key={vennootschap.id} value={vennootschap.id}>
                                  {vennootschap.name}
                                </NativeSelectOption>
                              ))}
                            </NativeSelect>
                          </div>
                          <Knoppenrij>
                            <Button type="submit">Bewaren</Button>
                            <Button
                              type="submit"
                              variant="destructive"
                              formAction={verwijderGebruikerActie}
                              formNoValidate
                            >
                              Toegang intrekken
                            </Button>
                          </Knoppenrij>
                        </form>
                      )}
                    </Cel>
                  </Rij>
                );
              })}
            </Tabelromp>
          </Tabel>
        )}
      </Paneel>

      {kiesbareVennootschappen.length === 0 && !isHoofdbeheerder(ik) ? (
        <>
          <Tussenkop>Iemand toegang geven</Tussenkop>
          <Melding soort="let-op">
            Je bent nog aan geen vennootschap gekoppeld. Vraag dat aan de hoofdbeheerder.
          </Melding>
        </>
      ) : (
        <Paneel titel="Iemand toegang geven" id="toegang-geven">
          <form action={nodigGebruikerUit} className="flex flex-col gap-3">
            <Veldenrij kolommen={3}>
              <Veld naam="E-mailadres" voor="email" uitleg="Het adres van hun Google-account.">
                <Input
                  id="email"
                  name="email"
                  type="email"
                  required
                  placeholder="boekhouder@kantoor.be"
                />
              </Veld>
              <Veld naam="Rol" voor="rol">
                <NativeSelect id="rol" name="rol" defaultValue="kijker">
                  {rollen.map((rol) => (
                    <NativeSelectOption key={rol} value={rol}>
                      {ROLNAMEN[rol]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Veld>
              <Veld naam="Vennootschap" voor="vennootschap">
                <NativeSelect
                  id="vennootschap"
                  name="vennootschap"
                  defaultValue={ik.vennootschap_id ?? ""}
                >
                  <NativeSelectOption value="">— alle vennootschappen (hoofdbeheerder) —</NativeSelectOption>
                  {kiesbareVennootschappen.map((vennootschap) => (
                    <NativeSelectOption key={vennootschap.id} value={vennootschap.id}>
                      {vennootschap.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Veld>
            </Veldenrij>

            <div className="flex flex-col gap-1 rounded-lg border bg-vlak p-3">
              {rollen.map((rol) => (
                <Hulp key={rol}>
                  <strong>{ROLNAMEN[rol]}</strong> — {ROLUITLEG[rol]}
                </Hulp>
              ))}
            </div>

            <Button type="submit" className="self-start">
              Toegang geven
            </Button>
          </form>
        </Paneel>
      )}
    </Pagina>
  );
}
