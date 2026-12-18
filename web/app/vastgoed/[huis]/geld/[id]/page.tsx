import Link from "next/link";
import { notFound } from "next/navigation";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Urlmelding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Tegel, Tegels, Teruglink, Uitklap, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  CATEGORIENAMEN_POST,
  euroBedrag,
  poststanden,
  vergelijkOffertes,
  vervaldagVan,
} from "@/lib/bouw/geld";
import { leesPost, lijstFacturen, lijstMeerwerken, lijstOffertes, lijstVennootschappen } from "@/lib/bouw/geld-opslag";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import { korteDatum, vandaag } from "@/lib/bouw/kalender";
import { euroRond, meerprijsTekst } from "@/lib/bouw/keuzes";
import { lijstPartijen } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import { lijstPlanning } from "@/lib/bouw/regie-opslag";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import {
  betaalActie,
  kiesOfferteActie,
  verwijderOfferteActie,
  verwijderPostActie,
  voegFactuurToeActie,
  voegMeerwerkToeActie,
  voegOfferteToeActie,
  wijzigOfferteActie,
  wijzigPostActie,
  zetDocumentActie,
  zetMeerwerkActie,
} from "../acties";
import { Documentveld } from "../documentveld";
import { Factuurlabel, Pdflink } from "../factuurlabel";
import { Vlag, tekstlink, zacht } from "../opmaak";
import { Factuurvelden, Offertevelden, Postvelden } from "../velden";

export const dynamic = "force-dynamic";

const MEERWERKSTATUS = { voorgesteld: "voorgesteld", aanvaard: "aanvaard", geweigerd: "geweigerd" } as const;

export default async function Postpagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string; id: string }>;
  searchParams: Promise<{ melding?: string; soort?: string; offerte?: string }>;
}) {
  const [{ id }, { melding, soort, offerte: gekozenOfferte }] = await Promise.all([params, searchParams]);
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const postId = leesId(id);
  const post = postId ? await leesPost(huis.id, postId) : null;
  if (!post) notFound();

  const [offertes, meerwerken, facturen, partijen, planning, vennootschappen] = await Promise.all([
    lijstOffertes(huis.id, post.id),
    lijstMeerwerken(huis.id, post.id),
    lijstFacturen(huis.id, post.id),
    lijstPartijen(huis.id),
    lijstPlanning(huis.id),
    lijstVennootschappen(),
  ]);

  const nu = vandaag();
  const [stand] = poststanden([post], offertes, meerwerken, facturen);
  const vergelijking = vergelijkOffertes(offertes, post.raming);
  const partijnaam = (partijId: number | null) =>
    partijId === null ? null : (partijen.find((partij) => partij.id === partijId)?.naam ?? null);
  const taak = planning.find((item) => item.id === post.planning_id);
  const teWijzigen = offertes.find((offerte) => offerte.id === leesId(gekozenOfferte ?? ""));
  const pagina = huispad(huis.id, `/geld/${post.id}`);

  return (
    <Pagina breed>
      <Paginakop
        terug={<Teruglink href={huispad(huis.id, "/geld")}>Geld</Teruglink>}
        titel={post.naam}
        onder={
          <>
            {CATEGORIENAMEN_POST[post.categorie]}
            {post.partij_id ? ` · ${partijnaam(post.partij_id)}` : ""}
            {taak ? ` · ${taak.titel}, vanaf ${korteDatum(taak.begindatum, nu)}` : ""}
            {post.opmerking ? ` · ${post.opmerking}` : ""}
          </>
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      <Tegels kolommen={3}>
        <Tegel naam="Raming" waarde={post.raming === null ? "—" : euroRond(post.raming)} />
        <Tegel naam="Gekozen offerte" waarde={stand.gekozen ? euroRond(stand.gekozen.bedrag) : "—"}>
          <span>
            {stand.gekozen
              ? (partijnaam(stand.gekozen.partij_id) ?? "")
              : offertes.length === 0
                ? "nog geen offerte"
                : "nog niet gekozen"}
          </span>
        </Tegel>
        <Tegel naam="Meer- en minwerk" waarde={meerprijsTekst(stand.meerwerk)}>
          <span>aanvaard</span>
        </Tegel>
        <Tegel naam="Verwacht" waarde={euroRond(stand.verwacht)}>
          <span>
            {stand.afwijking === null
              ? stand.toegekend === null
                ? "volgens de raming"
                : ""
              : Math.round(stand.afwijking) === 0
                ? "zoals geraamd"
                : `${meerprijsTekst(stand.afwijking)} tegenover de raming`}
          </span>
        </Tegel>
        <Tegel naam="Gefactureerd" waarde={euroRond(stand.gefactureerd)}>
          <span>{stand.open > 0 ? `${euroRond(stand.open)} nog te betalen` : `nog ${euroRond(stand.nogTeFactureren)} te komen`}</span>
        </Tegel>
      </Tegels>

      <Paneel titel="Offertes">
        {offertes.length === 0 ? (
          <Leeg>Nog geen offertes. Zet ze hieronder erbij, met de PDF.</Leeg>
        ) : (
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Van</Kopcel>
                <Kopcel getal>Bedrag</Kopcel>
                <Kopcel>Datum</Kopcel>
                <Kopcel>PDF</Kopcel>
                <Kopcel>Stand</Kopcel>
                <Kopcel />
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {offertes.map((offerte) => {
                const vergeleken = vergelijking.get(offerte.id);
                const verlopen = offerte.geldig_tot !== null && offerte.geldig_tot < nu && offerte.status !== "gekozen";
                return (
                  <Rij key={offerte.id}>
                    <Cel>
                      {partijnaam(offerte.partij_id) ?? "Onbekend"}
                      {offerte.omschrijving ? <div className={zacht}>{offerte.omschrijving}</div> : null}
                    </Cel>
                    <Cel getal>
                      {euroBedrag(offerte.bedrag)}
                      {vergeleken && offertes.length > 1 ? (
                        <div className={zacht}>
                          {vergeleken.tovGoedkoopste === 0 ? "de goedkoopste" : `${meerprijsTekst(vergeleken.tovGoedkoopste)} duurder`}
                        </div>
                      ) : null}
                      {vergeleken?.tovRaming !== null && vergeleken?.tovRaming !== undefined ? (
                        <div className={zacht}>
                          {vergeleken.tovRaming === 0
                            ? "zoals geraamd"
                            : `${Math.abs(vergeleken.tovRaming).toLocaleString("nl-BE")} % ${vergeleken.tovRaming > 0 ? "boven" : "onder"} de raming`}
                        </div>
                      ) : null}
                    </Cel>
                    <Cel>
                      {offerte.datum ? korteDatum(offerte.datum, nu) : "—"}
                      {offerte.geldig_tot ? (
                        <div className={zacht}>
                          {verlopen ? <Vlag soort="fout">verlopen</Vlag> : `geldig tot ${korteDatum(offerte.geldig_tot, nu)}`}
                        </div>
                      ) : null}
                    </Cel>
                    <Cel>
                      <Pdflink huisId={huis.id} bestandId={offerte.bestand_id} />
                    </Cel>
                    <Cel>
                      {offerte.status === "gekozen" ? (
                        <Vlag soort="goed">gekozen</Vlag>
                      ) : offerte.status === "afgewezen" ? (
                        <span className={zacht}>afgewezen</span>
                      ) : (
                        <span className={zacht}>ontvangen</span>
                      )}
                    </Cel>
                    <Cel>
                      <form action={kiesOfferteActie.bind(null, huis.id)} className="flex items-center justify-end gap-2">
                        <input type="hidden" name="id" value={offerte.id} />
                        {offerte.status === "gekozen" ? (
                          <Bevestigknop vraag="Deze offerte niet meer kiezen?" variant="outline" size="sm">
                            Niet meer kiezen
                          </Bevestigknop>
                        ) : (
                          <Button type="submit" size="sm">
                            Kiezen
                          </Button>
                        )}
                        <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={`${pagina}?offerte=${offerte.id}#offerte`}>
                          Wijzigen
                        </Link>
                      </form>
                    </Cel>
                  </Rij>
                );
              })}
            </Tabelromp>
          </Tabel>
        )}
        {offertes.length > 0 ? (
          <Hulp className="mt-3">
            Kies je een offerte, dan worden de andere afgewezen en komt het in het{" "}
            <Link href={huispad(huis.id, "/beslissingen")} className={tekstlink}>
              beslissingslog
            </Link>
            .
          </Hulp>
        ) : null}
      </Paneel>

      {teWijzigen ? (
        <Paneel titel={`Offerte van ${partijnaam(teWijzigen.partij_id) ?? euroBedrag(teWijzigen.bedrag)}`} id="offerte">
          <form action={wijzigOfferteActie.bind(null, huis.id)} className="flex flex-col gap-3">
            <input type="hidden" name="id" value={teWijzigen.id} />
            <Offertevelden huisId={huis.id} offerte={teWijzigen} partijen={partijen} voorvoegsel="wijzig" />
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
              <Bevestigknop vraag="Deze offerte verwijderen, met haar PDF?" formAction={verwijderOfferteActie.bind(null, huis.id)}>
                Verwijderen
              </Bevestigknop>
              <Link className={buttonVariants({ variant: "outline" })} href={pagina}>
                Sluiten
              </Link>
            </Knoppenrij>
          </form>
          <form action={zetDocumentActie.bind(null, huis.id)} className="mt-4 flex flex-col gap-2 border-t pt-4">
            <input type="hidden" name="soort" value="offerte" />
            <input type="hidden" name="id" value={teWijzigen.id} />
            <input type="hidden" name="terug" value={pagina} />
            <Documentveld
              huisId={huis.id}
              id="wijzig-pdf"
              label={teWijzigen.bestand_id ? "Een andere PDF" : "PDF van de offerte"}
            />
            <Button type="submit" variant="outline" className="self-start">
              PDF bewaren
            </Button>
          </form>
        </Paneel>
      ) : null}

      <Paneel titel="Offerte toevoegen">
        <form action={voegOfferteToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <input type="hidden" name="post_id" value={post.id} />
          <Offertevelden huisId={huis.id} partijen={partijen} voorvoegsel="nieuw" metDocument />
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>

      <Paneel titel="Meer- en minwerken">
        {meerwerken.length === 0 ? (
          <Hulp>Nog geen. Een meer- of minwerk telt pas mee als het aanvaard is.</Hulp>
        ) : (
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Datum</Kopcel>
                <Kopcel>Wat</Kopcel>
                <Kopcel getal>Bedrag</Kopcel>
                <Kopcel>Stand</Kopcel>
                <Kopcel />
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {meerwerken.map((meerwerk) => (
                <Rij key={meerwerk.id}>
                  <Cel>{korteDatum(meerwerk.datum, nu)}</Cel>
                  <Cel loopt>{meerwerk.omschrijving}</Cel>
                  <Cel getal>{meerprijsTekst(meerwerk.bedrag)}</Cel>
                  <Cel>
                    {meerwerk.status === "geweigerd" ? (
                      <span className={zacht}>{MEERWERKSTATUS[meerwerk.status]}</span>
                    ) : (
                      <Vlag soort={meerwerk.status === "aanvaard" ? "goed" : "let-op"}>{MEERWERKSTATUS[meerwerk.status]}</Vlag>
                    )}
                  </Cel>
                  <Cel>
                    <form action={zetMeerwerkActie.bind(null, huis.id)} className="flex items-center justify-end gap-2">
                      {/* Niet "id": een veld met die naam overschaduwt form.id, en dan
                          stuurt React de waarde van de aangeklikte knop niet mee. */}
                      <input type="hidden" name="meerwerk_id" value={meerwerk.id} />
                      <input type="hidden" name="post_id" value={post.id} />
                      {meerwerk.status === "voorgesteld" ? (
                        <>
                          <Button type="submit" name="status" value="aanvaard" size="sm">
                            Aanvaarden
                          </Button>
                          <Button type="submit" name="status" value="geweigerd" variant="outline" size="sm">
                            Weigeren
                          </Button>
                        </>
                      ) : (
                        <Button type="submit" name="status" value="voorgesteld" variant="outline" size="sm">
                          Terug naar voorgesteld
                        </Button>
                      )}
                      <Button
                        type="submit"
                        name="status"
                        value="weg"
                        variant="outline"
                        size="icon-sm"
                        formNoValidate
                        title="Verwijderen"
                        aria-label={`${meerwerk.omschrijving} verwijderen`}
                      >
                        ✕
                      </Button>
                    </form>
                  </Cel>
                </Rij>
              ))}
            </Tabelromp>
          </Tabel>
        )}
        <form action={voegMeerwerkToeActie.bind(null, huis.id)} className="mt-4 flex flex-col gap-3 border-t pt-4">
          <input type="hidden" name="post_id" value={post.id} />
          <Veldenrij kolommen={4}>
            <Veld naam="Wat" voor="meerwerk-omschrijving">
              <Input id="meerwerk-omschrijving" name="omschrijving" required placeholder="Extra stopcontacten in de garage" />
            </Veld>
            <Veld naam="Bedrag (€, incl. btw)" voor="meerwerk-bedrag">
              <Input id="meerwerk-bedrag" name="bedrag" inputMode="decimal" required placeholder="450" />
            </Veld>
            <Veld naam="Soort" voor="meerwerk-soort">
              <NativeSelect id="meerwerk-soort" name="soort" defaultValue="meer">
                <NativeSelectOption value="meer">meerwerk (duurder)</NativeSelectOption>
                <NativeSelectOption value="min">minwerk (goedkoper)</NativeSelectOption>
              </NativeSelect>
            </Veld>
            <Veld naam="Datum" voor="meerwerk-datum">
              <Input id="meerwerk-datum" name="datum" type="date" defaultValue={nu} />
            </Veld>
          </Veldenrij>
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>

      <Paneel titel="Facturen">
        {facturen.length === 0 ? (
          <Hulp>Nog geen facturen voor deze post.</Hulp>
        ) : (
          <Tabel>
            <Tabelkop>
              <Rij>
                <Kopcel>Datum</Kopcel>
                <Kopcel>Factuur</Kopcel>
                <Kopcel getal>Bedrag</Kopcel>
                <Kopcel>Vervalt</Kopcel>
                <Kopcel>PDF</Kopcel>
                <Kopcel />
              </Rij>
            </Tabelkop>
            <Tabelromp>
              {facturen.map((factuur) => (
                <Rij key={factuur.id}>
                  <Cel>{korteDatum(factuur.factuurdatum, nu)}</Cel>
                  <Cel>
                    {factuur.nummer ?? "—"}
                    {factuur.omschrijving ? <div className={zacht}>{factuur.omschrijving}</div> : null}
                  </Cel>
                  <Cel getal>{euroBedrag(factuur.bedrag)}</Cel>
                  <Cel>
                    {factuur.bedrag > 0 ? `${korteDatum(vervaldagVan(factuur), nu)} ` : null}
                    <Factuurlabel factuur={factuur} vandaag={nu} />
                  </Cel>
                  <Cel>
                    <Pdflink huisId={huis.id} bestandId={factuur.bestand_id} />
                  </Cel>
                  <Cel>
                    <form action={betaalActie.bind(null, huis.id)} className="flex items-center justify-end gap-2">
                      <input type="hidden" name="id" value={factuur.id} />
                      <input type="hidden" name="terug" value={pagina} />
                      <Button type="submit" size="sm" variant={factuur.betaald_op ? "outline" : "default"}>
                        {factuur.betaald_op ? "Toch niet betaald" : factuur.bedrag < 0 ? "Verrekend" : "Betaald"}
                      </Button>
                      <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={huispad(huis.id, `/geld/facturen?factuur=${factuur.id}#factuur`)}>
                        Wijzigen
                      </Link>
                    </form>
                  </Cel>
                </Rij>
              ))}
            </Tabelromp>
          </Tabel>
        )}
      </Paneel>

      <Paneel titel="Factuur toevoegen">
        <form action={voegFactuurToeActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <input type="hidden" name="terug" value={pagina} />
          <Factuurvelden
            huisId={huis.id}
            posten={[post]}
            partijen={partijen}
            vennootschappen={vennootschappen}
            voorvoegsel="factuur"
            vastePost={{ ...post, partij_id: post.partij_id ?? stand.gekozen?.partij_id ?? null }}
          />
          <Hulp>Zonder vervaldag rekent de app 30 dagen na de factuurdatum.</Hulp>
          <Button type="submit" className="self-start">
            Toevoegen
          </Button>
        </form>
      </Paneel>

      <Paneel titel="Post">
        <Uitklap titel="Naam, categorie, raming en taak wijzigen">
          <form action={wijzigPostActie.bind(null, huis.id)} className="flex flex-col gap-3">
            <input type="hidden" name="id" value={post.id} />
            <Postvelden post={post} partijen={partijen} planning={planning} voorvoegsel="post" />
            <Knoppenrij>
              <Button type="submit">Bewaren</Button>
              <Bevestigknop
                vraag={`${post.naam} verwijderen, met de offertes en meerwerken?`}
                formAction={verwijderPostActie.bind(null, huis.id)}
              >
                Post verwijderen
              </Bevestigknop>
            </Knoppenrij>
          </form>
        </Uitklap>
      </Paneel>
    </Pagina>
  );
}
