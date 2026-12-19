import { Lock } from "lucide-react";

import { cn } from "@/lib/utils";

import type { Tekenkleur } from "./persoonsteken";

const RAND: Record<Tekenkleur | "geen", string> = {
  jan: "border-jan",
  sandra: "border-sandra",
  assistent: "border-primary",
  geen: "border-muted-foreground",
} as Record<Tekenkleur | "geen", string>;

const NAAM: Record<Tekenkleur | "geen", string> = {
  jan: "text-jan",
  sandra: "text-sandra",
  assistent: "text-primary",
  geen: "text-foreground",
} as Record<Tekenkleur | "geen", string>;

/**
 * Het bericht waarop geantwoord wordt, klein bovenaan in de ballon: de naam in
 * de kleur van wie het schreef en hoogstens twee regels. Met een `href`
 * springt een tik naar het oorspronkelijke bericht.
 */
export function Citaatblok({ naam, kleur, tekst, href, prive, gewist, className }: { naam?: string; kleur?: Tekenkleur | null; tekst?: string; href?: string; prive?: boolean; gewist?: boolean; className?: string }) {
  const soort = (kleur ?? "geen") as Tekenkleur | "geen";
  const vorm = cn("flex min-w-0 flex-col rounded-md border-l-[3px] bg-foreground/[0.06] px-2.5 py-1 text-[0.8rem] leading-snug text-muted-foreground no-underline", gewist ? "border-muted-foreground/50" : (RAND[soort] ?? RAND.geen), className);
  if (gewist) return <p className={cn(vorm, "italic")}>Dit bericht is gewist</p>;
  const inhoud = (
    <>
      <span className={cn("flex items-center gap-1 font-heading text-xs font-bold", NAAM[soort] ?? NAAM.geen)}>
        {naam}
        {prive ? <Lock className="size-3" aria-label="enkel voor jou" /> : null}
      </span>
      <span className="line-clamp-2 [overflow-wrap:anywhere]">{tekst}</span>
    </>
  );
  return href ? (
    <a href={href} className={cn(vorm, "outline-none hover:bg-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/50")} aria-label={`Antwoord op ${naam}: ${tekst}. Ga naar dat bericht.`}>
      {inhoud}
    </a>
  ) : (
    <div className={vorm}>{inhoud}</div>
  );
}
