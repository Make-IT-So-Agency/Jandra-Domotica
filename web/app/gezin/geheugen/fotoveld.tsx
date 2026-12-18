"use client";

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
export function Fotoveld({ aanbod, compact }: { aanbod?: File[]; compact?: boolean } = {}) {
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
