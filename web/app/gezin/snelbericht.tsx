"use client";

import { SendHorizontal } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { STROOM } from "@/lib/gezin/stroom";

/**
 * Op elke pagina van Gezin behalve het gesprek zelf: één tik naar het
 * invoerveld. Het ziet eruit als het invoerveld van het gesprek, zodat je het
 * overal herkent; typen doe je daar.
 */
export function Snelbericht() {
  const pad = usePathname();
  if (pad === STROOM) return null;
  return (
    <div className="ui sticky bottom-[calc(54px+max(4px,env(safe-area-inset-bottom)))] z-20 -mx-4 mt-6 max-w-[calc(760px+2rem)] border-t bg-background px-4 py-2 breed:bottom-0 breed:mx-0 breed:max-w-[760px] breed:border-t-0 breed:px-0 breed:pt-2 breed:pb-3.5">
      <Link href={`${STROOM}#bericht`} aria-label="Zeg iets in het gesprek" className="flex items-center gap-1 rounded-2xl border bg-vlak p-1.5 pl-4 text-base text-muted-foreground no-underline outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30">
        <span className="min-w-0 flex-1 truncate">Zeg iets…</span>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground" aria-hidden="true">
          <SendHorizontal className="size-5" />
        </span>
      </Link>
    </div>
  );
}
