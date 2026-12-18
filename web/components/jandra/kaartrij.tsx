import { ExternalLink } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Een kaart uit het geheugen als rij: de titel als link, één regel eronder,
 * wie het draagt als knopje, en rechts de knoppen. In een ballon, in "Open
 * voor jou" en overal waar een kaart genoemd wordt.
 */
export function Kaartrij({
  titel,
  href,
  onder,
  wie,
  citaat,
  links = [],
  acties,
  knoppen,
  plat,
  vlag,
  children,
}: {
  titel: string;
  href?: string;
  onder?: string;
  /** Het knopje met wie het draagt. */
  wie?: ReactNode;
  citaat?: string;
  links?: { url: string; tekst: string }[];
  /** Icoonknoppen rechts bovenaan. */
  acties?: ReactNode;
  /** Knoppen met tekst, onder de titel. */
  knoppen?: ReactNode;
  /** Zonder kader: voor een lijst die zelf al lijnen heeft. */
  plat?: boolean;
  /** Een label naast de titel, zoals "te laat". */
  vlag?: ReactNode;
  /** Meer uitleg, onder de titel. */
  children?: ReactNode;
}) {
  return (
    <li className={cn("flex flex-col gap-2", plat ? "py-3 first:pt-0 last:pb-0" : "rounded-xl border bg-vlak p-3")}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {href ? (
            <Link href={href} className="font-heading text-[0.95rem] leading-snug font-semibold underline-offset-4 hover:underline">
              {titel}
            </Link>
          ) : (
            <span className="font-heading text-[0.95rem] leading-snug font-semibold">{titel}</span>
          )}
          {vlag ? <span className="ml-2 inline-flex align-middle">{vlag}</span> : null}
          {onder ? <p className="mt-0.5 text-xs text-muted-foreground">{onder}</p> : null}
          {children ? <div className="mt-1.5 text-sm">{children}</div> : null}
        </div>
        {acties ? <div className="-mt-1 -mr-1 flex shrink-0 items-center">{acties}</div> : null}
      </div>
      {citaat ? <q className="border-l-2 border-border pl-2.5 text-xs text-muted-foreground italic">{citaat}</q> : null}
      {wie || knoppen || links.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {wie}
          {knoppen}
          {links.map((link) => (
            <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <ExternalLink aria-hidden="true" />
              {link.tekst}
            </a>
          ))}
        </div>
      ) : null}
    </li>
  );
}

/** De lijst rond een reeks kaartrijen. */
export function Kaartlijst({ children, plat }: { children: ReactNode; plat?: boolean }) {
  return <ul className={cn("flex flex-col", plat ? "divide-y" : "gap-2")}>{children}</ul>;
}
