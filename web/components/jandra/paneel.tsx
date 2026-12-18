import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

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
export function Feiten({ rijen }: { rijen: [string, ReactNode][] }) {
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
    <div className="flex min-w-0 flex-col gap-1.5 [&_[data-slot=native-select-wrapper]]:w-full">
      <label htmlFor={voor} className="text-sm font-semibold">
        {naam}
      </label>
      {children}
      {uitleg ? <p className="text-xs text-muted-foreground">{uitleg}</p> : null}
    </div>
  );
}

/** Een vinkje met zijn tekst ernaast, voor in een formulier. */
export function Vinkveld({ children, gevaar, ...rest }: { children: ReactNode; gevaar?: boolean } & Omit<ComponentProps<"input">, "type" | "className" | "children">) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium">
      <input type="checkbox" className={cn("size-4.5 shrink-0", gevaar ? "accent-(--fout)" : "accent-(--accent)")} {...rest} />
      {children}
    </label>
  );
}

/** Een rij keuzes waarvan er één actief is, als links: een filter of een schakelaar tussen twee weergaven. */
export function Keuzebalk({ wat, keuzes }: { wat: string; keuzes: { href: string; naam: string; actief: boolean }[] }) {
  return (
    <nav aria-label={wat} className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] breed:mx-0 breed:flex-wrap breed:px-0">
      {keuzes.map((keuze) => (
        <Link
          key={keuze.href}
          href={keuze.href}
          aria-current={keuze.actief ? "page" : undefined}
          className={cn(
            "inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-semibold transition-colors",
            keuze.actief ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          {keuze.naam}
        </Link>
      ))}
    </nav>
  );
}

/** Eén cijfer met zijn naam erboven en wat uitleg eronder. */
export function Tegel({ naam, waarde, kleur, children, klein, className }: { naam: string; waarde?: ReactNode; kleur?: "jan" | "sandra" | null; children?: ReactNode; /** Een waarde in woorden in plaats van een cijfer. */ klein?: boolean; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5 rounded-xl border bg-card p-4 shadow-xs", kleur === "jan" && "border-jan/30 bg-jan-zacht/50", kleur === "sandra" && "border-sandra/30 bg-sandra-zacht/50", className)}>
      <span className={cn("text-xs font-bold tracking-wide uppercase", kleur === "jan" ? "text-jan" : kleur === "sandra" ? "text-sandra" : "text-muted-foreground")}>{naam}</span>
      {waarde !== undefined ? <span className={cn("font-heading leading-tight font-bold tabular-nums", klein ? "text-lg" : "text-3xl")}>{waarde}</span> : null}
      {children ? <div className="flex flex-col text-xs text-muted-foreground">{children}</div> : null}
    </div>
  );
}

/** De link terug naar de pagina erboven, boven een titel. */
export function Teruglink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
      <span aria-hidden="true">←</span>
      {children}
    </Link>
  );
}

/** Een naam of woord met een kruisje ernaast om het weg te halen. */
export function Fiche({ children, weg }: { children: ReactNode; weg?: ReactNode }) {
  return <li className="inline-flex min-h-8 items-center gap-0.5 rounded-full border bg-vlak py-0.5 pr-1 pl-3 text-sm">{children}{weg}</li>;
}

/** Een titel boven een stuk inhoud dat geen eigen vak heeft. */
export function Tussenkop({ children }: { children: ReactNode }) {
  return <h2 className="mt-2 font-heading text-lg leading-tight font-semibold">{children}</h2>;
}

/** Genummerde stappen, voor een uitleg die je in volgorde doorloopt. */
export function Stappen({ children }: { children: ReactNode }) {
  return <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-muted-foreground marker:font-semibold [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:break-all [&_strong]:break-all [&_strong]:text-foreground">{children}</ol>;
}

/** Een paar knoppen naast elkaar, die naar een volgende regel gaan als ze niet passen. */
export function Knoppenrij({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-2", className)}>{children}</div>;
}

/** Een paar velden naast elkaar: op een smal scherm onder elkaar. `kolommen` zegt hoeveel er op een breed scherm naast elkaar staan. */
export function Veldenrij({ children, kolommen = 2 }: { children: ReactNode; kolommen?: 2 | 3 | 4 }) {
  return <div className={cn("grid grid-cols-1 items-start gap-3", kolommen === 2 && "sm:grid-cols-2", kolommen === 3 && "sm:grid-cols-2 breed:grid-cols-3", kolommen === 4 && "sm:grid-cols-2 breed:grid-cols-4")}>{children}</div>;
}

/** Wat er staat als een lijst of tabel nog leeg is. */
export function Leeg({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** Een korte uitleg onder een veld, een titel of een blok. */
export function Hulp({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-xs text-muted-foreground", className)}>{children}</p>;
}

/** Een rij tegels met cijfers: twee naast elkaar op een gsm, meer op een breed scherm. */
export function Tegels({ children, kolommen = 3 }: { children: ReactNode; kolommen?: 2 | 3 | 4 }) {
  return <div className={cn("grid grid-cols-2 gap-3", kolommen === 3 && "breed:grid-cols-3", kolommen === 4 && "breed:grid-cols-4")}>{children}</div>;
}

/** De gewone verpakking van een pagina die met de bouwstenen gemaakt is. `breed` voor een pagina met brede tabellen. */
export function Pagina({ children, breed }: { children: ReactNode; breed?: boolean }) {
  return <div className={cn("ui flex flex-col gap-4 pt-4", breed ? "max-w-[1100px]" : "max-w-[760px]")}>{children}</div>;
}
