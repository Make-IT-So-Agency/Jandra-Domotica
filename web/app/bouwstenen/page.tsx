import { Lock, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import { GeenToegang } from "@/components/geen-toegang";
import { Ballon, Ballonkop, Dagscheiding } from "@/components/jandra/ballon";
import { Icoonknop } from "@/components/jandra/icoonknop";
import { Kaartlijst, Kaartrij } from "@/components/jandra/kaartrij";
import { Melding } from "@/components/jandra/melding";
import { Feiten, Paginakop, Paneel, Veldrij } from "@/components/jandra/paneel";
import { Persoonsteken } from "@/components/jandra/persoonsteken";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { magAiDienstBeheren } from "@/lib/rollen";
import { vereistGebruiker } from "@/lib/toegang";

import { Briefjeproef, Dialoogproef, Wiekeuzeproef } from "./proef";

export const metadata: Metadata = { title: "Bouwstenen" };

const KLEUREN: [string, string][] = [
  ["pagina", "bg-background"],
  ["kaart", "bg-card"],
  ["vlak", "bg-vlak"],
  ["accent", "bg-primary"],
  ["accent zacht", "bg-secondary"],
  ["let op", "bg-let-op"],
  ["let op zacht", "bg-let-op-zacht"],
  ["fout", "bg-destructive"],
  ["fout zacht", "bg-fout-zacht"],
  ["Jan", "bg-jan"],
  ["Jan zacht", "bg-jan-zacht"],
  ["Sandra", "bg-sandra"],
  ["Sandra zacht", "bg-sandra-zacht"],
];

function Stuk({ naam, waar, children }: { naam: string; waar: string; children: ReactNode }) {
  return (
    <Paneel titel={naam} id={`stuk-${naam.toLowerCase().replace(/[^a-z]+/g, "-")}`} uitleg={<code className="text-xs">{waar}</code>}>
      <div className="flex flex-col gap-4">{children}</div>
    </Paneel>
  );
}

const rij = "flex flex-wrap items-center gap-2";

/**
 * Alle bouwstenen op één pagina, zoals ze er in de app uitzien. Een nieuw
 * scherm wordt hiermee samengesteld en schrijft zelf geen opmaak. Ontbreekt er
 * iets, dan komt het eerst hier bij.
 */
export default async function Bouwstenenpagina() {
  const gebruiker = await vereistGebruiker();
  if (!magAiDienstBeheren(gebruiker)) return <GeenToegang wat="Bouwstenen" voor="de hoofdbeheerder" />;

  return (
    <div className="ui flex max-w-[860px] flex-col gap-4 pt-4">
      <Paginakop titel="Bouwstenen" onder="Waarmee de schermen van Jandra gebouwd worden. Wat je hier ziet, is wat je in de app krijgt." />

      <Stuk naam="Kleuren" waar="app/globals.css (de kleuren zelf) en app/stijl.css (hun namen voor de bouwstenen)">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {KLEUREN.map(([naam, klasse]) => (
            <li key={naam} className="flex items-center gap-2 text-xs">
              <span className={`size-8 shrink-0 rounded-lg border ${klasse}`} />
              {naam}
            </li>
          ))}
        </ul>
      </Stuk>

      <Stuk naam="Letters" waar="font-heading (Bricolage Grotesque) en font-sans (Atkinson Hyperlegible)">
        <p className="font-heading text-3xl font-bold tracking-tight">Titel van een pagina</p>
        <p className="font-heading text-lg font-semibold">Titel van een vak</p>
        <p className="text-base">Gewone tekst, zoals in een bericht. 0123456789</p>
        <p className="text-sm text-muted-foreground">Uitleg onder een veld of een titel.</p>
      </Stuk>

      <Stuk naam="Knoppen" waar="components/ui/button.tsx, components/jandra/icoonknop.tsx">
        <div className={rij}>
          <Button>Bewaren</Button>
          <Button variant="secondary">Tweede keus</Button>
          <Button variant="outline">Niet doen</Button>
          <Button variant="ghost">Stil</Button>
          <Button variant="destructive">Wissen</Button>
          <Button disabled>Uit</Button>
        </div>
        <div className={rij}>
          <Button size="lg">
            <Plus aria-hidden="true" />
            Groot
          </Button>
          <Button>Gewoon</Button>
          <Button size="sm">Klein</Button>
          <Button size="icon" aria-label="Voorbeeld">
            <Sparkles />
          </Button>
          <Icoonknop wat="Aanpassen">
            <Pencil />
          </Icoonknop>
          <Icoonknop wat="Enkel voor mij">
            <Lock />
          </Icoonknop>
          <Icoonknop wat="Wissen">
            <Trash2 />
          </Icoonknop>
        </div>
      </Stuk>

      <Stuk naam="Velden" waar="components/ui/input.tsx, textarea.tsx, native-select.tsx, switch.tsx en components/jandra/paneel.tsx (Veldrij)">
        <div className="divide-y">
          <Veldrij naam="Titel" voor="b-titel">
            <Input id="b-titel" defaultValue="Zwemmen Finn" className="min-w-40 flex-1" />
            <Button variant="outline" size="sm">
              Bewaren
            </Button>
          </Veldrij>
          <Veldrij naam="Wanneer" voor="b-wanneer">
            <Input id="b-wanneer" type="date" defaultValue="2026-12-22" className="w-auto" />
            <Input type="time" defaultValue="17:30" aria-label="Uur" className="w-auto" />
          </Veldrij>
          <Veldrij naam="Komt terug" voor="b-terug">
            <NativeSelect id="b-terug" defaultValue="week" className="w-auto">
              <NativeSelectOption value="">niet</NativeSelectOption>
              <NativeSelectOption value="week">elke week</NativeSelectOption>
              <NativeSelectOption value="maand">elke maand</NativeSelectOption>
            </NativeSelect>
          </Veldrij>
          <Veldrij naam="Uitleg" voor="b-uitleg">
            <Textarea id="b-uitleg" rows={2} placeholder="Zwemzak en handdoek mee" className="min-w-40 flex-1" />
          </Veldrij>
          <Veldrij naam="Meldingen">
            <Switch defaultChecked aria-label="Meldingen aan" />
          </Veldrij>
        </div>
      </Stuk>

      <Stuk naam="Labels en personen" waar="components/ui/badge.tsx, components/jandra/persoonsteken.tsx, wiekeuze.tsx">
        <div className={rij}>
          <Badge>nieuw</Badge>
          <Badge variant="secondary">bijgewerkt</Badge>
          <Badge variant="outline">elke week</Badge>
          <Badge variant="outline" className="border-let-op/40 bg-let-op-zacht text-let-op">
            <Lock aria-hidden="true" />
            enkel voor jou
          </Badge>
          <Badge variant="destructive">te laat</Badge>
        </div>
        <div className={rij}>
          <Persoonsteken naam="Jan" kleur="jan" />
          <Persoonsteken naam="Sandra" kleur="sandra" />
          <Persoonsteken naam="Finn" />
          <Persoonsteken naam="Assistent" kleur="assistent" />
          <Wiekeuzeproef />
        </div>
      </Stuk>

      <Stuk naam="Meldingen" waar="components/jandra/melding.tsx, components/ui/sonner.tsx, dialog.tsx">
        <Melding>Bewaard. De kaart is aangepast.</Melding>
        <Melding soort="let-op">De AI-dienst staat nog niet aan.</Melding>
        <Melding
          soort="fout"
          actie={
            <Button variant="outline" size="sm">
              Opnieuw
            </Button>
          }
        >
          Versturen mislukt. Kijk je verbinding na.
        </Melding>
        <div className={rij}>
          <Dialoogproef />
          <Briefjeproef />
        </div>
      </Stuk>

      <Stuk naam="Gesprek" waar="components/jandra/ballon.tsx">
        <ol className="flex flex-col gap-3">
          <Dagscheiding>Vandaag</Dagscheiding>
          <Ballon kant="ander" naam="Sandra" kleur="sandra" tijd="08:12">
            <p>Finn heeft dinsdag zwemmen, zwemzak mee.</p>
          </Ballon>
          <Ballon kant="ander" naam="De assistent" kleur="assistent" tijd="08:12">
            <p>Genoteerd.</p>
            <Ballonkop>Onthouden uit jullie gesprek</Ballonkop>
            <Kaartlijst>
              <Kaartrij titel="Zwemmen Finn" href="#" onder="dinsdag 22 december · 17:30 · zwemzak mee" wie={<Wiekeuzeproef />} />
            </Kaartlijst>
          </Ballon>
          <Ballon kant="ik" tijd="08:15">
            <p>Ik breng hem wel.</p>
          </Ballon>
          <Ballon kant="ik" prive tijd="08:16">
            <p>Cadeau voor Sandra: nog te kopen.</p>
          </Ballon>
        </ol>
      </Stuk>

      <Stuk naam="Kaarten en lijsten" waar="components/jandra/kaartrij.tsx, components/jandra/paneel.tsx (Paneel, Feiten)">
        <Kaartlijst>
          <Kaartrij
            titel="Batterijen kopen"
            href="#"
            onder="taak · deze week"
            citaat="Sandra: de afstandsbediening is plat"
            wie={<Wiekeuzeproef />}
            knoppen={
              <>
                <Button size="sm">Gedaan</Button>
                <Button size="sm" variant="outline">
                  Later
                </Button>
              </>
            }
            acties={
              <>
                <Icoonknop wat="Aanpassen">
                  <Pencil />
                </Icoonknop>
                <Icoonknop wat="Wissen">
                  <Trash2 />
                </Icoonknop>
              </>
            }
          />
          <Kaartrij titel="Oudercontact Finn" href="#" onder="gebeurtenis · donderdag · 20:00" links={[{ url: "#", tekst: "Bericht in Gimme" }]} />
        </Kaartlijst>
        <Feiten
          rijen={[
            ["Wat", "Gebeurtenis"],
            ["Wanneer", "dinsdag 22 december, 17:30"],
            ["Draagt", "Jan"],
          ]}
        />
      </Stuk>

      <Stuk naam="Tabs" waar="components/ui/tabs.tsx">
        <Tabs defaultValue="week">
          <TabsList>
            <TabsTrigger value="dag">Dag</TabsTrigger>
            <TabsTrigger value="week">Week</TabsTrigger>
            <TabsTrigger value="maand">Maand</TabsTrigger>
          </TabsList>
          <TabsContent value="dag" className="text-sm text-muted-foreground">
            Wat vandaag telt.
          </TabsContent>
          <TabsContent value="week" className="text-sm text-muted-foreground">
            Wat deze week telt.
          </TabsContent>
          <TabsContent value="maand" className="text-sm text-muted-foreground">
            Wat deze maand telt.
          </TabsContent>
        </Tabs>
      </Stuk>
    </div>
  );
}
