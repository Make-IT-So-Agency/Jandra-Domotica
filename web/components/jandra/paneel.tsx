import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Een vak met een titel: de gewone verpakking van een blok inhoud op een pagina. */
export function Paneel({ titel, uitleg, actie, children, className, id }: { titel?: string; uitleg?: ReactNode; actie?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={cn("rounded-xl border bg-card p-4 shadow-xs breed:p-5", className)} aria-labelledby={titel && id ? id : undefined}>
      {titel ? (
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 id={id} className="font-heading text-lg leading-tight font-semibold">
              {titel}
            </h2>
            {uitleg ? <p className="mt-1 text-sm text-muted-foreground">{uitleg}</p> : null}
          </div>
          {actie}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** De kop van een pagina: terug, de titel, en één regel eronder. */
export function Paginakop({ terug, titel, onder }: { terug?: ReactNode; titel: string; onder?: ReactNode }) {
  return (
    <header className="flex flex-col gap-1.5">
      {terug}
      <h1 className="font-heading text-3xl leading-tight font-bold tracking-tight breed:text-4xl">{titel}</h1>
      {onder ? <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">{onder}</div> : null}
    </header>
  );
}

/** Eén regel in een formulier dat per veld bewaart: links de naam, rechts het veld en zijn knop. */
export function Veldrij({ naam, voor, children }: { naam: string; voor?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5 py-3 first:pt-0 last:pb-0 breed:grid-cols-[9rem_1fr] breed:items-center breed:gap-4">
      {voor ? (
        <label htmlFor={voor} className="text-sm font-semibold">
          {naam}
        </label>
      ) : (
        <span className="text-sm font-semibold">{naam}</span>
      )}
      <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/** Een lijstje van naam en waarde, zoals de feiten van een kaart. */
export function Feiten({ rijen }: { rijen: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
      {rijen.map(([naam, waarde]) => (
        <div key={naam} className="contents">
          <dt className="text-muted-foreground">{naam}</dt>
          <dd className="m-0 font-medium">{waarde}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Iets dat dichtgeklapt begint: de titel is de knop, de inhoud verschijnt eronder. */
export function Uitklap({ titel, children }: { titel: ReactNode; children: ReactNode }) {
  return (
    <details className="group/uitklap">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <span className="transition-transform group-open/uitklap:rotate-90" aria-hidden="true">
          ›
        </span>
        {titel}
      </summary>
      <div className="mt-2 flex flex-col gap-3">{children}</div>
    </details>
  );
}

/** Een veld met zijn naam erboven, voor een gewoon formulier. */
export function Veld({ naam, voor, uitleg, children }: { naam: string; voor: string; uitleg?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={voor} className="text-sm font-semibold">
        {naam}
      </label>
      {children}
      {uitleg ? <p className="text-xs text-muted-foreground">{uitleg}</p> : null}
    </div>
  );
}
