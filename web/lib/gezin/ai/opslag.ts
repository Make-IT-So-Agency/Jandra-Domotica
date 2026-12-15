import "server-only";

import { db } from "@/lib/supabase";

import { volledigeInstellingen, type Instelling, type Verbruikslog, type Verbruiksrij } from "./soorten";

/** De instelling per soort werk; wat ontbreekt of niet meer bestaat, wordt de standaard. */
export async function lijstInstellingen(): Promise<Instelling[]> {
  const { data, error } = await db().from("gezin_ai_instellingen").select("werk, dienst, model, inspanning");
  if (error) throw new Error(`De instellingen van de AI-dienst lezen mislukt: ${error.message}`);
  return volledigeInstellingen((data ?? []) as Partial<Instelling>[]);
}

export async function bewaarInstellingen(instellingen: Instelling[]): Promise<void> {
  const { error } = await db().from("gezin_ai_instellingen").upsert(instellingen, { onConflict: "werk" });
  if (error) throw new Error(`De instellingen van de AI-dienst bewaren mislukt: ${error.message}`);
}

export async function logVerbruik(regel: Verbruikslog): Promise<void> {
  const { error } = await db().from("gezin_ai_verbruik").insert(regel);
  if (error) throw new Error(error.message);
}

/** Het verbruik per dag, model en soort werk, vanaf een dag (JJJJ-MM-DD, in België). */
export async function lijstVerbruik(sinds: string): Promise<Verbruiksrij[]> {
  const { data, error } = await db().rpc("gezin_ai_verbruik_per_dag", { p_sinds: sinds });
  if (error) throw new Error(`Het verbruik van de AI-dienst lezen mislukt: ${error.message}`);
  return (data ?? []) as Verbruiksrij[];
}
