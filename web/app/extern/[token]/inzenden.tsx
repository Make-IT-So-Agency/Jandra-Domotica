"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Melding } from "@/components/jandra/melding";
import { Knoppenrij, Veld } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { controleerUpload } from "@/lib/bouw/bestanden";
import { zetOp } from "@/lib/bouw/zet-op";

import { rondInzendingAfActie, startInzendingActie } from "./acties";

/**
 * Een PDF insturen via een link: rechtstreeks naar de privé-opslag, met een
 * opmerking erbij. Het komt niet meteen bij de plannen: Jan en Sandra lezen
 * het eerst in.
 */
export function Inzenden({ token }: { token: string }) {
  const router = useRouter();
  const [bestand, setBestand] = useState<File | null>(null);
  const [opmerking, setOpmerking] = useState("");
  const [stand, setStand] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [klaar, setKlaar] = useState<string | null>(null);

  async function stuur() {
    if (!bestand) return setFout("Kies eerst een PDF.");
    const controle = controleerUpload({ naam: bestand.name, type: bestand.type, grootte: bestand.size }, "plan");
    if (!controle.ok) return setFout(controle.melding);
    setFout(null);
    setKlaar(null);
    setStand("Voorbereiden…");
    try {
      const start = await startInzendingActie(token, { naam: bestand.name, type: bestand.type, grootte: bestand.size });
      if (!start.ok) throw new Error(start.melding);
      await zetOp(start.data.uploadUrl, bestand, start.data.contentType, (fractie) =>
        setStand(`Opladen… ${Math.round(fractie * 100)} %`),
      );
      setStand("Nakijken…");
      const afgerond = await rondInzendingAfActie(token, { bestandId: start.data.bestandId, opmerking });
      if (!afgerond.ok) throw new Error(afgerond.melding);
      setKlaar(`${bestand.name} is goed aangekomen. Dank je!`);
      setBestand(null);
      setOpmerking("");
      router.refresh();
    } catch (reden) {
      setFout(reden instanceof Error ? reden.message : "Insturen mislukt. Probeer het opnieuw.");
    } finally {
      setStand(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-3">
        <Veld naam="PDF" voor="inzending-bestand">
          <Input
            id="inzending-bestand"
            type="file"
            accept="application/pdf,.pdf"
            disabled={stand !== null}
            onChange={(g) => setBestand(g.currentTarget.files?.[0] ?? null)}
          />
        </Veld>
        <div className="min-w-0 sm:col-span-2">
          <Veld naam="Opmerking" voor="inzending-opmerking">
            <Input
              id="inzending-opmerking"
              value={opmerking}
              maxLength={1000}
              disabled={stand !== null}
              placeholder="Wat is er gewijzigd?"
              onChange={(g) => setOpmerking(g.currentTarget.value)}
            />
          </Veld>
        </div>
      </div>
      <Knoppenrij>
        <Button type="button" disabled={stand !== null || !bestand} onClick={() => void stuur()}>
          {stand ?? "Insturen"}
        </Button>
      </Knoppenrij>
      {klaar ? <Melding soort="goed">{klaar}</Melding> : null}
      {fout ? <Melding soort="fout">{fout}</Melding> : null}
    </div>
  );
}
