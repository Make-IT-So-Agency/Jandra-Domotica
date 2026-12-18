"use client";

import dynamic from "next/dynamic";

import { laadregel } from "./punten-opmaak";

/** Het plan met de punten leest de PDF met pdf.js, en dat hoort enkel in de browser. */
export const PuntenLader = dynamic(() => import("./puntenplan"), {
  ssr: false,
  loading: () => <div className={laadregel}>Plan laden…</div>,
});
