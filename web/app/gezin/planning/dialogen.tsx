"use client";

import { MessageCircleQuestion, Pause } from "lucide-react";
import { useState } from "react";

import { Veld } from "@/components/jandra/paneel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

import { stelVraagActie, zetPauzeActie } from "../vandaag/acties";

const icoonknop = "grid size-10 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50";

/** Een vraag aan de andere volwassene, voor een ja of een nee. */
export function Vraagdialoog({ anderen }: { anderen: { id: string; naam: string }[] }) {
  const [open, setOpen] = useState(false);
  const namen = anderen.map((persoon) => persoon.naam).join(" of ");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className={icoonknop} aria-label={`Iets vragen aan ${namen}`} title={`Iets vragen aan ${namen}`}>
        <MessageCircleQuestion className="size-5" aria-hidden="true" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Iets vragen aan {namen}</DialogTitle>
          <DialogDescription>De vraag komt in de planning van de ander en in de eerstvolgende melding. Antwoordt er na twee dagen niemand, dan zie jij dat hier.</DialogDescription>
        </DialogHeader>
        <form action={stelVraagActie} onSubmit={() => setOpen(false)} className="flex flex-col gap-3">
          {anderen.length === 1 ? (
            <input type="hidden" name="aan" value={anderen[0].id} />
          ) : (
            <Veld naam="Aan wie" voor="aan">
              <NativeSelect id="aan" name="aan">
                {anderen.map((persoon) => (
                  <NativeSelectOption key={persoon.id} value={persoon.id}>
                    {persoon.naam}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Veld>
          )}
          <Veld naam="Je vraag, voor een ja of een nee" voor="vraag">
            <Input id="vraag" name="vraag" maxLength={500} placeholder="Kan jij dinsdag Finn naar het zwemmen brengen?" required />
          </Veld>
          <Button type="submit" className="self-end">
            Vragen
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Even pauze: zolang ze loopt, komt er niets nieuws bij en zwijgt wat er stond. */
export function Pauzedialoog({ taken, dag, assistent }: { taken: { id: string; naam: string }[]; dag: string; assistent: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className={icoonknop} aria-label="Even pauze" title="Even pauze">
        <Pause className="size-5" aria-hidden="true" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Even pauze</DialogTitle>
          <DialogDescription>Ziek, op reis, of even genoeg: zolang een pauze loopt, zet {assistent} niets nieuws klaar en zwijgt wat er stond. Niets gaat verloren. Een pauze geldt voor iedereen.</DialogDescription>
        </DialogHeader>
        <form action={zetPauzeActie} onSubmit={() => setOpen(false)} className="flex flex-col gap-3">
          <Veld naam="Wat" voor="wat">
            <NativeSelect id="wat" name="wat" defaultValue="gezin">
              <NativeSelectOption value="gezin">Het hele gezin</NativeSelectOption>
              {taken.map((taak) => (
                <NativeSelectOption key={taak.id} value={taak.id}>
                  {taak.naam}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Veld>
          <div className="grid grid-cols-2 gap-3">
            <Veld naam="Vanaf" voor="van">
              <Input id="van" name="van" type="date" defaultValue={dag} min={dag} required />
            </Veld>
            <Veld naam="Tot en met" voor="tot" uitleg="Leeg: tot je ze opheft.">
              <Input id="tot" name="tot" type="date" min={dag} />
            </Veld>
          </div>
          <Button type="submit" className="self-end">
            Pauze aanzetten
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
