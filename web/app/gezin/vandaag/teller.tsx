"use client";

import { useEffect } from "react";

/**
 * Zet het cijfer op het icoon van de app gelijk met wat er nu open staat.
 * Niet elk toestel kent dat; waar het niet bestaat, gebeurt er niets.
 */
export function Teller({ aantal }: { aantal: number }) {
  useEffect(() => {
    const browser = navigator as Navigator & { setAppBadge?: (aantal: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (!browser.setAppBadge || !browser.clearAppBadge) return;
    (aantal > 0 ? browser.setAppBadge(aantal) : browser.clearAppBadge()).catch(() => {});
  }, [aantal]);
  return null;
}
