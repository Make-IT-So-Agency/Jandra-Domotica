"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Wiekeuze } from "@/components/jandra/wiekeuze";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Toaster } from "@/components/ui/sonner";

/** De bouwstenen die pas iets tonen als je erop tikt: hier kan je ze proberen. Er wordt niets bewaard. */
export function Wiekeuzeproef() {
  const [nu, setNu] = useState("");
  return (
    <Wiekeuze
      wat="Wie draagt het"
      nu={nu}
      keuzes={[
        { waarde: "jan", naam: "Jan", kleur: "jan" },
        { waarde: "sandra", naam: "Sandra", kleur: "sandra" },
        { waarde: "samen", naam: "Samen" },
        { waarde: "", naam: "Niemand" },
      ]}
      kies={async (waarde) => setNu(waarde)}
    />
  );
}

export function Dialoogproef() {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>Open een dialoog</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Kaart wissen?</DialogTitle>
          <DialogDescription>Wissen is echt weg. Dit is een voorbeeld: er gebeurt niets.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Toch niet</DialogClose>
          <DialogClose render={<Button variant="destructive" />}>Wissen</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function Briefjeproef() {
  return (
    <>
      <Button variant="outline" onClick={() => toast("Bewaard", { description: "Dit briefje verdwijnt vanzelf." })}>
        Toon een briefje
      </Button>
      <Toaster />
    </>
  );
}
