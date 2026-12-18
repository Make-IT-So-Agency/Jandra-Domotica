"use client";

import { createContext, useContext, type ReactNode } from "react";

import { STANDAARD_HUB, type Hub } from "@/lib/gezin/assistent";

const Hubnaam = createContext<Hub>(STANDAARD_HUB);

/** Geeft de naam van de assistent door aan de onderdelen die in de browser draaien. */
export function Hubnaamgever({ hub, children }: { hub: Hub; children: ReactNode }) {
  return <Hubnaam.Provider value={hub}>{children}</Hubnaam.Provider>;
}

/** Hoe de assistent heet. Buiten Gezin, waar niemand hem een naam gaf: "de hub". */
export function useHub(): Hub {
  return useContext(Hubnaam);
}
