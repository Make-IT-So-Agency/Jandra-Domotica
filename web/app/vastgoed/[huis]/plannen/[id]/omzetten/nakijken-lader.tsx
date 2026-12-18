"use client";

import dynamic from "next/dynamic";

import { cn } from "@/lib/utils";

import { PLANHOOGTE, PLANVAK, PLAN_LEEG } from "../../plan-opmaak";

/** Het nakijkscherm leest de PDF met pdf.js, en dat hoort enkel in de browser. */
export const NakijkenLader = dynamic(() => import("./nakijken"), {
  ssr: false,
  loading: () => <div className={cn(PLANVAK, PLANHOOGTE, PLAN_LEEG)}>Plan laden…</div>,
});
