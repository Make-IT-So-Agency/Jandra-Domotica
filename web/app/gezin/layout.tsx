import type { ReactNode } from "react";

import { leesHub } from "@/lib/gezin/assistent-opslag";

import { Hubnaamgever } from "./hubnaam";
import { Snelbericht } from "./snelbericht";

/** Alle pagina's van Gezin: ze kennen de naam van de assistent, en onderaan staat altijd de weg naar het invoerveld. */
export default async function Gezinslayout({ children }: { children: ReactNode }) {
  const hub = await leesHub();
  return (
    <Hubnaamgever hub={hub}>
      {children}
      <Snelbericht />
    </Hubnaamgever>
  );
}
