"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { maakIngangActie } from "./acties";

/** Maakt een sleutel voor een Opdracht en toont ze één keer, om te kopiëren. */
export function Sleutelmaker() {
  const router = useRouter();
  const [naam, setNaam] = useState("");
  const [bezig, setBezig] = useState(false);
  const [sleutel, setSleutel] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [gekopieerd, setGekopieerd] = useState(false);

  async function maak() {
    setBezig(true);
    setFout(null);
    const uitkomst = await maakIngangActie(naam).catch(() => ({ ok: false as const, melding: "De sleutel maken mislukt." }));
    setBezig(false);
    if (!uitkomst.ok) return setFout(uitkomst.melding);
    setSleutel(uitkomst.sleutel);
    setNaam("");
    setGekopieerd(false);
    router.refresh();
  }

  return (
    <div>
      {fout ? <div className="melding fout">{fout}</div> : null}
      {sleutel ? (
        <div className="melding let-op">
          <p>
            <strong>Je sleutel. Je ziet ze enkel nu.</strong> Kopieer ze meteen in de Opdracht.
          </p>
          <p>
            <code style={{ wordBreak: "break-all" }}>{sleutel}</code>
          </p>
          <div className="knoppenrij">
            <button
              type="button"
              className="klein"
              onClick={async () => {
                await navigator.clipboard.writeText(sleutel).catch(() => {});
                setGekopieerd(true);
              }}
            >
              {gekopieerd ? "Gekopieerd" : "Kopiëren"}
            </button>
            <button type="button" className="stil klein" onClick={() => setSleutel(null)}>
              Ik heb ze, verberg
            </button>
          </div>
        </div>
      ) : null}
      <label htmlFor="sleutelnaam">Nieuwe sleutel voor</label>
      <input id="sleutelnaam" value={naam} maxLength={60} placeholder="iPhone Sandra" onChange={(gebeurtenis) => setNaam(gebeurtenis.target.value)} />
      <button type="button" onClick={maak} disabled={bezig} style={{ marginTop: 10 }}>
        {bezig ? "Bezig…" : "Sleutel maken"}
      </button>
    </div>
  );
}
