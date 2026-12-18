"use client";

import { useEffect, useState } from "react";

import { MAX_BERICHT } from "@/lib/gezin/begrijpen";
import { gedeeldeTekst } from "@/lib/gezin/delen";

import { stuurBerichtActie } from "../chat/acties";
import { Fotoveld } from "../geheugen/fotoveld";
import { useHub } from "../hubnaam";

const BAK = "jandra-gedeeld";

/**
 * Wat je net vanuit een andere app deelde, klaar om naar de hub te sturen. De
 * service worker zette de tekst en de foto's opzij op het toestel; hier
 * worden ze opgehaald, de foto's verkleind en opgeladen, en kan je nog iets
 * bijschrijven voor je verstuurt.
 */
export function Gedeeld({ tekst, zonderFotos, verwacht }: { tekst: string; zonderFotos: boolean; verwacht: boolean }) {
  const hub = useHub();
  const [bericht, setBericht] = useState(tekst);
  const [fotos, setFotos] = useState<File[]>([]);
  const [geladen, setGeladen] = useState(!verwacht);

  useEffect(() => {
    if (!verwacht || !("caches" in window)) return setGeladen(true);
    let weg = false;
    (async () => {
      try {
        const bak = await caches.open(BAK);
        const delen = await bak.match("/gedeeld/tekst");
        const gevonden: File[] = [];
        for (let i = 0; i < 6; i += 1) {
          const foto = await bak.match(`/gedeeld/foto-${i}`);
          if (!foto) break;
          const blob = await foto.blob();
          gevonden.push(new File([blob], decodeURIComponent(foto.headers.get("X-Naam") ?? `foto-${i + 1}`), { type: blob.type }));
        }
        const gelezen = delen ? gedeeldeTekst(await delen.json()) : "";
        // Eén keer ophalen: daarna hoeft het niet meer op het toestel te staan.
        await caches.delete(BAK);
        if (weg) return;
        if (gelezen) setBericht(gelezen);
        setFotos(gevonden);
      } catch {
        // Niets op te halen: het veld blijft leeg en je kan gewoon typen.
      } finally {
        if (!weg) setGeladen(true);
      }
    })();
    return () => {
      weg = true;
    };
  }, [verwacht]);

  return (
    <form action={stuurBerichtActie} className="kaart chatveld">
      <label htmlFor="bericht">Naar {hub.de}</label>
      <textarea id="bericht" name="bericht" maxLength={MAX_BERICHT} value={bericht} onChange={(gebeurtenis) => setBericht(gebeurtenis.target.value)} placeholder={geladen ? "Typ of plak iets…" : "Ophalen wat je deelde…"} />
      {zonderFotos ? <div className="melding let-op">De foto&apos;s kwamen niet mee. Open Jandra één keer vanaf je beginscherm en deel ze dan opnieuw, of voeg ze hieronder toe.</div> : null}
      <Fotoveld aanbod={fotos} />
      <div className="knoppenrij">
        <label className="keuzevak">
          <input type="checkbox" name="prive" value="ja" />
          Enkel voor mij
        </label>
        <button type="submit" disabled={!geladen}>
          Versturen
        </button>
      </div>
      <p className="hulp">Je komt daarna in de chat, waar {hub.de} zegt wat hij onthield.</p>
    </form>
  );
}
