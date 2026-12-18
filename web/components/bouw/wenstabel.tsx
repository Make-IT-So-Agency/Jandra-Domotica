import { Cel, Kopcel, Rij, Tabel, Tabelkop, Tabelromp } from "@/components/jandra/tabel";
import { CATEGORIEKLEUREN, type Wensenlijst } from "@/lib/bouw/punten";

/** De wensenlijst als tabel per ruimte: voor het puntenscherm en de wensenlijst zelf. */
export function Wenstabel({ lijst, metVerdieping = false }: { lijst: Wensenlijst; metVerdieping?: boolean }) {
  return (
    <>
      {lijst.verdiepingen.map((verdieping) => (
        <section key={verdieping.verdiepingId} aria-label={verdieping.naam} className="flex min-w-0 flex-col gap-4">
          {metVerdieping ? (
            <h2 className="mt-2 font-heading text-lg leading-tight font-semibold">
              {verdieping.naam} <span className="text-xs font-normal text-muted-foreground">· {verdieping.aantal} punten</span>
            </h2>
          ) : null}
          {verdieping.ruimtes.map((ruimte) => (
            <div key={ruimte.ruimteId ?? "zonder"} className="min-w-0 rounded-xl border bg-card p-4 shadow-xs breed:p-5">
              <h3 className="mb-2 font-heading text-base font-semibold">
                {ruimte.naam} <span className="text-xs font-normal text-muted-foreground">· {ruimte.aantal}</span>
              </h3>
              <Tabel>
                <Tabelkop>
                  <Rij>
                    <Kopcel>Wat</Kopcel>
                    <Kopcel getal>Aantal</Kopcel>
                    <Kopcel>Hoogte</Kopcel>
                    <Kopcel>Opmerking</Kopcel>
                  </Rij>
                </Tabelkop>
                <Tabelromp>
                  {ruimte.regels.map((regel) => (
                    <Rij key={regel.soort}>
                      <Cel>
                        {/* De kleur van de categorie komt uit de gegevens; de tekst erop is altijd wit. */}
                        <span
                          className="inline-block min-w-[2.6em] rounded px-1 py-px text-center text-[11px] font-bold text-white"
                          style={{ background: CATEGORIEKLEUREN[regel.categorie] }}
                        >
                          {regel.code}
                        </span>{" "}
                        {regel.naam}
                      </Cel>
                      <Cel getal>{regel.aantal}</Cel>
                      <Cel>{regel.hoogtes.join(", ")}</Cel>
                      <Cel loopt>{regel.opmerkingen.join("; ")}</Cel>
                    </Rij>
                  ))}
                </Tabelromp>
              </Tabel>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
