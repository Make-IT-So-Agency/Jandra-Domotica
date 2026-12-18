import Link from "next/link";
import type { ReactNode } from "react";

import { Knoppenrij, Paginakop, Paneel } from "@/components/jandra/paneel";
import { buttonVariants } from "@/components/ui/button";
import { vereistHuis } from "@/lib/bouw/huistoegang";
import { ONDERDEELNAMEN, nietVoorSoort, type Bouwonderdeel } from "@/lib/bouw/onderdelen";
import { VASTGOED, huispad } from "@/lib/bouw/paden";

/**
 * Voor de layout van keuzes, planning en werf: een bestaand huis heeft die
 * niet. Wie er toch belandt (een oude link, een bladwijzer), krijgt uitleg in
 * plaats van de pagina. De acties weigeren apart, zie vereistHuisrechten.
 */
export async function Onderdeelpoort({
  params,
  onderdeel,
  children,
}: {
  params: Promise<{ huis: string }>;
  onderdeel: Bouwonderdeel;
  children: ReactNode;
}) {
  const huis = await vereistHuis(params);
  const nee = nietVoorSoort(huis, onderdeel);
  if (!nee) return <>{children}</>;
  // De klasse "ui" staat hier zelf: de poort toont dit in plaats van de pagina, omgezet of niet.
  return (
    <div className="ui flex max-w-[760px] flex-col gap-4 pt-4">
      <Paginakop titel={ONDERDEELNAMEN[onderdeel]} />
      <Paneel>
        <p className="text-sm">{nee}</p>
        <Knoppenrij className="mt-3">
          <Link className={buttonVariants()} href={huispad(huis.id)}>
            Naar het overzicht
          </Link>
          <Link className={buttonVariants({ variant: "outline" })} href={VASTGOED}>
            Huizen
          </Link>
        </Knoppenrij>
      </Paneel>
    </div>
  );
}
