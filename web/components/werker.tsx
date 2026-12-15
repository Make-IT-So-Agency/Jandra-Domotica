"use client";

import { useEffect } from "react";

/**
 * Start de service worker zodra iemand aangemeld is. Zonder hem kan een gsm
 * geen meldingen tonen en niets opvangen wat je vanuit een andere app deelt.
 */
export function Werker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
