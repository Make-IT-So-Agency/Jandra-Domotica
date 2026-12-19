import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowLeft, ExternalLink, Lock, Sparkles, Undo2, X } from "lucide-react";

import { GeenToegang } from "@/components/geen-toegang";
import { Melding } from "@/components/jandra/melding";
import { Feiten, Paginakop, Paneel, Veld, Veldrij } from "@/components/jandra/paneel";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { veldenVan, veldenVoor } from "@/lib/gezin/aanpassen";
import { dagTekst, vandaag } from "@/lib/gezin/afspraak";
import {
  GEHEUGEN,
  HERHALINGEN,
  HERHALINGNAMEN,
  KAARTSOORTNAMEN,
  KANAALNAMEN,
  VERTROUWENNAMEN,
  ZEKERHEIDNAMEN,
  dagVoluit,
  draagtTekst,
  leesExtra,
  linkregels,
  leesLinks,
  linksVan,
  zonderLinks,
  isVoorbij,
  magZichtbaarheidKiezen,
  ondertitel,
  wanneerTekst,
} from "@/lib/gezin/geheugen";
import { fotosVan } from "@/lib/gezin/bijlagen-opslag";
import { bronVan, dingenVanKaart, vorigeVersies, zoekKaart } from "@/lib/gezin/geheugen-opslag";
import { lijstPersonen, lijstTaken } from "@/lib/gezin/opslag";
import { gezinslid } from "@/lib/toegang";

import { pasVeldAanActie, verbeterInTaalActie, zetTerugActie } from "../../../kaart-acties";
import { koppelDingActie, ontkoppelDingActie, verbeterKaartActie, wisFotoActie, wisKaartActie, zetZichtbaarActie } from "../../acties";
import { Kaartvelden } from "../../kaartvelden";
import { leesHub } from "@/lib/gezin/assistent-opslag";
import { cn } from "@/lib/utils";

import { Dragerknop } from "../../../dragerknop";
import { hubwerkTekst, leesHubwerk } from "@/lib/gezin/hubwerk";
import { hernoem, noem } from "@/lib/gezin/assistent";

export const dynamic = "force-dynamic";
// "Klopt er iets niet?" wacht op het antwoord van de AI-dienst.
export const maxDuration = 120;
export const metadata: Metadata = { title: "Kaart" };

function moment(tijd: string): string {
  return new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long", timeStyle: "short" }).format(new Date(tijd));
}

export default async function Kaartpagina({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const hub = await leesHub();
  const [{ id }, { melding, soort }] = await Promise.all([params, searchParams]);
  const lid = await gezinslid();
  if (!lid) return <GeenToegang wat="Gezin" voor="de gezinsleden" />;

  const kaart = await zoekKaart(lid.persoon.id, id);
  if (!kaart) notFound();

  const [personen, taken, bron, dingen, versies] = await Promise.all([
    lijstPersonen(),
    lijstTaken(),
    bronVan(lid.persoon.id, kaart),
    dingenVanKaart(lid.persoon.id, kaart.id),
    vorigeVersies(lid.persoon.id, kaart),
  ]);
  if (!bron) notFound();

  // De foto's hangen aan de bron waarmee ze binnenkwamen; na een verbetering is dat die van een vorige versie.
  const fotos = await fotosVan(lid.persoon.id, [...new Set([kaart.bron_id, ...versies.map((versie) => versie.bron_id)])]);

  const dag = vandaag();
  const taak = taken.find((kandidaat) => kandidaat.id === kaart.taak_id);
  const prive = bron.zichtbaar === "eigenaar";
  const vanWie = personen.find((persoon) => persoon.id === bron.van_persoon_id)?.naam ?? bron.afzender ?? "onbekend";
  const extra = leesExtra(kaart.kenmerken, personen);
  const velden = veldenVoor(kaart.soort);
  const volwassenen = personen.filter((persoon) => persoon.soort === "volwassene");
  const nu = veldenVan(kaart, dingen.map((ding) => ding.naam), personen);
  const hubwerk = kaart.draagt_soort === "hub" ? leesHubwerk(kaart.kenmerken) : null;
  // Elke link apart en aan te tikken; in de uitleg zelf staat het adres dan niet nog eens.
  const links = linksVan(kaart);
  const uitleg = links.length > 0 ? zonderLinks(kaart.tekst ?? "") : kaart.tekst;
  const feiten: [string, string][] = [
    ["Wat", KAARTSOORTNAMEN[kaart.soort]],
    ["Wanneer", wanneerTekst(kaart)],
    ["Taak", taak?.naam ?? ""],
    ["Draagt", hubwerk ? `${hub.De}: ${hubwerkTekst(hubwerk, personen)}${hubwerk.staat === "klaar" ? " (afgewerkt)" : ""}` : draagtTekst(kaart, personen)],
    ["Rijdt", personen.find((persoon) => persoon.id === extra.rijdt)?.naam ?? ""],
    ["Mee", extra.mee.join(", ")],
    ["Vervalt op", kaart.vervalt_op ? dagVoluit(kaart.vervalt_op) : ""],
    ["Zekerheid", ZEKERHEIDNAMEN[kaart.zekerheid]],
    ["Geldig", `vanaf ${dagTekst(kaart.geldig_van)}${kaart.geldig_tot ? ` tot en met ${dagTekst(kaart.geldig_tot)}` : ""}`],
  ];

  const keuzeknoppen = (veld: "draagt" | "rijdt", keuzes: { waarde: string; naam: string }[], gekozen: string) => (
    <div className="flex flex-wrap gap-1.5">
      {keuzes.map((keuze) => (
        <form action={pasVeldAanActie} key={keuze.waarde || "niemand"}>
          <input type="hidden" name="kaart" value={kaart.id} />
          <input type="hidden" name="veld" value={veld} />
          <input type="hidden" name={veld} value={keuze.waarde} />
          <Button type="submit" size="sm" variant={gekozen === keuze.waarde ? "default" : "outline"} aria-pressed={gekozen === keuze.waarde} className="rounded-full px-3.5">
            {keuze.naam}
          </Button>
        </form>
      ))}
    </div>
  );
  const bewaar = (
    <Button type="submit" variant="outline" size="sm">
      Bewaren
    </Button>
  );
  const hulp = "text-sm text-muted-foreground";

  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop
        terug={
          <Link href={GEHEUGEN} className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Geheugen
          </Link>
        }
        titel={kaart.titel}
        onder={
          <>
            {prive ? (
              <Badge variant="outline" className="border-let-op/40 bg-let-op-zacht text-let-op">
                <Lock aria-hidden="true" />
                enkel voor jou
              </Badge>
            ) : null}
            <span>{ondertitel(kaart, personen, dag, hub.De)}</span>
          </>
        }
      />

      {melding ? <Melding soort={soort === "fout" ? "fout" : "goed"}>{noem(melding, hub)}</Melding> : null}

      {kaart.opgevolgd_door ? (
        <Melding soort="let-op">
          Zo was het vroeger.{" "}
          <Link href={`${GEHEUGEN}/kaart/${kaart.opgevolgd_door}`} className="font-semibold underline underline-offset-2">
            Bekijk hoe het nu is
          </Link>
          .
        </Melding>
      ) : null}

      {!kaart.opgevolgd_door ? (
        <>
          <Paneel
            titel="Aanpassen"
            id="aanpassen"
            actie={
              versies.length > 0 ? (
                <form action={zetTerugActie}>
                  <input type="hidden" name="kaart" value={kaart.id} />
                  <Button type="submit" variant="ghost" size="sm" title="Laatste aanpassing niet goed? Zet terug zoals het was">
                    <Undo2 aria-hidden="true" />
                    Zet terug
                  </Button>
                </form>
              ) : null
            }
          >
            <div className="divide-y">
              {velden.includes("draagt") ? (
                <Veldrij naam="Wie draagt het">{keuzeknoppen("draagt", [...volwassenen.map((persoon) => ({ waarde: persoon.id, naam: persoon.naam })), { waarde: "samen", naam: "Samen" }, { waarde: "", naam: "Niemand" }], nu.draagt)}
                  <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                    <Dragerknop kaart={kaart} personen={personen} naar="kaart" hubnaam={hub.De} />
                    <span>Of geef het aan {hub.de}: herinneren, opvolgen of uitzoeken.</span>
                  </div>
                </Veldrij>
              ) : null}
              {velden.includes("wanneer") ? (
                <form action={pasVeldAanActie}>
                  <input type="hidden" name="kaart" value={kaart.id} />
                  <input type="hidden" name="veld" value="wanneer" />
                  <Veldrij naam="Wanneer" voor="pas-wanneer">
                    <Input id="pas-wanneer" name="wanneer" type="date" defaultValue={nu.wanneer} className="w-auto" />
                    <Input name="tijdstip" type="time" defaultValue={nu.tijdstip} aria-label="Uur" className="w-auto" />
                    {bewaar}
                  </Veldrij>
                </form>
              ) : null}
              {velden.includes("herhaling") ? (
                <form action={pasVeldAanActie}>
                  <input type="hidden" name="kaart" value={kaart.id} />
                  <input type="hidden" name="veld" value="herhaling" />
                  <Veldrij naam="Komt terug" voor="pas-herhaling">
                    <NativeSelect id="pas-herhaling" name="herhaling" defaultValue={nu.herhaling} className="w-auto">
                      <NativeSelectOption value="">niet</NativeSelectOption>
                      {HERHALINGEN.map((herhaling) => (
                        <NativeSelectOption key={herhaling} value={herhaling}>
                          {HERHALINGNAMEN[herhaling]}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                    {bewaar}
                  </Veldrij>
                </form>
              ) : null}
              {velden.includes("rijdt") ? <Veldrij naam="Wie rijdt">{keuzeknoppen("rijdt", [...volwassenen.map((persoon) => ({ waarde: persoon.id, naam: persoon.naam })), { waarde: "", naam: "Niemand" }], nu.rijdt)}</Veldrij> : null}
              {velden.includes("mee") ? (
                <form action={pasVeldAanActie}>
                  <input type="hidden" name="kaart" value={kaart.id} />
                  <input type="hidden" name="veld" value="mee" />
                  <Veldrij naam="Wat mee moet" voor="pas-mee">
                    <Input id="pas-mee" name="mee" defaultValue={nu.mee} placeholder="zwemzak, handdoek" className="min-w-40 flex-1" />
                    {bewaar}
                  </Veldrij>
                </form>
              ) : null}
              <form action={pasVeldAanActie}>
                <input type="hidden" name="kaart" value={kaart.id} />
                <input type="hidden" name="veld" value="titel" />
                <Veldrij naam="Titel" voor="pas-titel">
                  <Input id="pas-titel" name="titel" required maxLength={200} defaultValue={kaart.titel} className="min-w-40 flex-1" />
                  {bewaar}
                </Veldrij>
              </form>
              <form action={pasVeldAanActie}>
                <input type="hidden" name="kaart" value={kaart.id} />
                <input type="hidden" name="veld" value="tekst" />
                <Veldrij naam="Uitleg" voor="pas-tekst">
                  <Textarea id="pas-tekst" name="tekst" maxLength={4000} defaultValue={kaart.tekst} rows={2} className="min-w-40 flex-1" />
                  {bewaar}
                </Veldrij>
              </form>
              <form action={pasVeldAanActie}>
                <input type="hidden" name="kaart" value={kaart.id} />
                <input type="hidden" name="veld" value="links" />
                <Veldrij naam="Links" voor="pas-links">
                  <Textarea id="pas-links" name="links" maxLength={5000} defaultValue={linkregels(leesLinks(kaart.kenmerken))} rows={2} placeholder="https://… (één link per regel)" className="min-w-40 flex-1 [overflow-wrap:anywhere]" />
                  {bewaar}
                </Veldrij>
              </form>
            </div>
          </Paneel>

          <Paneel titel="Klopt er iets niet?" id="kloptniet" uitleg={<>Zeg het in je eigen woorden. {hub.De} past de kaart aan en toont wat er wijzigde; je kan het daarna terugzetten.</>}>
            <form action={verbeterInTaalActie} className="flex flex-col gap-3">
              <input type="hidden" name="kaart" value={kaart.id} />
              <label htmlFor="klopt-zin" className="sr-only">
                Wat klopt er niet
              </label>
              <Textarea id="klopt-zin" name="zin" required maxLength={1000} rows={2} placeholder="Het is woensdag, niet dinsdag" />
              <Button type="submit" className="self-start">
                <Sparkles aria-hidden="true" />
                Laat {hub.de} het aanpassen
              </Button>
            </form>
          </Paneel>
        </>
      ) : null}

      <Paneel>
        <div className="flex flex-col gap-3">
          <Feiten rijen={feiten.filter(([, waarde]) => waarde)} />
          {uitleg ? <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{uitleg}</p> : null}
          {links.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {links.map((link) => (
                <a key={link.url} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-w-full")} href={link.url} target="_blank" rel="noopener noreferrer" title={link.url}>
                  <ExternalLink aria-hidden="true" />
                  <span className="truncate">{link.tekst}</span>
                </a>
              ))}
            </div>
          ) : null}
        </div>
      </Paneel>

      <details className="group/meer flex flex-col">
        <summary className="cursor-pointer rounded-lg px-1 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground">Meer: de bron, waarover het gaat, hoe het vroeger was, wissen</summary>
        <div className="mt-2 flex flex-col gap-4">
          <Paneel titel="Bron" id="bron">
            <div className="flex flex-col gap-3">
              {kaart.citaat ? <blockquote className="border-l-2 pl-3 text-sm italic">{hernoem(kaart.citaat, hub)}</blockquote> : null}
              <p className={hulp}>
                {vanWie}, {KANAALNAMEN[bron.kanaal]} op {moment(bron.created_at)} · {VERTROUWENNAMEN[bron.vertrouwen]}
                {bron.soort === "verbetering" ? " · een verbetering" : ""}
              </p>
              {bron.tekst && bron.tekst !== kaart.citaat ? (
                <details>
                  <summary className="cursor-pointer text-sm font-semibold">De volledige bron</summary>
                  <p className="mt-2 text-sm whitespace-pre-wrap">{hernoem(bron.tekst, hub)}</p>
                </details>
              ) : null}
              {fotos.length > 0 ? (
                <ul className="flex flex-wrap gap-3" aria-label="Foto's bij de bron">
                  {fotos.map((foto, index) => (
                    <li key={foto.bijlage.id} className="flex flex-col items-start gap-1.5">
                      <a href={foto.url} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element -- een link naar de privé-opslag die na tien minuten vervalt */}
                        <img src={foto.url} alt={`Foto ${index + 1} bij deze bron`} loading="lazy" className="max-h-64 rounded-lg border object-cover" />
                      </a>
                      {foto.eigen ? (
                        <form action={wisFotoActie}>
                          <input type="hidden" name="id" value={kaart.id} />
                          <input type="hidden" name="foto" value={foto.bijlage.id} />
                          <Button type="submit" variant="ghost" size="sm" aria-label={`Foto ${index + 1} wissen`}>
                            Foto wissen
                          </Button>
                        </form>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {magZichtbaarheidKiezen(bron, lid.persoon.id) ? (
                <form action={zetZichtbaarActie} className="flex flex-wrap items-center gap-3 border-t pt-3">
                  <input type="hidden" name="id" value={kaart.id} />
                  <input type="hidden" name="prive" value={prive ? "nee" : "ja"} />
                  <Button type="submit" variant="outline" size="sm">
                    {prive ? "Delen met het gezin" : "Enkel voor mij"}
                  </Button>
                  <span className="min-w-48 flex-1 text-xs text-muted-foreground">
                    {prive ? "Nu ziet enkel jij dit, ook bij zoeken." : `Dan ziet de ander dit niet meer: niet hier, niet bij zoeken, niet in een antwoord van ${hub.de}.`}
                  </span>
                </form>
              ) : null}
            </div>
          </Paneel>

          <Paneel titel="Gaat over" id="gaatover">
            <div className="flex flex-col gap-3">
              {dingen.length === 0 ? <p className={hulp}>Nog aan geen enkel ding gekoppeld.</p> : null}
              <ul className="flex flex-wrap gap-1.5">
                {dingen.map((ding) => (
                  <li key={ding.id} className="inline-flex h-8 items-center gap-0.5 rounded-full border bg-vlak pr-1 pl-3 text-sm">
                    <Link href={`${GEHEUGEN}/ding/${ding.id}`} className="font-semibold underline-offset-4 hover:underline">
                      {ding.naam}
                    </Link>
                    <form action={ontkoppelDingActie} className="flex">
                      <input type="hidden" name="id" value={kaart.id} />
                      <input type="hidden" name="ding" value={ding.id} />
                      <Button type="submit" variant="ghost" size="icon-xs" className="rounded-full" aria-label={`${ding.naam} loskoppelen`}>
                        <X aria-hidden="true" />
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
              <form action={koppelDingActie} className="flex flex-wrap gap-2">
                <input type="hidden" name="id" value={kaart.id} />
                <Input name="naam" maxLength={80} placeholder="Naam van een ding" aria-label="Naam van een ding" required className="min-w-40 flex-1" />
                <Button type="submit" variant="outline">
                  Koppelen
                </Button>
              </form>
            </div>
          </Paneel>

          {!kaart.opgevolgd_door ? (
            <Paneel titel="Alles tegelijk aanpassen" id="allestegelijk" uitleg="Voor als je veel tegelijk wil wijzigen. Je uitleg blijft bewaard, en de kaart van nu ook.">
              <form action={verbeterKaartActie} className="flex flex-col gap-3">
                <input type="hidden" name="id" value={kaart.id} />
                <Veld naam="Waarom pas je dit aan" voor="beter-zin">
                  <Textarea id="beter-zin" name="zin" required maxLength={4000} placeholder="Het is woensdag, niet dinsdag" />
                </Veld>
                <Veld naam="Titel" voor="beter-titel">
                  <Input id="beter-titel" name="titel" required maxLength={200} defaultValue={kaart.titel} />
                </Veld>
                <Veld naam="Meer uitleg" voor="beter-tekst">
                  <Textarea id="beter-tekst" name="tekst" maxLength={4000} defaultValue={kaart.tekst} />
                </Veld>
                <Kaartvelden voor="beter" hubnaam={hub.De} kaart={kaart} dingen={dingen.map((ding) => ding.naam).join(", ")} personen={personen} taken={taken} />
                <Button type="submit" className="self-start">
                  Bewaren
                </Button>
              </form>
            </Paneel>
          ) : null}

          {versies.length > 0 ? (
            <Paneel titel="Hoe het vroeger was" id="vroeger">
              <ul className="divide-y">
                {versies.map((versie) => (
                  <li key={versie.id} className="py-2.5 first:pt-0 last:pb-0">
                    <Link href={`${GEHEUGEN}/kaart/${versie.id}`} className="group/versie flex flex-col">
                      <strong className="font-heading text-sm font-semibold underline-offset-4 group-hover/versie:underline">{versie.titel}</strong>
                      <span className="text-xs text-muted-foreground">
                        {dagTekst(versie.geldig_van)}
                        {versie.geldig_tot ? ` tot en met ${dagTekst(versie.geldig_tot)}` : ""} · {isVoorbij(versie, dag) ? "vervangen" : "geldt"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Paneel>
          ) : null}

          <Paneel titel="Wissen" id="wissen" uitleg="Wissen is echt weg: deze kaart, al haar versies, en de bron met haar foto's als er geen andere kaart meer aan hangt. Dat kan je niet terugdraaien.">
            <form action={wisKaartActie} className="flex flex-wrap items-center gap-4">
              <input type="hidden" name="id" value={kaart.id} />
              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="zeker" value="ja" required className="size-4.5 accent-(--fout)" />
                Ik weet het zeker
              </label>
              <Button type="submit" variant="destructive">
                Wissen
              </Button>
            </form>
          </Paneel>
        </div>
      </details>
    </div>
  );
}
