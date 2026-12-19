"use client";

import { SmilePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Icoonknop } from "@/components/jandra/icoonknop";
import { EMOJI, EMOJINAMEN } from "@/lib/gezin/berichtreacties";
import { cn } from "@/lib/utils";

import { reageerOpBerichtActie } from "./stroom-acties";

/**
 * Het gezichtje onder een ballon: klapt een rijtje emoji open. Eén tik zet je
 * reactie; dezelfde emoji nog eens haalt ze weg.
 */
export function Reactieknop({ bericht, mijn, kant }: { bericht: string; /** De emoji die je nu al op dit bericht zette. */ mijn: string | null; kant: "ik" | "ander" }) {
  const [open, setOpen] = useState(false);
  const vak = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const buiten = (gebeurtenis: PointerEvent) => {
      if (!vak.current?.contains(gebeurtenis.target as Node)) setOpen(false);
    };
    const toets = (gebeurtenis: KeyboardEvent) => {
      if (gebeurtenis.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", buiten);
    document.addEventListener("keydown", toets);
    return () => {
      document.removeEventListener("pointerdown", buiten);
      document.removeEventListener("keydown", toets);
    };
  }, [open]);

  return (
    <span ref={vak} className="relative inline-flex">
      <Icoonknop type="button" wat="Reageer met een emoji" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((was) => !was)}>
        <SmilePlus />
      </Icoonknop>
      {open ? (
        <div role="menu" aria-label="Kies een emoji" className={cn("absolute bottom-full z-30 mb-1 flex gap-0.5 rounded-full border bg-popover p-1 shadow-md", kant === "ik" ? "right-0" : "left-0")}>
          {EMOJI.map((emoji) => (
            <form
              key={emoji}
              action={async (gegevens) => {
                setOpen(false);
                await reageerOpBerichtActie(gegevens);
              }}
            >
              <input type="hidden" name="bericht" value={bericht} />
              <input type="hidden" name="emoji" value={emoji} />
              <button
                type="submit"
                role="menuitem"
                className={cn("grid size-10 place-items-center rounded-full text-xl leading-none outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50", mijn === emoji && "bg-secondary")}
                aria-label={mijn === emoji ? `Haal je reactie weg: ${EMOJINAMEN[emoji]}` : `Reageer met ${EMOJINAMEN[emoji]}`}
                title={EMOJINAMEN[emoji]}
              >
                {emoji}
              </button>
            </form>
          ))}
        </div>
      ) : null}
    </span>
  );
}
