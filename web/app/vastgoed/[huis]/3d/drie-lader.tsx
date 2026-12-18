"use client";

import dynamic from "next/dynamic";

import { cn } from "@/lib/utils";

import { VAK, VAK_OP_PAGINA } from "./drie-opmaak";

/**
 * Laadt het 3D-scherm enkel in de browser: three.js tekent met WebGL, en dat
 * bestaat niet op de server. Zo zit three.js ook enkel in de bundel van deze
 * pagina.
 */
export const DrieLader = dynamic(() => import("./drie"), {
  ssr: false,
  loading: () => (
    <div className={cn(VAK, VAK_OP_PAGINA)}>
      <p className="p-[16px] text-[13px] text-muted-foreground">Het huis opbouwen…</p>
    </div>
  ),
});
