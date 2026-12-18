"use client";

import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";

import { Fotoveld } from "./geheugen/fotoveld";
import { Icoon } from "./icoon";
import { stuurInStroomActie } from "./stroom-acties";

interface Onderweg {
  tekst: string;
  prive: boolean;
  fotos: number;
}

/**
 * Het invoerveld van de stroom. Je bericht staat er meteen, nog voor de server
 * geantwoord heeft; daarna haalt de pagina het echte gesprek opnieuw op.
 *
 * Het slotje geldt voor één bericht en gaat daarna altijd weer uit: zo blijft
 * het nooit ongemerkt aanstaan, en staat het ook nooit ongemerkt uit.
 */
export function Invoer({ max, anderen }: { max: number; anderen: string }) {
  const router = useRouter();
  const formulier = useRef<HTMLFormElement>(null);
  const veld = useRef<HTMLTextAreaElement>(null);
  const [prive, setPrive] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  // Na elk bericht een vers fotoveld: de foto's van het vorige hangen dan aan dat bericht.
  const [ronde, setRonde] = useState(0);
  const [, start] = useTransition();
  const [onderweg, voegToe] = useOptimistic<Onderweg[], Onderweg>([], (lijst, nieuw) => [...lijst, nieuw]);

  // Wie via "Nieuw bericht" of een snelkoppeling komt, kan meteen typen.
  useEffect(() => {
    if (window.location.hash === "#bericht") veld.current?.focus();
  }, []);

  function verstuur() {
    const vorm = formulier.current;
    if (!vorm) return;
    const gegevens = new FormData(vorm);
    const tekst = String(gegevens.get("bericht") ?? "").trim();
    const fotos = gegevens.getAll("bijlage").length;
    if (!tekst && fotos === 0) return;
    gegevens.set("prive", prive ? "ja" : "nee");
    const zoPrive = prive;

    // Meteen leeg en het slotje uit: het volgende bericht begint altijd gedeeld.
    if (veld.current) veld.current.value = "";
    setPrive(false);
    setFout(null);
    setRonde((nummer) => nummer + 1);
    start(async () => {
      voegToe({ tekst, prive: zoPrive, fotos });
      const uitkomst = await stuurInStroomActie(gegevens).catch(() => ({ fout: "Versturen mislukt. Kijk je verbinding na en probeer opnieuw." }));
      if (uitkomst.fout) {
        setFout(uitkomst.fout);
        // Niets kwijt: de tekst staat terug in het veld.
        if (veld.current && !veld.current.value) veld.current.value = tekst;
        if (zoPrive) setPrive(true);
      }
      router.refresh();
    });
  }

  return (
    <div className="invoer" data-prive={prive ? "" : undefined}>
      {onderweg.length > 0 ? (
        <ol className="gesprek onderweg" aria-label="Wordt verstuurd">
          {onderweg.map((bericht, index) => (
            <li key={index} className={bericht.prive ? "beurt ik prive" : "beurt ik"}>
              <div className="ballon">
                {bericht.tekst ? <p>{bericht.tekst}</p> : null}
                {bericht.fotos > 0 ? <p className="hulp">{bericht.fotos === 1 ? "1 foto" : `${bericht.fotos} foto's`}</p> : null}
              </div>
              <span className="hulp" role="status">
                {bericht.prive ? "Enkel voor jou · " : ""}wordt verstuurd…
              </span>
            </li>
          ))}
        </ol>
      ) : null}

      {fout ? (
        <div className="melding fout" role="alert">
          {fout}
        </div>
      ) : null}

      <form
        ref={formulier}
        className="invoerveld"
        onSubmit={(gebeurtenis) => {
          gebeurtenis.preventDefault();
          verstuur();
        }}
      >
        <label htmlFor="bericht" className="verborgen">
          Je bericht
        </label>
        <Fotoveld key={ronde} compact />
        <textarea
          id="bericht"
          name="bericht"
          ref={veld}
          rows={1}
          maxLength={max}
          placeholder={prive ? "Enkel voor jou…" : "Zeg iets…"}
          aria-describedby="bericht-uitleg"
          onKeyDown={(gebeurtenis) => {
            // Met een toetsenbord verstuurt Enter; op een aanraakscherm maakt Enter een nieuwe regel.
            if (gebeurtenis.key === "Enter" && !gebeurtenis.shiftKey && !gebeurtenis.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
              gebeurtenis.preventDefault();
              formulier.current?.requestSubmit();
            }
          }}
        />
        <button
          type="button"
          className={prive ? "icoonknop slot aan" : "icoonknop slot"}
          aria-pressed={prive}
          aria-label={prive ? "Enkel voor mij: tik om weer met het gezin te delen" : "Voor het gezin: tik om dit bericht enkel voor jou te houden"}
          title={prive ? "Enkel voor mij" : "Voor het gezin"}
          onClick={() => setPrive((was) => !was)}
        >
          <Icoon naam={prive ? "slot" : "slot-open"} />
        </button>
        <button type="submit" className="icoonknop stuurknop" aria-label="Versturen" title="Versturen">
          <Icoon naam="stuur" />
        </button>
        <span id="bericht-uitleg" className="verborgen">
          {prive ? "Enkel voor jou en de hub." : `${anderen} leest mee. Zeg “hub, …” om de hub iets te vragen.`}
        </span>
        {prive ? (
          <p className="hulp slotuitleg" role="status">
            Enkel voor jou, ook wat de hub eruit onthoudt. Daarna staat het slotje weer open.
          </p>
        ) : null}
      </form>
    </div>
  );
}
