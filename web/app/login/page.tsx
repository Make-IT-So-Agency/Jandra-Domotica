import { redirect } from "next/navigation";

import { auth, signIn } from "@/auth";
import { Melding } from "@/components/jandra/melding";
import { Button } from "@/components/ui/button";

import { WisPlancache } from "./wis-plancache";

export default async function Inloggen({
  searchParams,
}: {
  searchParams: Promise<{ volgende?: string; error?: string }>;
}) {
  const sessie = await auth();
  if (sessie?.user) redirect("/");

  const { volgende, error } = await searchParams;

  return (
    // Buiten het menu: zelf de klasse ui, en gecentreerd op het scherm.
    <div className="ui flex min-h-[80vh] items-center justify-center p-6">
      <WisPlancache />
      <div className="flex w-full max-w-[380px] flex-col gap-6 rounded-xl border bg-card p-8 text-center shadow-xs">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-heading text-3xl leading-tight font-bold tracking-tight">Jandra</h1>
          <p className="text-sm text-muted-foreground">Meld je aan met het Google-account dat toegang heeft gekregen.</p>
        </div>

        {error ? (
          <div className="text-left">
            <Melding soort="fout">
              {error === "AccessDenied"
                ? "Dit account heeft geen toegang. Voeg het adres toe aan TOEGELATEN_EMAILS."
                : "Aanmelden is niet gelukt. Probeer het opnieuw."}
            </Melding>
          </div>
        ) : null}

        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: volgende || "/" });
          }}
        >
          <Button type="submit" className="w-full">
            Aanmelden met Google
          </Button>
        </form>
      </div>
    </div>
  );
}
