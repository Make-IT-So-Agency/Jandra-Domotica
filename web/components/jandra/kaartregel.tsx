import { CircleDashed, ExternalLink, Heart, Lightbulb, Repeat, Sparkles, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { Dagblok as Blok } from "@/lib/gezin/geheugen";
import { cn } from "@/lib/utils";

/**
 * Het blokje vóór een kaart, zoals in een agenda: de dag, en vandaag gevuld.
 * Heeft de kaart geen dag, dan zegt een teken wat voor kaart het is. Een
 * stipje in de hoek betekent dat de kaart net bijgewerkt is.
 */
export function Dagblok({ blok, tekst, bijgewerkt }: { blok: Blok; tekst: string; bijgewerkt?: boolean }) {
  const Teken = blok.soort === "ritme" ? Repeat : blok.soort === "weetje" ? Lightbulb : blok.soort === "voorkeur" ? Heart : CircleDashed;
  return (
    <span
      title={bijgewerkt ? `${tekst} · bijgewerkt` : tekst}
      className={cn(
        "relative mt-0.5 flex w-9 shrink-0 flex-col items-center justify-center rounded-lg border leading-none",
        blok.soort === "dag" ? "py-1" : "h-9 border-dashed text-muted-foreground",
        blok.soort === "dag" && blok.vandaag ? "border-primary bg-primary text-primary-foreground" : "bg-vlak",
      )}
    >
      <span className="sr-only">
        {tekst}
        {bijgewerkt ? ", bijgewerkt" : ""}
      </span>
      {blok.soort === "dag" ? (
        <span className="flex flex-col items-center gap-0.5" aria-hidden="true">
          <span className={cn("text-[0.6rem] font-bold uppercase", blok.vandaag ? "" : "text-muted-foreground")}>{blok.weekdag}</span>
          <span className="font-heading text-sm font-bold tabular-nums">{blok.nummer}</span>
          {blok.maand ? <span className={cn("text-[0.55rem] font-bold uppercase", blok.vandaag ? "" : "text-muted-foreground")}>{blok.maand}</span> : null}
        </span>
      ) : (
        <Teken className="size-4" aria-hidden="true" />
      )}
      {bijgewerkt ? <span className="absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-card bg-let-op" aria-hidden="true" /> : null}
    </span>
  );
}

/**
 * Eén kaart als rij met vaste plaatsen, voor in een ballon: het blokje met de
 * dag, dan de titel met wat erbij hoort, dan wie het draagt en het menu.
 */
export function Kaartregel({
  blok,
  titel,
  href,
  onder,
  gewijzigd,
  links = [],
  wie,
  menu,
  vink,
}: {
  /** Het rondje om af te vinken, helemaal links: enkel in een lijst van wat je zelf nog moet doen. */
  vink?: ReactNode;
  blok: ReactNode;
  titel: string;
  href?: string;
  /** Het uur, wat mee moet, de herhaling: klein onder de titel. */
  onder?: string;
  /** Wat er bij een verbetering veranderde, als dat niet al bovenaan de ballon staat. */
  gewijzigd?: string;
  links?: { url: string; tekst: string }[];
  wie?: ReactNode;
  menu?: ReactNode;
}) {
  const naam = "font-heading text-[0.95rem] leading-tight font-medium line-clamp-3";
  return (
    <li className="flex items-start gap-2 border-b py-2 first:pt-1 last:border-b-0 last:pb-0">
      {vink}
      {blok}
      <div className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5">
        {href ? (
          <Link href={href} className={cn(naam, "underline-offset-4 hover:underline")}>
            {titel}
          </Link>
        ) : (
          <span className={naam}>{titel}</span>
        )}
        {gewijzigd ? <p className="text-xs text-let-op">{gewijzigd}</p> : null}
        {onder ? <p className="line-clamp-2 text-xs text-muted-foreground">{onder}</p> : null}
        {links.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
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
      {wie}
      {menu}
    </li>
  );
}

/**
 * Een klein teken met een telling, naast de naam in een ballon. Tik erop voor
 * wat het betekent: op een gsm bestaat er geen zweven met de muis.
 */
export function Telteken({ teken, aantal, uitleg }: { teken: ReactNode; aantal: number; uitleg: string }) {
  return (
    <details className="group/tel relative">
      <summary className="flex cursor-pointer list-none items-center gap-0.5 rounded-md px-0.5 font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-3.5 [&::-webkit-details-marker]:hidden" aria-label={uitleg}>
        {teken}
        <span aria-hidden="true">{aantal}</span>
      </summary>
      <p className="absolute top-full left-0 z-10 mt-1 w-max max-w-56 rounded-lg border bg-popover px-2.5 py-1.5 text-xs font-normal text-popover-foreground shadow-md">{uitleg}</p>
    </details>
  );
}

/**
 * Wie een kaart draagt, als rondje dat je enkel leest: de letter in de kleur
 * van de persoon, twee figuurtjes voor samen, het sterretje voor de assistent
 * en een vraagteken als niemand het draagt. Voor lange lijsten, waar een knop
 * per rij te zwaar is; kiezen doe je op de kaart zelf.
 */
export function Dragerteken({ soort, naam, kleur }: { soort: "persoon" | "samen" | "hub" | "niemand"; naam: string; kleur?: "jan" | "sandra" | null }) {
  const klasse =
    soort === "hub"
      ? "bg-primary text-primary-foreground"
      : soort === "niemand"
        ? "border border-dashed border-let-op/60 bg-let-op-zacht text-let-op"
        : kleur === "jan"
          ? "border border-jan/30 bg-jan-zacht text-jan"
          : kleur === "sandra"
            ? "border border-sandra/30 bg-sandra-zacht text-sandra"
            : "bg-secondary text-secondary-foreground";
  return (
    <span title={soort === "niemand" ? "Niemand draagt dit nog" : `${naam} draagt dit`} className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full font-heading text-xs font-bold", klasse)}>
      <span className="sr-only">{soort === "niemand" ? "Niemand draagt dit nog" : `${naam} draagt dit`}</span>
      <span aria-hidden="true">{soort === "hub" ? <Sparkles className="size-3.5" /> : soort === "samen" ? <Users className="size-3.5" /> : soort === "niemand" ? "?" : naam.slice(0, 1).toUpperCase()}</span>
    </span>
  );
}
