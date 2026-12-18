"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Melding } from "@/components/jandra/melding";
import { Knoppenrij, Leeg, Paneel, Veld, Veldenrij, Vinkveld } from "@/components/jandra/paneel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { RECHTNAMEN, standaardRechten, type RechtLink } from "@/lib/bouw/linkregels";
import { PARTIJNAMEN, type SoortPartij } from "@/lib/bouw/types";

import { maakLinkActie } from "./acties";

export interface Linkpartij {
  id: number;
  naam: string;
  soort: SoortPartij;
  email: string | null;
  contactpersoon: string | null;
}

const lang = new Intl.DateTimeFormat("nl-BE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Brussels" });

/**
 * Een link maken voor een partij. Het antwoord toont de link één keer, met
 * een knop om te kopiëren en een om te mailen: de app bewaart enkel de hash.
 */
export function NieuweLink({
  huisId,
  mogelijk,
  partijen,
  vervaldatum,
  afzender,
}: {
  huisId: number;
  /** De rechten die bij het soort huis passen: een bestaand huis heeft geen keuzes, planning of oplevering. */
  mogelijk: RechtLink[];
  partijen: Linkpartij[];
  vervaldatum: string;
  afzender: string;
}) {
  const router = useRouter();
  const eerste = partijen.find((partij) => partij.soort === "architect") ?? partijen[0];
  const [partijId, setPartijId] = useState<number>(eerste?.id ?? 0);
  const standaard = (soort: SoortPartij) => standaardRechten(soort).filter((recht) => mogelijk.includes(recht));
  const [rechten, setRechten] = useState<RechtLink[]>(eerste ? standaard(eerste.soort) : ["plannen"]);
  const [tot, setTot] = useState(vervaldatum);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [gemaakt, setGemaakt] = useState<{ url: string; vervaltOp: string; partij: Linkpartij } | null>(null);
  const [gekopieerd, setGekopieerd] = useState(false);

  const partij = partijen.find((p) => p.id === partijId);

  async function maak() {
    if (!partij) return setFout("Kies voor wie de link is.");
    setFout(null);
    setBezig(true);
    const uitkomst = await maakLinkActie(huisId, { partijId, rechten, vervaltOp: tot }).catch(() => null);
    setBezig(false);
    if (!uitkomst || !uitkomst.ok) return setFout(uitkomst ? uitkomst.melding : "Geen verbinding met de app.");
    setGemaakt({ ...uitkomst.data, partij });
    setGekopieerd(false);
    router.refresh();
  }

  if (gemaakt) {
    const geldig = lang.format(new Date(gemaakt.vervaltOp));
    const groet = gemaakt.partij.contactpersoon ? `Dag ${gemaakt.partij.contactpersoon},` : "Dag,";
    const mail = `mailto:${gemaakt.partij.email ?? ""}?subject=${encodeURIComponent("Persoonlijke link voor ons bouwproject")}&body=${encodeURIComponent(
      `${groet}\n\nMet deze persoonlijke link kan je ${rechten.map((recht) => RECHTNAMEN[recht].toLowerCase()).join(", ")}:\n\n${gemaakt.url}\n\nDe link werkt tot ${geldig}. Deel hem niet met anderen.\n\nGroeten,\n${afzender}`,
    )}`;
    return (
      <Paneel>
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            <strong>De link voor {gemaakt.partij.naam}</strong>, geldig tot {geldig}:
          </p>
          <Input readOnly value={gemaakt.url} onFocus={(g) => g.currentTarget.select()} aria-label="De link" />
          <Melding soort="let-op">
            Kopieer of mail hem nu: de app bewaart hem niet, en toont hem niet nog eens. Kwijt? Trek hem in en maak een
            nieuwe.
          </Melding>
          <Knoppenrij>
            <Button
              type="button"
              onClick={() =>
                void navigator.clipboard
                  .writeText(gemaakt.url)
                  .then(() => setGekopieerd(true))
                  .catch(() => setFout("Kopiëren lukt niet in deze browser; selecteer de link en kopieer hem zelf."))
              }
            >
              {gekopieerd ? "Gekopieerd" : "Kopiëren"}
            </Button>
            <a className={buttonVariants({ variant: "outline", className: "h-auto min-h-10 max-w-full py-1 whitespace-normal [overflow-wrap:anywhere]" })} href={mail}>
              Mailen{gemaakt.partij.email ? ` naar ${gemaakt.partij.email}` : ""}
            </a>
            <Button type="button" variant="outline" onClick={() => setGemaakt(null)}>
              Klaar
            </Button>
          </Knoppenrij>
          {fout ? <Melding soort="fout">{fout}</Melding> : null}
        </div>
      </Paneel>
    );
  }

  if (partijen.length === 0) {
    return (
      <Paneel>
        <Leeg>Voeg eerst de architect toe bij de partijen.</Leeg>
      </Paneel>
    );
  }

  return (
    <Paneel>
      <div className="flex flex-col gap-3">
        <Veldenrij>
          <Veld naam="Voor" voor="link-partij">
            <NativeSelect
              id="link-partij"
              value={partijId}
              disabled={bezig}
              onChange={(g) => {
                const gekozen = partijen.find((p) => p.id === Number(g.currentTarget.value));
                setPartijId(Number(g.currentTarget.value));
                if (gekozen) setRechten(standaard(gekozen.soort));
              }}
            >
              {partijen.map((p) => (
                <NativeSelectOption key={p.id} value={p.id}>
                  {p.naam} ({PARTIJNAMEN[p.soort].toLowerCase()})
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Veld>
          <Veld naam="Werkt tot en met" voor="link-tot">
            <Input id="link-tot" type="date" value={tot} disabled={bezig} onChange={(g) => setTot(g.currentTarget.value)} />
          </Veld>
        </Veldenrij>
        <fieldset className="m-0 flex min-w-0 flex-col p-0">
          <legend className="mb-1 p-0 text-sm font-semibold">Wat de link mag</legend>
          {mogelijk.map((recht) => (
            <Vinkveld
              key={recht}
              checked={rechten.includes(recht)}
              disabled={bezig}
              onChange={(g) => {
                // Eerst lezen: currentTarget is leeg tegen dat React de update uitvoert.
                const aan = g.currentTarget.checked;
                setRechten((huidig) =>
                  aan ? mogelijk.filter((r) => r === recht || huidig.includes(r)) : huidig.filter((r) => r !== recht),
                );
              }}
            >
              {RECHTNAMEN[recht]}
            </Vinkveld>
          ))}
        </fieldset>
        <Knoppenrij>
          <Button type="button" disabled={bezig} onClick={() => void maak()}>
            {bezig ? "Bezig…" : "Maak de link"}
          </Button>
        </Knoppenrij>
        {fout ? <Melding soort="fout">{fout}</Melding> : null}
      </div>
    </Paneel>
  );
}
