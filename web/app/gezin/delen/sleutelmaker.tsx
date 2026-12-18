"use client";

import { Melding } from "@/components/jandra/melding";
import { Veld } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
    <div className="flex flex-col gap-3">
      {fout ? <Melding soort="fout">{fout}</Melding> : null}
      {sleutel ? (
        <Melding soort="let-op">
          <p>
            <strong>Je sleutel. Je ziet ze enkel nu.</strong> Kopieer ze meteen in de Opdracht.
          </p>
          <p className="my-2">
            <code className="rounded bg-vlak px-1.5 py-0.5 break-all">{sleutel}</code>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={async () => {
                await navigator.clipboard.writeText(sleutel).catch(() => {});
                setGekopieerd(true);
              }}
            >
              {gekopieerd ? "Gekopieerd" : "Kopiëren"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setSleutel(null)}>
              Ik heb ze, verberg
            </Button>
          </div>
        </Melding>
      ) : null}
      <Veld naam="Nieuwe sleutel voor" voor="sleutelnaam">
        <div className="flex flex-wrap gap-2">
          <Input id="sleutelnaam" value={naam} maxLength={60} placeholder="iPhone Sandra" onChange={(gebeurtenis) => setNaam(gebeurtenis.target.value)} className="min-w-40 flex-1" />
          <Button type="button" onClick={maak} disabled={bezig}>
            {bezig ? "Bezig…" : "Sleutel maken"}
          </Button>
        </div>
      </Veld>
    </div>
  );
}
