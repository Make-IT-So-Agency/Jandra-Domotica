"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Melding } from "@/components/jandra/melding";
import { buttonVariants } from "@/components/ui/button";
import { verkleinFoto } from "@/lib/bouw/verklein";
import { cn } from "@/lib/utils";
import { zetOp } from "@/lib/bouw/zet-op";

import { bewaarFotoActie, vraagFotoUploadAan } from "../acties";

/**
 * Een foto bij een optie: kiezen (of trekken, op een gsm), verkleinen in de
 * browser, rechtstreeks naar Storage, en dan bevestigen bij de server.
 */
export function Fotoknop({ huisId, optieId, heeftFoto }: { huisId: number; optieId: number; heeftFoto: boolean }) {
  const router = useRouter();
  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);

  async function laadOp(bestand: File) {
    setFout(null);
    setBezig("Verkleinen…");
    try {
      const foto = await verkleinFoto(bestand);
      setBezig("Opladen…");
      const start = await vraagFotoUploadAan(huisId, { optieId, naam: bestand.name, grootte: foto.size });
      if (!start.ok) throw new Error(start.melding);
      await zetOp(start.data.uploadUrl, foto, start.data.contentType, (fractie) =>
        setBezig(`Opladen… ${Math.round(fractie * 100)} %`),
      );
      setBezig("Bewaren…");
      const klaar = await bewaarFotoActie(huisId, { optieId, bestandId: start.data.bestandId });
      if (!klaar.ok) throw new Error(klaar.melding);
      router.refresh();
    } catch (reden) {
      setFout(reden instanceof Error ? reden.message : "Opladen mislukt.");
    } finally {
      setBezig(null);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <label className={cn(buttonVariants({ variant: "outline", size: "sm" }), "cursor-pointer", bezig && "cursor-progress opacity-70")}>
        {bezig ?? (heeftFoto ? "Andere foto" : "Foto toevoegen")}
        <input
          type="file"
          accept="image/*"
          hidden
          disabled={bezig !== null}
          onChange={(gebeurtenis) => {
            const bestand = gebeurtenis.target.files?.[0];
            gebeurtenis.target.value = "";
            if (bestand) void laadOp(bestand);
          }}
        />
      </label>
      {fout ? <Melding soort="fout">{fout}</Melding> : null}
    </div>
  );
}
