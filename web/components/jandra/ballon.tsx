import { Lock } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { Persoonsteken, type Tekenkleur } from "./persoonsteken";

/**
 * Eén bericht in een gesprek. Van jezelf staat het rechts in de accentkleur,
 * van een ander of de assistent links met een rondje ervoor. De naam staat
 * bovenaan in de ballon, het uur onderaan: geen losse regel eronder nodig.
 */
export function Ballon({
  id,
  citaat,
  reacties,
  kant,
  naam,
  kleur,
  tijd,
  prive,
  noot,
  acties,
  naast,
  rechts,
  children,
}: {
  /** Het nummer van het bericht: een citaat elders in het gesprek kan ernaartoe springen. */
  id?: string;
  /** Het bericht waarop dit een antwoord is, bovenaan in de ballon. */
  citaat?: ReactNode;
  /** De emoji waarmee op dit bericht gereageerd is: een rijtje dat net over de onderrand van de ballon hangt. */
  reacties?: ReactNode;
  kant: "ik" | "ander";
  naam?: string;
  kleur?: Tekenkleur | null;
  tijd?: string;
  /** Enkel voor wie kijkt: een stippellijn en een slotje. */
  prive?: boolean;
  /** Eén korte regel onder de ballon, zoals "wordt gelezen…". */
  noot?: ReactNode;
  /** Knoppen bij het bericht; ze staan naast de ballon. */
  acties?: ReactNode;
  /** Kleine tekens net na de naam, zoals wat er onthouden is. */
  naast?: ReactNode;
  /** Eén korte regel rechts op de regel van de naam. */
  rechts?: ReactNode;
  children: ReactNode;
}) {
  const ik = kant === "ik";
  return (
    <li id={id} className={cn("group/ballon flex scroll-mt-24 items-end gap-2 [&:target_.ballonvlak]:ring-3 [&:target_.ballonvlak]:ring-ring/60", ik && "flex-row-reverse")}>
      {ik ? null : <Persoonsteken naam={naam ?? "?"} kleur={kleur} className="mb-5" />}
      <div className={cn("flex min-w-0 max-w-[88%] flex-col gap-1 breed:max-w-[78%]", ik ? "items-end" : "items-start")}>
        <div
          className={cn(
            "ballonvlak min-w-0 max-w-full rounded-2xl px-3.5 py-2.5 text-[0.95rem] leading-relaxed shadow-xs",
            ik ? "rounded-br-md bg-secondary text-secondary-foreground" : "rounded-bl-md border bg-card text-card-foreground",
            prive && "border border-dashed border-let-op/60 bg-let-op-zacht/50",
          )}
        >
          {!ik && naam ? (
            <div className="mb-0.5 flex min-h-5 items-center gap-2 text-xs">
              <p className={cn("shrink-0 font-bold whitespace-nowrap", kleur === "jan" ? "text-jan" : kleur === "sandra" ? "text-sandra" : "text-primary")}>{naam}</p>
              {naast}
              {rechts ? <span className="ml-auto line-clamp-1 min-w-0 text-right text-muted-foreground [overflow-wrap:anywhere]">{rechts}</span> : null}
            </div>
          ) : null}
          {citaat ? <div className="mt-0.5 mb-1.5 flex">{citaat}</div> : null}
          <div className="flex flex-col gap-2 [overflow-wrap:anywhere]">{children}</div>
        </div>
        {reacties ? <div className="relative z-10 -mt-2.5 px-2">{reacties}</div> : null}
        <div className={cn("flex min-h-5 items-center gap-2 px-1 text-xs text-muted-foreground", ik && "flex-row-reverse")}>
          <span className="flex items-center gap-1">
            {prive ? <Lock className="size-3" aria-hidden="true" /> : null}
            {prive ? <span>enkel voor jou · </span> : null}
            {tijd}
            {noot ? <span> · {noot}</span> : null}
          </span>
          {acties ? <span className="flex items-center gap-0.5 breed:opacity-0 breed:transition-opacity breed:group-focus-within/ballon:opacity-100 breed:group-hover/ballon:opacity-100">{acties}</span> : null}
        </div>
      </div>
    </li>
  );
}

/** De streep tussen twee dagen in een gesprek. */
export function Dagscheiding({ children }: { children: ReactNode }) {
  return (
    <li className="my-1 flex items-center gap-3 text-xs font-semibold text-muted-foreground" role="separator">
      <span className="h-px flex-1 bg-border" />
      <span className="rounded-full border bg-card px-3 py-1">{children}</span>
      <span className="h-px flex-1 bg-border" />
    </li>
  );
}

/** Een kopje in een ballon, boven een lijstje kaarten. */
export function Ballonkop({ children, letOp }: { children: ReactNode; letOp?: boolean }) {
  return <h3 className={cn("mt-1 text-xs font-bold tracking-wide uppercase", letOp ? "text-let-op" : "text-muted-foreground")}>{children}</h3>;
}
