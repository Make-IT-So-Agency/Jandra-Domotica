import { ExternalLink } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Eén regel in een planning: links het rondje om af te vinken, dan het uur en
 * de titel, rechts wie het draagt en het menu. Ongeveer 48 pixels hoog.
 */
export function Planrij({
  vink,
  uur,
  titel,
  href,
  onder,
  klaar,
  wie,
  menu,
  zonderVink,
  loopt,
  links = [],
  wieOnder,
  teken,
}: {
  /** Het rondje links. Zonder: een puntje, voor iets waar wie kijkt niets aan moet doen. */
  vink?: ReactNode;
  uur?: string;
  titel: string;
  href?: string;
  onder?: ReactNode;
  klaar?: boolean;
  wie?: ReactNode;
  menu?: ReactNode;
  /** Geen plaats voor een rondje: voor een lijst waar niets af te vinken valt. */
  zonderVink?: boolean;
  /** De titel mag over twee regels lopen in plaats van afgekapt te worden. */
  loopt?: boolean;
  /** Links bij de kaart: elk een knopje onder de titel, dat in een nieuw tabblad opent. */
  links?: { url: string; tekst: string }[];
  /** Zet wie het draagt onder de titel in plaats van ernaast: de titel krijgt dan de volle breedte. */
  wieOnder?: boolean;
  /** Een klein teken vóór de titel, zoals dat van een ritme. */
  teken?: ReactNode;
}) {
  const naam = cn("font-heading text-[0.95rem] leading-tight font-medium", wieOnder ? "line-clamp-3" : loopt ? "line-clamp-2" : "block truncate", klaar && "text-muted-foreground line-through");
  return (
    <li className={cn("flex min-h-12 gap-1 border-b last:border-b-0", wieOnder ? "items-start py-2 first:pt-0 last:pb-0" : "items-center py-0.5")}>
      {vink ??
        (zonderVink ? null : (
          <span className="grid size-10 shrink-0 place-items-center" aria-hidden="true">
            <span className="size-1.5 rounded-full bg-border" />
          </span>
        ))}
      {uur ? <span className="w-10 shrink-0 text-xs font-semibold text-muted-foreground tabular-nums">{uur}</span> : null}
      <div className="min-w-0 flex-1">
        {href ? (
          <Link href={href} className={cn(naam, "underline-offset-4 hover:underline")}>
            {teken}
            {titel}
          </Link>
        ) : (
          <span className={naam}>
            {teken}
            {titel}
          </span>
        )}
        {wieOnder ? (
          <div className="mt-1 flex min-w-0 items-center gap-2">
            {wie}
            {/* Geen "nowrap": in een ballon zou één lange regel de hele ballon breder duwen dan het scherm. */}
            {onder ? <p className="line-clamp-2 min-w-0 text-xs text-muted-foreground">{onder}</p> : null}
          </div>
        ) : onder ? (
          <p className={cn("text-xs text-muted-foreground", loopt ? "line-clamp-2" : "truncate")}>{onder}</p>
        ) : null}
        {links.length > 0 ? (
          <div className="mt-1 mb-0.5 flex flex-wrap gap-1.5">
            {links.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                title={link.url}
                className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border bg-secondary px-2.5 text-xs font-semibold text-secondary-foreground outline-none hover:bg-secondary/70 focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-3 [&_svg]:shrink-0"
              >
                <ExternalLink aria-hidden="true" />
                <span className="truncate">{link.tekst}</span>
              </a>
            ))}
          </div>
        ) : null}
      </div>
      {wieOnder ? null : wie}
      {menu}
    </li>
  );
}

/** Het rondje van een rij: leeg om te doen, gestippeld om te zien, gevuld als het klaar is. */
export function Vinkrondje({ soort }: { soort: "doen" | "zien" | "klaar" }) {
  return (
    <span
      className={cn(
        "grid size-[22px] place-items-center rounded-full border-2 text-[11px] leading-none font-bold transition-colors",
        soort === "klaar" ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/70 text-transparent group-hover/vink:border-primary group-hover/vink:text-primary",
        soort === "zien" && "border-dashed",
      )}
      aria-hidden="true"
    >
      ✓
    </span>
  );
}

/** De kop boven de rijen van één dag. */
export function Dagkop({ id, naam, datum, soort, children }: { id?: string; naam: string; datum?: string; soort?: "vandaag" | "laat"; children?: ReactNode }) {
  return (
    <h2 id={id} className={cn("flex scroll-mt-40 items-baseline justify-between gap-2 pt-3 pb-0.5 font-heading text-sm font-bold first-letter:uppercase breed:scroll-mt-28", soort === "vandaag" && "text-primary", soort === "laat" && "text-destructive")}>
      <span>
        {naam}
        {datum ? <span className="ml-2 font-sans text-xs font-normal text-muted-foreground">{datum}</span> : null}
      </span>
      {children}
    </h2>
  );
}
