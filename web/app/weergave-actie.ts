"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { WEERGAVE_COOKIE, leesWeergave } from "@/lib/weergave";

/**
 * Kiest licht, donker of "zoals mijn toestel", voor dit toestel. Kan ook wie
 * niet aangemeld is: de knop staat ook op de loginpagina, en de keuze zegt
 * niets over het gezin.
 */
export async function zetWeergaveActie(formulier: FormData): Promise<void> {
  const weergave = leesWeergave(formulier.get("weergave"));
  const koekjes = await cookies();
  if (weergave === "toestel") koekjes.delete(WEERGAVE_COOKIE);
  else koekjes.set(WEERGAVE_COOKIE, weergave, { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  revalidatePath("/", "layout");
}
