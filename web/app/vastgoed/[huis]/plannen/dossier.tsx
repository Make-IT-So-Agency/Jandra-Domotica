"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Melding } from "@/components/jandra/melding";
import { Hulp, Knoppenrij, Paneel, Veld, Veldenrij } from "@/components/jandra/paneel";
import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { controleerUpload } from "@/lib/bouw/bestanden";
import { controleerAanvraag, koppelBladen, type Bestaandplan, type Dossierblad } from "@/lib/bouw/dossierregels";
import { getal, sleutelVan } from "@/lib/bouw/invoer";
import { stelDossierVoor, verdiepingenUit, type Bladvoorstel } from "@/lib/bouw/omzetting/dossier";
import { leesBladteksten } from "@/lib/bouw/omzetting/lezen";
import { huispad } from "@/lib/bouw/paden";
import { bewaarPdfBytes, openPdf, pdfFout } from "@/lib/bouw/pdf";
import { PLANNAMEN, SOORTEN_PLAN, hoortBijVerdieping, isSoortPlan } from "@/lib/bouw/types";
import { volgendLabel } from "@/lib/bouw/weergave";
import { zetOp } from "@/lib/bouw/zet-op";

import { leesDossierInActie, leesInzendingInActie, vraagDossierUploadAan, vraagInzendingUrl } from "./acties";

/** Een veld in een cel van de tabel: breed genoeg om in te typen, ook als de tabel smal wordt. */
const CELVELD = "min-w-[8em]";

export interface Bestaand {
  plannen: Bestaandplan[];
  gebouwen: string[];
  verdiepingen: { gebouw: string; naam: string }[];
}

/** Een dossier dat een partij via haar link instuurde: het staat al in de opslag. */
export interface Ingestuurd {
  id: number;
  naam: string;
  door: string;
}

/** Waar de PDF vandaan komt: een bestand op dit toestel, of een inzending. */
interface Bron {
  naam: string;
  type: string;
  grootte: number;
  bestand?: File;
}

type Fase =
  | { soort: "kiezen" }
  | { soort: "lezen"; tekst: string }
  | { soort: "nakijken" }
  | { soort: "bezig"; tekst: string; voortgang?: number };

interface Rij extends Bladvoorstel {
  mee: boolean;
}

type Hoogtes = { vloerpeil: string; plafondhoogte: string; verdiepingshoogte: string };

const komma = (waarde: number | null) => (waarde === null ? "" : String(waarde).replace(".", ","));
const verdiepingsleutel = (gebouw: string, naam: string) => `${sleutelVan(gebouw)}|${sleutelVan(naam)}`;

/** De bladen zoals ze naar de server gaan: enkel wat aangevinkt is, netjes ingevuld. */
function alsDossierbladen(rijen: Rij[]): Dossierblad[] {
  return rijen
    .filter((rij) => rij.mee)
    .map((rij) => ({
      pagina: rij.pagina,
      titel: rij.titel.trim(),
      soort: rij.soort,
      gebouw: rij.gebouw?.trim() || null,
      verdieping: hoortBijVerdieping(rij.soort) && rij.gebouw?.trim() ? rij.verdieping?.trim() || null : null,
      bladcode: rij.bladcode,
    }));
}

/**
 * Een dossier inlezen: één PDF met alle bladen. De browser leest eerst de
 * teksten van elk blad (pdf.js, nog vóór het opladen) en stelt per blad een
 * plan voor. Jan en Sandra kijken dat na; pas dan gaat de PDF naar de
 * privé-opslag en worden de plannen, versies en verdiepingen aangemaakt.
 */
export default function Dossier({ huisId, bestaand, inzending }: { huisId: number; bestaand: Bestaand; inzending?: Ingestuurd }) {
  const router = useRouter();
  const [fase, setFase] = useState<Fase>({ soort: "kiezen" });
  const [fout, setFout] = useState<string | null>(null);
  const [bron, setBron] = useState<Bron | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [rijen, setRijen] = useState<Rij[]>([]);
  const [hoogtes, setHoogtes] = useState<Record<string, Partial<Hoogtes>>>({});
  const [label, setLabel] = useState("v1");
  const [datum, setDatum] = useState("");
  const bezig = fase.soort === "lezen" || fase.soort === "bezig";

  const bladen = useMemo(() => alsDossierbladen(rijen), [rijen]);
  const koppeling = useMemo(() => koppelBladen({ label: label.trim(), bladen }, bestaand.plannen), [label, bladen, bestaand]);
  const verdiepingen = useMemo(
    () =>
      verdiepingenUit(
        rijen
          .filter((rij) => rij.mee && rij.gebouw?.trim())
          .map((rij) => ({ ...rij, gebouw: rij.gebouw!.trim(), verdieping: rij.verdieping?.trim() || null })),
      ),
    [rijen],
  );

  async function lees(gekozen: File) {
    setFout(null);
    const controle = controleerUpload({ naam: gekozen.name, type: gekozen.type, grootte: gekozen.size }, "plan");
    if (!controle.ok) return setFout(controle.melding);

    setFase({ soort: "lezen", tekst: "De PDF openen…" });
    const inhoud = new Uint8Array(await gekozen.arrayBuffer());
    await leesInhoud(inhoud, { naam: gekozen.name, type: gekozen.type, grootte: gekozen.size, bestand: gekozen });
  }

  /** Een ingestuurd dossier staat al in de opslag: ophalen en lezen, zonder het opnieuw op te laden. */
  async function leesInzending(ingestuurd: Ingestuurd) {
    setFout(null);
    setFase({ soort: "lezen", tekst: "Het ingestuurde dossier ophalen…" });
    try {
      const toelating = await vraagInzendingUrl(huisId, ingestuurd.id);
      if (!toelating.ok) throw new Error(toelating.melding);
      const antwoord = await fetch(toelating.data.url);
      if (!antwoord.ok) throw new Error(`Ophalen mislukt (HTTP ${antwoord.status}).`);
      const inhoud = new Uint8Array(await antwoord.arrayBuffer());
      await leesInhoud(inhoud, { naam: ingestuurd.naam, type: "application/pdf", grootte: inhoud.length });
    } catch (oorzaak) {
      setFout(oorzaak instanceof Error ? oorzaak.message : "Ophalen mislukt.");
      setFase({ soort: "kiezen" });
    }
  }

  async function leesInhoud(inhoud: Uint8Array, gelezenBron: Bron) {
    const taak = openPdf(inhoud);
    try {
      const pdf = await taak.promise;
      const gelezen = [];
      for (let pagina = 1; pagina <= pdf.numPages; pagina++) {
        setFase({ soort: "lezen", tekst: `Blad ${pagina} van ${pdf.numPages} lezen…` });
        const blad = await pdf.getPage(pagina);
        gelezen.push({ pagina, teksten: (await leesBladteksten(blad)).teksten });
        blad.cleanup();
      }
      const voorstel = stelDossierVoor(gelezen);
      const nieuweRijen = voorstel.bladen.map((blad) => ({ ...blad, mee: true }));
      const gekoppeld = koppelBladen({ label: "", bladen: alsDossierbladen(nieuweRijen) }, bestaand.plannen);
      setLabel(
        volgendLabel(
          gekoppeld.bladen.flatMap((blad) => bestaand.plannen.find((plan) => plan.id === blad.plan?.id)?.labels ?? []),
        ),
      );
      setDatum(voorstel.datum ?? "");
      setRijen(nieuweRijen);
      setHoogtes({});
      setBytes(inhoud);
      setBron(gelezenBron);
      setFase({ soort: "nakijken" });
    } catch (oorzaak) {
      setFout(pdfFout(oorzaak));
      setFase({ soort: "kiezen" });
    } finally {
      void taak.destroy();
    }
  }

  function wijzig(pagina: number, velden: Partial<Rij>) {
    setRijen((huidig) => huidig.map((rij) => (rij.pagina === pagina ? { ...rij, ...velden } : rij)));
  }

  function opnieuw() {
    setFase({ soort: "kiezen" });
    setRijen([]);
    setBron(null);
    setBytes(null);
    setFout(null);
  }

  async function inlezen() {
    if (!bron || !bytes) return;
    setFout(null);

    // De verdiepingen, met wat er zelf aangepast werd.
    const lijst = [];
    for (const verdieping of verdiepingen) {
      const eigen = hoogtes[verdiepingsleutel(verdieping.gebouw, verdieping.naam)] ?? {};
      const waarde = (veld: keyof Hoogtes, standaard: number | null, wat: string) => {
        if (eigen[veld] === undefined) return standaard;
        const uitkomst = getal(eigen[veld], `${verdieping.gebouw} · ${verdieping.naam}, ${wat}`);
        if (!uitkomst.ok) throw new Error(uitkomst.melding);
        return uitkomst.waarde;
      };
      try {
        lijst.push({
          gebouw: verdieping.gebouw,
          naam: verdieping.naam,
          volgorde: verdieping.volgorde,
          vloerpeil_m: waarde("vloerpeil", verdieping.vloerpeil, "vloerpeil"),
          plafondhoogte_m: waarde("plafondhoogte", verdieping.plafondhoogte, "plafondhoogte"),
          verdiepingshoogte_m: waarde("verdiepingshoogte", verdieping.verdiepingshoogte, "verdiepingshoogte"),
        });
      } catch (oorzaak) {
        return setFout(oorzaak instanceof Error ? oorzaak.message : "Een hoogte klopt niet.");
      }
    }

    const aanvraag = controleerAanvraag({ label, datum: datum || null, bladen, verdiepingen: lijst });
    if (!aanvraag.ok) return setFout(aanvraag.melding);

    let bestandId: number;
    let uitkomst;
    if (inzending && !bron.bestand) {
      // Een inzending staat al in de opslag: enkel nog inlezen.
      setFase({ soort: "bezig", tekst: "Inlezen…" });
      uitkomst = await leesInzendingInActie(huisId, { inzendingId: inzending.id, aanvraag: aanvraag.data }).catch(() => null);
      if (!uitkomst || !uitkomst.ok) {
        setFase({ soort: "nakijken" });
        return setFout(uitkomst ? uitkomst.melding : "Geen verbinding met de app. Probeer opnieuw.");
      }
      bestandId = uitkomst.data.bestandId;
    } else {
      if (!bron.bestand) return;
      setFase({ soort: "bezig", tekst: "Voorbereiden…" });
      const toelating = await vraagDossierUploadAan(huisId, {
        aanbod: { naam: bron.naam, type: bron.type, grootte: bron.grootte },
        aanvraag: aanvraag.data,
      }).catch(() => null);
      if (!toelating || !toelating.ok) {
        setFase({ soort: "nakijken" });
        return setFout(toelating ? toelating.melding : "Geen verbinding met de app. Probeer opnieuw.");
      }

      try {
        await zetOp(toelating.data.uploadUrl, bron.bestand, toelating.data.contentType, (voortgang) =>
          setFase({ soort: "bezig", tekst: "Opladen…", voortgang }),
        );
      } catch (oorzaak) {
        setFase({ soort: "nakijken" });
        return setFout(oorzaak instanceof Error ? oorzaak.message : "Opladen mislukt.");
      }

      setFase({ soort: "bezig", tekst: "Nakijken en inlezen…" });
      uitkomst = await leesDossierInActie(huisId, { bestandId: toelating.data.bestandId, aanvraag: aanvraag.data }).catch(
        () => null,
      );
      if (!uitkomst || !uitkomst.ok) {
        setFase({ soort: "nakijken" });
        return setFout(uitkomst ? uitkomst.melding : "Geen verbinding met de app. Probeer opnieuw.");
      }
      bestandId = toelating.data.bestandId;
    }

    // De PDF staat al in de browser: de viewer hoeft hem niet nog eens op te halen.
    await bewaarPdfBytes(bestandId, bytes);
    const { plannen, nieuwePlannen, verdiepingen: nieuweVerdiepingen, gebouwen } = uitkomst.data;
    const delen = [
      `${plannen} ${plannen === 1 ? "blad" : "bladen"} ingelezen`,
      nieuwePlannen > 0 ? `${nieuwePlannen} ${nieuwePlannen === 1 ? "nieuw plan" : "nieuwe plannen"}` : null,
      nieuweVerdiepingen > 0 ? `${nieuweVerdiepingen} ${nieuweVerdiepingen === 1 ? "nieuwe verdieping" : "nieuwe verdiepingen"}` : null,
      gebouwen > 0 ? `${gebouwen} ${gebouwen === 1 ? "nieuw gebouw" : "nieuwe gebouwen"}` : null,
    ].filter(Boolean);
    opnieuw();
    router.push(huispad(huisId, `/plannen?soort=goed&melding=${encodeURIComponent(`${delen.join(", ")}.`)}`));
    router.refresh();
  }

  if ((fase.soort === "kiezen" || fase.soort === "lezen") && inzending) {
    return (
      <Paneel className="flex flex-col gap-3">
        <p className="text-sm">
          Ingestuurd door <strong>{inzending.door}</strong>: {inzending.naam}
        </p>
        <Knoppenrij>
          <Button type="button" disabled={bezig} onClick={() => void leesInzending(inzending)}>
            Lezen en voorstellen
          </Button>
          <a className={buttonVariants({ variant: "outline" })} href={huispad(huisId, "/plannen#dossier")}>
            Een andere PDF kiezen
          </a>
        </Knoppenrij>
        <Hulp>
          De app leest wat op elk blad staat en stelt per blad een plan voor, zoals bij een dossier dat je zelf kiest.
          De PDF staat al in onze privé-opslag.
        </Hulp>
        {fase.soort === "lezen" ? <Melding soort="info">{fase.tekst}</Melding> : null}
        {fout ? <Melding soort="fout">{fout}</Melding> : null}
      </Paneel>
    );
  }

  if (fase.soort === "kiezen" || fase.soort === "lezen") {
    return (
      <Paneel className="flex flex-col gap-3">
        <Veld
          naam="PDF met alle bladen"
          voor="dossier"
          uitleg={
            <>
              De app leest eerst in de browser wat op elk blad staat, en stelt per blad een plan voor. Pas als jullie
              dat nagekeken hebben, gaat de PDF naar onze privé-opslag.
            </>
          }
        >
          <Input
            id="dossier"
            type="file"
            accept="application/pdf,.pdf"
            disabled={bezig}
            onChange={(gebeurtenis) => {
              const gekozen = gebeurtenis.currentTarget.files?.[0];
              if (gekozen) void lees(gekozen);
            }}
          />
        </Veld>
        {fase.soort === "lezen" ? <Melding soort="info">{fase.tekst}</Melding> : null}
        {fout ? <Melding soort="fout">{fout}</Melding> : null}
      </Paneel>
    );
  }

  const bestaandeVerdieping = (gebouw: string, naam: string) =>
    bestaand.verdiepingen.some((v) => verdiepingsleutel(v.gebouw, v.naam) === verdiepingsleutel(gebouw, naam));
  const gebouwnamen = [...new Set([...bestaand.gebouwen, ...rijen.map((rij) => rij.gebouw ?? "").filter(Boolean)])];
  const verdiepingnamen = [...new Set([...bestaand.verdiepingen.map((v) => v.naam), ...rijen.map((r) => r.verdieping ?? "").filter(Boolean)])];

  return (
    <Paneel className="flex min-w-0 flex-col gap-3">
      <Hulp>
        {bron?.naam} · {rijen.length} {rijen.length === 1 ? "blad" : "bladen"}. Kijk na wat de app voorstelt en
        pas aan wat niet klopt.
      </Hulp>

      <datalist id="dossier-gebouwen">
        {gebouwnamen.map((naam) => (
          <option key={naam} value={naam} />
        ))}
      </datalist>
      <datalist id="dossier-verdiepingen">
        {verdiepingnamen.map((naam) => (
          <option key={naam} value={naam} />
        ))}
      </datalist>

      <Tabel>
          <Tabelkop>
            <Rij>
              <Kopcel aria-label="Meenemen" />
              <Kopcel getal>Blad</Kopcel>
              <Kopcel>Titel</Kopcel>
              <Kopcel>Soort</Kopcel>
              <Kopcel>Gebouw</Kopcel>
              <Kopcel>Verdieping</Kopcel>
              <Kopcel>Wordt</Kopcel>
            </Rij>
          </Tabelkop>
          <Tabelromp>
            {rijen.map((rij) => {
              const plan = koppeling.bladen.find((b) => b.pagina === rij.pagina)?.plan ?? null;
              return (
                <Rij key={rij.pagina} className={rij.mee ? undefined : "[&>td]:opacity-50"}>
                  <Cel className="align-middle">
                    <input
                      type="checkbox"
                      className="size-4.5 shrink-0 accent-(--accent)"
                      checked={rij.mee}
                      disabled={bezig}
                      onChange={(g) => wijzig(rij.pagina, { mee: g.currentTarget.checked })}
                      aria-label={`Blad ${rij.pagina} meenemen`}
                    />
                  </Cel>
                  <Cel getal className="align-middle">
                    {rij.pagina}
                  </Cel>
                  <Cel>
                    <Input
                      className={CELVELD}
                      value={rij.titel}
                      maxLength={120}
                      disabled={bezig || !rij.mee}
                      onChange={(g) => wijzig(rij.pagina, { titel: g.currentTarget.value })}
                      aria-label={`Titel van blad ${rij.pagina}`}
                    />
                    {rij.bladcode ? <div className="mt-0.5 text-xs text-muted-foreground">{rij.bladcode}</div> : null}
                  </Cel>
                  <Cel>
                    <NativeSelect
                      value={rij.soort}
                      disabled={bezig || !rij.mee}
                      onChange={(g) => {
                        const soort = g.currentTarget.value;
                        if (isSoortPlan(soort)) wijzig(rij.pagina, { soort });
                      }}
                      aria-label={`Soort van blad ${rij.pagina}`}
                    >
                      {SOORTEN_PLAN.map((soort) => (
                        <NativeSelectOption key={soort} value={soort}>
                          {PLANNAMEN[soort]}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Cel>
                  <Cel>
                    <Input
                      className={CELVELD}
                      value={rij.gebouw ?? ""}
                      list="dossier-gebouwen"
                      placeholder="hele project"
                      maxLength={60}
                      disabled={bezig || !rij.mee}
                      onChange={(g) => wijzig(rij.pagina, { gebouw: g.currentTarget.value || null })}
                      aria-label={`Gebouw van blad ${rij.pagina}`}
                    />
                  </Cel>
                  <Cel>
                    {hoortBijVerdieping(rij.soort) ? (
                      <Input
                        className={CELVELD}
                        value={rij.verdieping ?? ""}
                        list="dossier-verdiepingen"
                        maxLength={60}
                        disabled={bezig || !rij.mee}
                        onChange={(g) => wijzig(rij.pagina, { verdieping: g.currentTarget.value || null })}
                        aria-label={`Verdieping van blad ${rij.pagina}`}
                      />
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </Cel>
                  <Cel className="align-middle">{!rij.mee ? "overgeslagen" : plan ? `nieuwe versie van ${plan.titel}` : "nieuw plan"}</Cel>
                </Rij>
              );
            })}
          </Tabelromp>
      </Tabel>

      {verdiepingen.length > 0 ? (
        <>
          <h3 className="mt-2 font-heading text-base font-semibold">Verdiepingen</h3>
          <Hulp>
            Uit de grondplannen: het vloerpeil uit NIVO, de plafondhoogte uit PH, en de verdiepingshoogte tot het
            peil erboven. Van een verdieping die er al is, vult de app enkel aan wat nog leeg is.
          </Hulp>
          <Tabel>
              <Tabelkop>
                <Rij>
                  <Kopcel>Gebouw</Kopcel>
                  <Kopcel>Verdieping</Kopcel>
                  <Kopcel>Vloerpeil (m)</Kopcel>
                  <Kopcel>Plafondhoogte (m)</Kopcel>
                  <Kopcel>Verdiepingshoogte (m)</Kopcel>
                  <Kopcel />
                </Rij>
              </Tabelkop>
              <Tabelromp>
                {verdiepingen.map((verdieping) => {
                  const k = verdiepingsleutel(verdieping.gebouw, verdieping.naam);
                  const eigen = hoogtes[k] ?? {};
                  const veld = (naam: keyof Hoogtes, standaard: number | null, wat: string) => (
                    <Input
                      className={CELVELD}
                      inputMode="decimal"
                      value={eigen[naam] ?? komma(standaard)}
                      disabled={bezig}
                      onChange={(g) => {
                        const waarde = g.currentTarget.value;
                        setHoogtes((huidig) => ({ ...huidig, [k]: { ...huidig[k], [naam]: waarde } }));
                      }}
                      aria-label={`${wat} van ${verdieping.gebouw} ${verdieping.naam}`}
                    />
                  );
                  return (
                    <Rij key={k}>
                      <Cel className="align-middle">{verdieping.gebouw}</Cel>
                      <Cel className="align-middle">{verdieping.naam}</Cel>
                      <Cel>{veld("vloerpeil", verdieping.vloerpeil, "Vloerpeil")}</Cel>
                      <Cel>{veld("plafondhoogte", verdieping.plafondhoogte, "Plafondhoogte")}</Cel>
                      <Cel>
                        {veld("verdiepingshoogte", verdieping.verdiepingshoogte, "Verdiepingshoogte")}
                      </Cel>
                      <Cel className="align-middle">{bestaandeVerdieping(verdieping.gebouw, verdieping.naam) ? "bestaat al" : "nieuw"}</Cel>
                    </Rij>
                  );
                })}
              </Tabelromp>
          </Tabel>
        </>
      ) : null}

      <Veldenrij>
        <Veld naam="Label van de versie" voor="dossier-label">
          <Input
            id="dossier-label"
            value={label}
            maxLength={40}
            disabled={bezig}
            onChange={(g) => setLabel(g.currentTarget.value)}
          />
        </Veld>
        <Veld naam="Datum van de plannen" voor="dossier-datum">
          <Input
            id="dossier-datum"
            type="date"
            value={datum}
            disabled={bezig}
            onChange={(g) => setDatum(g.currentTarget.value)}
          />
        </Veld>
      </Veldenrij>

      {koppeling.fouten.length > 0 ? (
        <Melding soort="fout">
          <div className="flex flex-col gap-1">
            {koppeling.fouten.map((tekst) => (
              <p key={tekst}>{tekst}</p>
            ))}
          </div>
        </Melding>
      ) : null}
      {fout ? <Melding soort="fout">{fout}</Melding> : null}
      {fase.soort === "bezig" ? (
        <Melding soort="info">
          {fase.tekst}
          {fase.voortgang !== undefined ? (
            <progress className="mt-2 block w-full accent-(--accent)" max={1} value={fase.voortgang}>
              {Math.round(fase.voortgang * 100)} %
            </progress>
          ) : null}
        </Melding>
      ) : null}

      <Knoppenrij>
        <Button type="button" onClick={() => void inlezen()} disabled={bezig || bladen.length === 0 || koppeling.fouten.length > 0}>
          {bezig ? "Even geduld…" : `${bladen.length} ${bladen.length === 1 ? "blad" : "bladen"} inlezen`}
        </Button>
        <Button type="button" variant="outline" onClick={opnieuw} disabled={bezig}>
          Ander bestand
        </Button>
      </Knoppenrij>
    </Paneel>
  );
}
