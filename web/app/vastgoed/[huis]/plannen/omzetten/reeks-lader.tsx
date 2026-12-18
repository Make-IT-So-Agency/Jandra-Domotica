"use client";

import dynamic from "next/dynamic";

import { Melding } from "@/components/jandra/melding";

/** Alles omzetten leest de PDF's met pdf.js, en dat hoort enkel in de browser. */
export const ReeksLader = dynamic(() => import("./reeks"), {
  ssr: false,
  loading: () => <Melding soort="info">De grondplannen laden…</Melding>,
});
