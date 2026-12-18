import Link from "next/link";

import { GeenToegang } from "@/components/geen-toegang";
import { Knoppenrij, Leeg, Pagina, Paginakop, Paneel } from "@/components/jandra/paneel";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { lijstRuimtes } from "@/lib/bouw/opslag";
import { huispad } from "@/lib/bouw/paden";
import { checklistVoor } from "@/lib/bouw/werf";
import { laadPlaatsen } from "@/lib/bouw/werf-laden";
import { lijstVinkjes, lijstWerffotos } from "@/lib/bouw/werf-opslag";
import { datumTijd } from "@/lib/format";
import { magBouwZien } from "@/lib/rollen";
import { cn } from "@/lib/utils";
import { vereistGebruiker } from "@/lib/toegang";

import { Werffotoknop } from "../werffotoknop";
import { Werfmenu } from "../werfmenu";
import { Vinkje } from "./vinkje";

export const dynamic = "force-dynamic";

export default async function Checklistpagina({ params }: { params: Promise<{ huis: string }> }) {
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const [plaatsen, ruimtes, vinkjes, fotos] = await Promise.all([
    laadPlaatsen(huis.id),
    lijstRuimtes(huis.id),
    lijstVinkjes(huis.id),
    lijstWerffotos(huis.id),
  ]);
  const soortVan = new Map(ruimtes.map((ruimte) => [ruimte.id, ruimte.soort]));
  const vinkjeVan = (ruimteId: number, sleutel: string) => vinkjes.find((v) => v.ruimte_id === ruimteId && v.sleutel === sleutel);
  const aantalFotos = (ruimteId: number) => fotos.filter((foto) => foto.ruimte_id === ruimteId).length;
  const metRuimtes = plaatsen.filter((plaats) => plaats.ruimtes.length > 0);

  return (
    <Pagina breed>
      <Paginakop
        titel="Checklist vóór alles dichtgaat"
        onder="Per ruimte wat je nakijkt en fotografeert vóór het pleisterwerk en de chape. Daarna zit het in de muur of de vloer. Elk vinkje wordt meteen bewaard, met wie het zette."
      />

      <Werfmenu huisId={huis.id} actief="/werf/checklist" />

      {metRuimtes.length === 0 ? (
        <Paneel>
          <Leeg>Nog geen ruimtes. Zet eerst de grondplannen om bij Plannen.</Leeg>
        </Paneel>
      ) : (
        metRuimtes.map((plaats) => {
          const totaal = plaats.ruimtes.reduce((som, r) => som + checklistVoor(soortVan.get(r.id) ?? "andere").length, 0);
          const gedaan = plaats.ruimtes.reduce(
            (som, r) => som + checklistVoor(soortVan.get(r.id) ?? "andere").filter((p) => vinkjeVan(r.id, p.sleutel)).length,
            0,
          );
          return (
            <section key={plaats.id} className="flex flex-col gap-2">
              <h2 className="mt-2 font-heading text-lg leading-tight font-semibold">
                {plaats.naam}{" "}
                <span className="font-sans text-xs font-normal text-muted-foreground">
                  {gedaan} van {totaal}
                </span>
              </h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-3">
                {plaats.ruimtes.map((ruimte) => {
                  const punten = checklistVoor(soortVan.get(ruimte.id) ?? "andere");
                  const klaar = punten.filter((p) => vinkjeVan(ruimte.id, p.sleutel)).length;
                  const fotoTelling = aantalFotos(ruimte.id);
                  return (
                    // Wat af is, krijgt een gekleurde rand.
                    <div key={ruimte.id} className={cn("flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-4 shadow-xs", klaar === punten.length && "border-primary/60")}>
                      <h3 className="flex flex-wrap items-center gap-2 font-heading text-base font-semibold">
                        {ruimte.naam}{" "}
                        {klaar === punten.length ? (
                          <Badge variant="outline" className="border-primary/30 bg-secondary text-foreground">
                            {klaar} van {punten.length}
                          </Badge>
                        ) : (
                          <span className="font-sans text-xs font-normal text-muted-foreground">
                            {klaar} van {punten.length}
                          </span>
                        )}
                      </h3>
                      <ul className="flex flex-col">
                        {punten.map((punt) => {
                          const vinkje = vinkjeVan(ruimte.id, punt.sleutel);
                          return (
                            <Vinkje
                              key={punt.sleutel}
                              huisId={huis.id}
                              ruimteId={ruimte.id}
                              sleutel={punt.sleutel}
                              tekst={punt.tekst}
                              gedaan={Boolean(vinkje)}
                              wie={vinkje ? `${vinkje.door ?? "?"}, ${datumTijd(vinkje.gedaan_op)}` : null}
                            />
                          );
                        })}
                      </ul>
                      <Knoppenrij className="items-start">
                        <Werffotoknop
                          huisId={huis.id}
                          standaardRuimte={ruimte.id}
                          groepen={[{ id: plaats.id, naam: plaats.naam, ruimtes: [{ id: ruimte.id, naam: ruimte.naam }] }]}
                          compact
                          label="📷 Foto's"
                        />
                        {fotoTelling > 0 ? (
                          <Link className={buttonVariants({ variant: "outline" })} href={huispad(huis.id, `/werf?ruimte=${ruimte.id}`)}>
                            {fotoTelling === 1 ? "1 foto" : `${fotoTelling} foto's`}
                          </Link>
                        ) : null}
                      </Knoppenrij>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </Pagina>
  );
}
