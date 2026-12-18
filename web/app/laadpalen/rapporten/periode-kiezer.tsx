"use client";

import { useState } from "react";

import { Veld } from "@/components/jandra/paneel";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import type { PeriodeOptie } from "@/lib/periods";

/**
 * Eén keuzelijst met vooringestelde periodes.
 *
 * De vrije datums staan er bewust niet permanent naast: zolang je een kwartaal
 * of een maand kiest, doen ze niets, en twee velden die niets doen zijn een
 * bron van twijfel. Ze verschijnen pas bij "Zelf gekozen datums".
 */
export function PeriodeKiezer({
  opties,
  gekozen,
  van,
  tot,
}: {
  opties: PeriodeOptie[];
  gekozen: string;
  van: string;
  tot: string;
}) {
  const [waarde, setWaarde] = useState(gekozen);
  const groepen = [...new Set(opties.map((optie) => optie.groep))];

  return (
    <>
      <Veld naam="Periode" voor="periode">
        <NativeSelect
          id="periode"
          name="periode"
          value={waarde}
          onChange={(gebeurtenis) => setWaarde(gebeurtenis.target.value)}
        >
          {groepen.map((groep) => (
            <NativeSelectOptGroup key={groep} label={groep}>
              {opties
                .filter((optie) => optie.groep === groep)
                .map((optie) => (
                  <NativeSelectOption key={optie.waarde} value={optie.waarde}>
                    {optie.label}
                  </NativeSelectOption>
                ))}
            </NativeSelectOptGroup>
          ))}
        </NativeSelect>
      </Veld>

      {waarde === "vrij" ? (
        <>
          <Veld naam="Van" voor="van">
            <Input id="van" name="van" type="date" defaultValue={van} required />
          </Veld>
          <Veld naam="Tot en met" voor="tot">
            <Input id="tot" name="tot" type="date" defaultValue={tot} required />
          </Veld>
        </>
      ) : (
        // Onthouden wat er ingevuld stond, zodat terugschakelen niets wist.
        <>
          <input type="hidden" name="van" value={van} />
          <input type="hidden" name="tot" value={tot} />
        </>
      )}
    </>
  );
}
