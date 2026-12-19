import { Monitor, Moon, Sun } from "lucide-react";

import { zetWeergaveActie } from "@/app/weergave-actie";
import { WEERGAVEN, WEERGAVENAMEN, type Weergave } from "@/lib/weergave";
import { cn } from "@/lib/utils";

const TEKENS = { toestel: Monitor, licht: Sun, donker: Moon } as const;

/**
 * Drie knopjes naast elkaar: zoals het toestel, licht of donker. De keuze
 * geldt voor dit toestel.
 */
export function Weergavekeuze({ nu, className }: { nu: Weergave; className?: string }) {
  return (
    <div role="group" aria-label="Weergave" className={cn("inline-flex w-fit gap-0.5 rounded-full border bg-card p-0.5", className)}>
      {WEERGAVEN.map((weergave) => {
        const Teken = TEKENS[weergave];
        return (
          <form key={weergave} action={zetWeergaveActie}>
            <input type="hidden" name="weergave" value={weergave} />
            <button
              type="submit"
              aria-pressed={nu === weergave}
              aria-label={`Weergave: ${WEERGAVENAMEN[weergave].toLowerCase()}`}
              title={WEERGAVENAMEN[weergave]}
              className={cn(
                "grid h-8 w-10 place-items-center rounded-full text-muted-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                nu === weergave && "bg-secondary text-secondary-foreground",
              )}
            >
              <Teken className="size-4" aria-hidden="true" />
            </button>
          </form>
        );
      })}
    </div>
  );
}
