"use client";

import dynamic from "next/dynamic";

import { Hulp, Paneel } from "@/components/jandra/paneel";

/**
 * Laadt het inlezen van een dossier enkel in de browser: het leest de PDF met
 * pdf.js, en dat hoort niet op de server.
 */
export const DossierLader = dynamic(() => import("./dossier"), {
  ssr: false,
  loading: () => (
    <Paneel>
      <Hulp>Laden…</Hulp>
    </Paneel>
  ),
});
