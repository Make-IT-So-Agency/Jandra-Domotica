"use client";

import dynamic from "next/dynamic";

import { laadregel } from "../punten-opmaak";

/** Het plan met de leidingen leest de PDF met pdf.js, en dat hoort enkel in de browser. */
export const LeidingenLader = dynamic(() => import("./leidingenplan"), {
  ssr: false,
  loading: () => <div className={laadregel}>Plan laden…</div>,
});
