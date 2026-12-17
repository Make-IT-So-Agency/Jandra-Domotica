import type { ReactNode } from "react";

import { Snelbericht } from "./snelbericht";

/** Alle pagina's van Gezin: onderaan staat altijd de weg naar het invoerveld. */
export default function Gezinslayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Snelbericht />
    </>
  );
}
