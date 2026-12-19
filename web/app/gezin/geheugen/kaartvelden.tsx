import { Veld } from "@/components/jandra/paneel";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { Persoon, Taak } from "@/lib/gezin/afspraak";
import { Textarea } from "@/components/ui/textarea";
import { HERHALINGEN, HERHALINGNAMEN, KAARTSOORTEN, KAARTSOORTNAMEN, leesExtra, leesLinks, linkregels, type Kaart } from "@/lib/gezin/geheugen";

/** De velden van een kaart, voor toevoegen en voor verbeteren. Het voorvoegsel houdt de id's uniek als er twee formulieren op één pagina staan. */
export function Kaartvelden({
  voor,
  kaart,
  dingen,
  personen,
  taken,
  hubnaam = "De hub",
}: {
  voor: string;
  kaart?: Kaart;
  dingen?: string;
  personen: Persoon[];
  taken: Taak[];
  /** Hoe de assistent heet: enkel nodig als hij deze kaart draagt. */
  hubnaam?: string;
}) {
  const volwassenen = personen.filter((persoon) => persoon.soort === "volwassene");
  const draagt = kaart?.draagt_soort === "samen" ? "samen" : kaart?.draagt_soort === "hub" ? "hub" : (kaart?.draagt_persoon_id ?? "");
  const extra = leesExtra(kaart?.kenmerken, personen);
  return (
    <div className="grid grid-cols-2 gap-3 breed:grid-cols-4">
      <Veld naam="Wat is het" voor={`${voor}-soort`}>
        <NativeSelect id={`${voor}-soort`} name="soort" defaultValue={kaart?.soort ?? "weetje"}>
          {KAARTSOORTEN.map((soort) => (
            <NativeSelectOption key={soort} value={soort}>
              {KAARTSOORTNAMEN[soort]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Veld>
      <Veld naam="Dag" voor={`${voor}-wanneer`}>
        <Input id={`${voor}-wanneer`} name="wanneer" type="date" defaultValue={kaart?.wanneer ?? ""} />
      </Veld>
      <Veld naam="Uur" voor={`${voor}-tijdstip`}>
        <Input id={`${voor}-tijdstip`} name="tijdstip" type="time" defaultValue={kaart?.tijdstip?.slice(0, 5) ?? ""} />
      </Veld>
      <Veld naam="Komt terug" voor={`${voor}-herhaling`}>
        <NativeSelect id={`${voor}-herhaling`} name="herhaling" defaultValue={kaart?.herhaling ?? ""}>
          <NativeSelectOption value="">niet</NativeSelectOption>
          {HERHALINGEN.map((herhaling) => (
            <NativeSelectOption key={herhaling} value={herhaling}>
              {HERHALINGNAMEN[herhaling]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Veld>
      <div className="col-span-2">
        <Veld naam="Hoort bij taak" voor={`${voor}-taak`}>
          <NativeSelect id={`${voor}-taak`} name="taak" defaultValue={kaart?.taak_id ?? ""}>
            <NativeSelectOption value="">geen</NativeSelectOption>
            {taken
              .filter((taak) => taak.actief || taak.id === kaart?.taak_id)
              .map((taak) => (
                <NativeSelectOption key={taak.id} value={taak.id}>
                  {taak.naam}
                </NativeSelectOption>
              ))}
          </NativeSelect>
        </Veld>
      </div>
      <Veld naam="Wie draagt het" voor={`${voor}-draagt`}>
        <NativeSelect id={`${voor}-draagt`} name="draagt" defaultValue={draagt}>
          <NativeSelectOption value="">niemand aangeduid</NativeSelectOption>
          {volwassenen.map((persoon) => (
            <NativeSelectOption key={persoon.id} value={persoon.id}>
              {persoon.naam}
            </NativeSelectOption>
          ))}
          <NativeSelectOption value="samen">Samen</NativeSelectOption>
          {/* Enkel om te behouden wat al zo stond; aan de assistent geven doe je met het knopje op de kaart. */}
          {draagt === "hub" ? <NativeSelectOption value="hub">{hubnaam}</NativeSelectOption> : null}
        </NativeSelect>
      </Veld>
      <Veld naam="Vervalt op" voor={`${voor}-vervalt`}>
        <Input id={`${voor}-vervalt`} name="vervalt_op" type="date" defaultValue={kaart?.vervalt_op ?? ""} />
      </Veld>
      <Veld naam="Wie rijdt" voor={`${voor}-rijdt`}>
        <NativeSelect id={`${voor}-rijdt`} name="rijdt" defaultValue={extra.rijdt ?? ""}>
          <NativeSelectOption value="">niemand aangeduid</NativeSelectOption>
          {volwassenen.map((persoon) => (
            <NativeSelectOption key={persoon.id} value={persoon.id}>
              {persoon.naam}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Veld>
      <div className="col-span-2 breed:col-span-3">
        <Veld naam="Wat mee moet" voor={`${voor}-mee`}>
          <Input id={`${voor}-mee`} name="mee" defaultValue={extra.mee.join(", ")} placeholder="zwemzak, handdoek" />
        </Veld>
      </div>
      <div className="col-span-2 breed:col-span-4">
        <Veld naam="Links" voor={`${voor}-links`} uitleg="Eén link per regel, beginnend met https://. Daarachter mag je typen hoe de link heet.">
          <Textarea id={`${voor}-links`} name="links" rows={2} defaultValue={linkregels(leesLinks(kaart?.kenmerken))} placeholder="https://www.voorbeeld.be/product" className="[overflow-wrap:anywhere]" />
        </Veld>
      </div>
      <div className="col-span-2 breed:col-span-4">
        <Veld naam="Gaat over" voor={`${voor}-dingen`} uitleg="Namen met een komma ertussen. Wat nog niet bestaat, wordt een nieuw ding.">
          <Input id={`${voor}-dingen`} name="dingen" defaultValue={dingen ?? ""} placeholder="Finn, de school" />
        </Veld>
      </div>
    </div>
  );
}
