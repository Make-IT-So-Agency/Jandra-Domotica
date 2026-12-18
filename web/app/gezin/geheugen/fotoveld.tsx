"use client";

import { Camera, X } from "lucide-react";

import { Melding } from "@/components/jandra/melding";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";

import { verkleinFoto } from "@/lib/bouw/verklein";
import { zetOp } from "@/lib/bouw/zet-op";
import { FOTO_ZIJDE, MAX_BIJLAGEN, grootteTekst } from "@/lib/gezin/bijlagen";

import { Icoon } from "../icoon";
import { haalFotoWegActie, rondFotoAfActie, vraagFotoUploadAan } from "./acties";

interface Klaar {
  id: string;
  /** Een voorbeeld uit het geheugen van de browser, niet uit de opslag. */
  voorbeeld: string;
  grootte: number;
}

/** Boven deze grootte probeert het veld het nog eens, met wat meer samendrukken. */
const STREEF_GROOTTE = 700 * 1024;

async function verklein(bestand: File): Promise<Blob> {
  const eerste = await verkleinFoto(bestand, FOTO_ZIJDE, 0.82);
  return eerste.size > STREEF_GROOTTE ? verkleinFoto(bestand, FOTO_ZIJDE, 0.68) : eerste;
}

/**
 * Foto's bij wat je de hub laat onthouden: een briefje van school, een
 * affiche. Elke foto wordt op het toestel verkleind (zonder de plaats waar ze
 * genomen is) en gaat rechtstreeks naar de opslag. Het formulier krijgt enkel
 * het nummer mee.
 *
 * Zolang een foto onderweg is, laat het veld het formulier niet vertrekken:
 * anders zou de kaart er staan zonder haar foto.
 */
export function Fotoveld({ aanbod, compact, ui, uiVeld }: { aanbod?: File[]; compact?: boolean; ui?: boolean; uiVeld?: boolean } = {}) {
  const [klaar, setKlaar] = useState<Klaar[]>([]);
  const [stand, setStand] = useState<string | null>(null);
  const [fouten, setFouten] = useState<string[]>([]);
  const anker = useRef<HTMLDivElement>(null);
  const bezig = useRef(false);

  useEffect(() => {
    const formulier = anker.current?.closest("form");
    if (!formulier) return;
    const houTegen = (gebeurtenis: Event) => {
      if (!bezig.current) return;
      gebeurtenis.preventDefault();
      gebeurtenis.stopImmediatePropagation();
      setFouten(["Nog even: een foto is nog onderweg."]);
    };
    formulier.addEventListener("submit", houTegen, true);
    return () => formulier.removeEventListener("submit", houTegen, true);
  }, []);

  async function laadOp(bestanden: File[]) {
    const plaats = MAX_BIJLAGEN - klaar.length;
    const mislukt: string[] = [];
    if (bestanden.length > plaats) mislukt.push(`Hoogstens ${MAX_BIJLAGEN} foto's per keer: de rest is overgeslagen.`);
    const gekozen = bestanden.slice(0, Math.max(0, plaats));
    bezig.current = true;
    setFouten([]);
    try {
      for (const [index, bestand] of gekozen.entries()) {
        const nummer = gekozen.length > 1 ? `Foto ${index + 1} van ${gekozen.length}: ` : "";
        try {
          setStand(`${nummer}verkleinen…`);
          const foto = await verklein(bestand);

          setStand(`${nummer}opladen…`);
          const start = await vraagFotoUploadAan(foto.size);
          if (!start.ok) throw new Error(start.melding);
          await zetOp(start.waarde.uploadUrl, foto, start.waarde.contentType, (fractie) =>
            setStand(`${nummer}opladen… ${Math.round(fractie * 100)}%`),
          );

          setStand(`${nummer}nakijken…`);
          const rond = await rondFotoAfActie(start.waarde.id);
          if (!rond.ok) throw new Error(rond.melding);

          setKlaar((lijst) => [...lijst, { id: start.waarde.id, voorbeeld: URL.createObjectURL(foto), grootte: foto.size }]);
        } catch (fout) {
          mislukt.push(`${bestand.name}: ${fout instanceof Error ? fout.message : "opladen mislukt"}`);
        }
      }
    } finally {
      bezig.current = false;
      setStand(null);
      setFouten(mislukt);
    }
  }

  // Foto's die van buiten aangereikt worden (gedeeld vanuit een andere app): één keer opladen.
  const aangeboden = useRef<File[] | null>(null);
  useEffect(() => {
    if (!aanbod || aanbod.length === 0 || aangeboden.current === aanbod) return;
    aangeboden.current = aanbod;
    void laadOp(aanbod);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- enkel als het aanbod zelf wijzigt
  }, [aanbod]);

  function haalWeg(foto: Klaar) {
    setKlaar((lijst) => lijst.filter((andere) => andere.id !== foto.id));
    URL.revokeObjectURL(foto.voorbeeld);
    void haalFotoWegActie(foto.id);
  }

  const kies = (gebeurtenis: React.ChangeEvent<HTMLInputElement>) => {
    const bestanden = Array.from(gebeurtenis.target.files ?? []);
    gebeurtenis.target.value = "";
    if (bestanden.length > 0) void laadOp(bestanden);
  };

  // Hetzelfde foto-icoon, gemaakt met de bouwstenen: voor een scherm dat daarmee gebouwd is.
  if (ui) {
    const vol = stand !== null || klaar.length >= MAX_BIJLAGEN;
    return (
      <div ref={anker} className="contents">
        <label
          title="Foto erbij: neem er een, of kies uit je bibliotheek"
          className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "cursor-pointer text-muted-foreground focus-within:ring-3 focus-within:ring-ring/50", vol && "pointer-events-none opacity-50")}
        >
          <Camera className="size-5" aria-hidden="true" />
          <span className="sr-only">Foto erbij</span>
          <input type="file" accept="image/*" multiple className="sr-only" disabled={vol} onChange={kies} />
        </label>
        {stand || fouten.length > 0 || klaar.length > 0 ? (
          <div className="order-first flex w-full basis-full flex-col gap-2 px-1 pt-1">
            {stand ? (
              <p className="text-xs text-muted-foreground" role="status">
                {stand}
              </p>
            ) : null}
            {fouten.map((fout) => (
              <Melding key={fout} soort="fout">
                {fout}
              </Melding>
            ))}
            {klaar.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {klaar.map((foto, index) => (
                  <li key={foto.id} className="relative">
                    <input type="hidden" name="bijlage" value={foto.id} />
                    {/* eslint-disable-next-line @next/next/no-img-element -- een voorbeeld uit het geheugen van de browser */}
                    <img src={foto.voorbeeld} alt={`Foto ${index + 1}`} className="size-16 rounded-lg border object-cover" />
                    <button type="button" onClick={() => haalWeg(foto)} aria-label={`Foto ${index + 1} weghalen`} className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border bg-vlak text-muted-foreground shadow-xs">
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  // Het volledige veld, gemaakt met de bouwstenen.
  if (uiVeld) {
    const vol = stand !== null || klaar.length >= MAX_BIJLAGEN;
    return (
      <div ref={anker} className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <label className={cn(buttonVariants({ variant: "outline" }), "cursor-pointer focus-within:ring-3 focus-within:ring-ring/50", vol && "pointer-events-none opacity-50")}>
            <Camera aria-hidden="true" />
            Foto&apos;s erbij
            <input type="file" accept="image/*" multiple className="sr-only" disabled={vol} onChange={kies} />
          </label>
          <p className="min-w-48 flex-1 text-xs text-muted-foreground">Een briefje of een affiche. De foto wordt op je toestel verkleind en volgt “enkel voor mij”.</p>
        </div>
        {stand ? (
          <p className="text-xs text-muted-foreground" role="status">
            {stand}
          </p>
        ) : null}
        {fouten.map((fout) => (
          <Melding key={fout} soort="fout">
            {fout}
          </Melding>
        ))}
        {klaar.length > 0 ? (
          <ul className="flex flex-wrap gap-3">
            {klaar.map((foto, index) => (
              <li key={foto.id} className="relative flex flex-col items-center gap-1">
                <input type="hidden" name="bijlage" value={foto.id} />
                {/* eslint-disable-next-line @next/next/no-img-element -- een voorbeeld uit het geheugen van de browser */}
                <img src={foto.voorbeeld} alt={`Foto ${index + 1}`} className="size-24 rounded-lg border object-cover" />
                <span className="text-xs text-muted-foreground">{grootteTekst(foto.grootte)}</span>
                <button type="button" onClick={() => haalWeg(foto)} aria-label={`Foto ${index + 1} weghalen`} className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border bg-vlak text-muted-foreground shadow-xs">
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }

  // In het invoerveld van het gesprek: enkel een foto-icoon. Het toestel vraagt zelf: camera of bibliotheek.
  if (compact) {
    return (
      <div ref={anker} className="fotoveld compact">
        <label className="icoonknop fotoknop" title="Foto erbij: neem er een, of kies uit je bibliotheek" data-uit={stand !== null || klaar.length >= MAX_BIJLAGEN ? "" : undefined}>
          <Icoon naam="foto" />
          <span className="verborgen">Foto erbij</span>
          <input type="file" accept="image/*" multiple className="verborgen" disabled={stand !== null || klaar.length >= MAX_BIJLAGEN} onChange={kies} />
        </label>
        {stand || fouten.length > 0 || klaar.length > 0 ? (
          <div className="fotostand">
            {stand ? (
              <p className="hulp" role="status">
                {stand}
              </p>
            ) : null}
            {fouten.map((fout) => (
              <div key={fout} className="melding fout" role="alert">
                {fout}
              </div>
            ))}
            {klaar.length > 0 ? (
              <ul className="fotorij klein">
                {klaar.map((foto, index) => (
                  <li key={foto.id}>
                    <input type="hidden" name="bijlage" value={foto.id} />
                    {/* eslint-disable-next-line @next/next/no-img-element -- een voorbeeld uit het geheugen van de browser */}
                    <img src={foto.voorbeeld} alt={`Foto ${index + 1}`} />
                    <button type="button" className="stil klein" onClick={() => haalWeg(foto)} aria-label={`Foto ${index + 1} weghalen`}>
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div ref={anker} className="fotoveld">
      <label htmlFor="nieuw-foto">Foto&apos;s erbij</label>
      <input
        id="nieuw-foto"
        type="file"
        accept="image/*"
        multiple
        disabled={stand !== null || klaar.length >= MAX_BIJLAGEN}
        onChange={(gebeurtenis) => {
          const bestanden = Array.from(gebeurtenis.target.files ?? []);
          gebeurtenis.target.value = "";
          if (bestanden.length > 0) void laadOp(bestanden);
        }}
      />
      <p className="hulp">Een briefje of een affiche. De foto wordt op je toestel verkleind en volgt “enkel voor mij”.</p>

      {stand ? (
        <p className="hulp" role="status">
          {stand}
        </p>
      ) : null}
      {fouten.map((fout) => (
        <div key={fout} className="melding fout" role="alert">
          {fout}
        </div>
      ))}

      {klaar.length > 0 ? (
        <ul className="fotorij">
          {klaar.map((foto, index) => (
            <li key={foto.id}>
              <input type="hidden" name="bijlage" value={foto.id} />
              {/* eslint-disable-next-line @next/next/no-img-element -- een voorbeeld uit het geheugen van de browser */}
              <img src={foto.voorbeeld} alt={`Foto ${index + 1}`} />
              <span className="hulp">{grootteTekst(foto.grootte)}</span>
              <button type="button" className="stil klein" onClick={() => haalWeg(foto)} aria-label={`Foto ${index + 1} weghalen`}>
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
