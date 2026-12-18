import Link from "next/link";
import { notFound } from "next/navigation";

import { GeenToegang } from "@/components/geen-toegang";
import { Bevestigknop } from "@/components/jandra/bevestigknop";
import { Urlmelding } from "@/components/jandra/melding";
import { Knoppenrij, Leeg, Pagina, Paginakop, Paneel, Teruglink, Veld } from "@/components/jandra/paneel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { id as leesId } from "@/lib/bouw/invoer";
import { vandaag } from "@/lib/bouw/kalender";
import { huispad } from "@/lib/bouw/paden";
import { dagVan, dagkop } from "@/lib/bouw/werf";
import { fotoUrls, laadPlaatsen, ruimtenaamIn } from "@/lib/bouw/werf-laden";
import { leesWerffoto, lijstWerffotos } from "@/lib/bouw/werf-opslag";
import { magBouwZien } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { verwijderWerffotoActie, wijzigWerffotoActie } from "../../acties";
import { Plaatskeuze } from "../../plaatskeuze";

export const dynamic = "force-dynamic";

const uur = (tijd: string) =>
  new Date(tijd).toLocaleTimeString("nl-BE", { timeZone: "Europe/Brussels", hour: "2-digit", minute: "2-digit" });

export default async function Fotopagina({
  params,
  searchParams,
}: {
  params: Promise<{ huis: string; id: string }>;
  searchParams: Promise<{ melding?: string; soort?: string }>;
}) {
  const [{ id }, { melding, soort }] = await Promise.all([params, searchParams]);
  const ik = await vereistGebruiker();
  if (!magBouwZien(ik)) return <GeenToegang wat="Het bouwproject" />;

  const huis = await vereistHuis(params);
  const fotoId = leesId(id);
  const foto = fotoId ? await leesWerffoto(huis.id, fotoId) : null;
  if (!foto) notFound();

  const [plaatsen, alle, groot] = await Promise.all([
    laadPlaatsen(huis.id),
    lijstWerffotos(huis.id),
    fotoUrls(huis.id, [foto], true),
  ]);
  const url = groot.get(foto.id) ?? null;
  const ruimtenaam = ruimtenaamIn(plaatsen);
  // Bladeren in volgorde van nemen, zoals in een fotoalbum: ouder links, nieuwer rechts.
  const volgorde = [...alle].sort((a, b) => a.genomen_op.localeCompare(b.genomen_op) || a.id - b.id);
  const plaats = volgorde.findIndex((f) => f.id === foto.id);
  const vorige = plaats > 0 ? volgorde[plaats - 1] : null;
  const volgende = plaats >= 0 && plaats < volgorde.length - 1 ? volgorde[plaats + 1] : null;
  const dag = dagVan(foto.genomen_op);

  return (
    <Pagina breed>
      <Paginakop
        terug={<Teruglink href={huispad(huis.id, "/werf")}>Werf</Teruglink>}
        titel={foto.onderschrift ?? `Foto van ${dagkop(dag, vandaag())}`}
        onder={
          <span>
            {dagkop(dag, vandaag())} om {uur(foto.genomen_op)}
            {foto.ruimte_id ? (
              <>
                {" · "}
                <Link href={huispad(huis.id, `/werf?ruimte=${foto.ruimte_id}`)} className="underline underline-offset-2">
                  {ruimtenaam(foto.ruimte_id) ?? "ruimte"}
                </Link>
              </>
            ) : null}
            {foto.door ? ` · ${foto.door}` : ""}
            {foto.dagboek_id ? (
              <>
                {" · "}
                <Link href={huispad(huis.id, `/werf/dagboek#dag-${foto.dagboek_id}`)} className="underline underline-offset-2">
                  dagboek
                </Link>
              </>
            ) : null}
          </span>
        }
      />

      <Urlmelding soort={soort} melding={melding} />

      <figure>
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block max-w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={foto.onderschrift ?? "Foto van de werf"} className="max-h-[78vh] max-w-full rounded-lg border" />
          </a>
        ) : (
          <Paneel>
            <Leeg>Deze foto is er niet meer.</Leeg>
          </Paneel>
        )}
      </figure>
      <nav className="flex flex-wrap items-center justify-between gap-2" aria-label="Bladeren">
        {vorige ? (
          <Link className={buttonVariants({ variant: "outline" })} href={huispad(huis.id, `/werf/foto/${vorige.id}`)}>
            ‹ Vorige
          </Link>
        ) : null}
        {volgende ? (
          <Link className={buttonVariants({ variant: "outline" })} href={huispad(huis.id, `/werf/foto/${volgende.id}`)}>
            Volgende ›
          </Link>
        ) : null}
      </nav>

      <Paneel titel="Onderschrift en plaats" id="onderschrift">
        <form action={wijzigWerffotoActie.bind(null, huis.id)} className="flex flex-col gap-3">
          <input type="hidden" name="foto_id" value={foto.id} />
          <Veld naam="Onderschrift" voor="foto-onderschrift">
            <Input
              id="foto-onderschrift"
              name="onderschrift"
              defaultValue={foto.onderschrift ?? ""}
              maxLength={500}
              placeholder="Leidingen in de muur naast het raam"
            />
          </Veld>
          <Plaatskeuze
            plaatsen={plaatsen}
            start={{ verdieping_id: foto.verdieping_id, ruimte_id: foto.ruimte_id, x_m: foto.x_m, y_m: foto.y_m }}
            uitleg="Tik op de tekening waar je stond of wat de foto toont."
          />
          <Knoppenrij>
            <Button type="submit">Bewaren</Button>
            <Bevestigknop vraag="Deze foto verwijderen?" formAction={verwijderWerffotoActie.bind(null, huis.id)}>
              Verwijderen
            </Bevestigknop>
          </Knoppenrij>
        </form>
      </Paneel>
    </Pagina>
  );
}
