import type { Persoon, Taak } from "@/lib/gezin/afspraak";
import { HERHALINGEN, HERHALINGNAMEN, KAARTSOORTEN, KAARTSOORTNAMEN, leesExtra, type Kaart } from "@/lib/gezin/geheugen";

/** De velden van een kaart, voor toevoegen en voor verbeteren. Het voorvoegsel houdt de id's uniek als er twee formulieren op één pagina staan. */
export function Kaartvelden({
  voor,
  kaart,
  dingen,
  personen,
  taken,
}: {
  voor: string;
  kaart?: Kaart;
  dingen?: string;
  personen: Persoon[];
  taken: Taak[];
}) {
  const volwassenen = personen.filter((persoon) => persoon.soort === "volwassene");
  const draagt = kaart?.draagt_soort === "samen" ? "samen" : (kaart?.draagt_persoon_id ?? "");
  const extra = leesExtra(kaart?.kenmerken, personen);
  return (
    <>
      <div className="veldenrij">
        <div>
          <label htmlFor={`${voor}-soort`}>Wat is het</label>
          <select id={`${voor}-soort`} name="soort" defaultValue={kaart?.soort ?? "weetje"}>
            {KAARTSOORTEN.map((soort) => (
              <option key={soort} value={soort}>
                {KAARTSOORTNAMEN[soort]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${voor}-wanneer`}>Dag</label>
          <input id={`${voor}-wanneer`} name="wanneer" type="date" defaultValue={kaart?.wanneer ?? ""} />
        </div>
        <div>
          <label htmlFor={`${voor}-tijdstip`}>Uur</label>
          <input id={`${voor}-tijdstip`} name="tijdstip" type="time" defaultValue={kaart?.tijdstip?.slice(0, 5) ?? ""} />
        </div>
        <div>
          <label htmlFor={`${voor}-herhaling`}>Komt terug</label>
          <select id={`${voor}-herhaling`} name="herhaling" defaultValue={kaart?.herhaling ?? ""}>
            <option value="">niet</option>
            {HERHALINGEN.map((herhaling) => (
              <option key={herhaling} value={herhaling}>
                {HERHALINGNAMEN[herhaling]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="veldenrij">
        <div>
          <label htmlFor={`${voor}-taak`}>Hoort bij taak</label>
          <select id={`${voor}-taak`} name="taak" defaultValue={kaart?.taak_id ?? ""}>
            <option value="">geen</option>
            {taken
              .filter((taak) => taak.actief || taak.id === kaart?.taak_id)
              .map((taak) => (
                <option key={taak.id} value={taak.id}>
                  {taak.naam}
                </option>
              ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${voor}-draagt`}>Wie draagt het</label>
          <select id={`${voor}-draagt`} name="draagt" defaultValue={draagt}>
            <option value="">niemand aangeduid</option>
            {volwassenen.map((persoon) => (
              <option key={persoon.id} value={persoon.id}>
                {persoon.naam}
              </option>
            ))}
            <option value="samen">Samen</option>
          </select>
        </div>
        <div>
          <label htmlFor={`${voor}-vervalt`}>Vervalt op</label>
          <input id={`${voor}-vervalt`} name="vervalt_op" type="date" defaultValue={kaart?.vervalt_op ?? ""} />
        </div>
      </div>
      <div className="veldenrij">
        <div>
          <label htmlFor={`${voor}-rijdt`}>Wie rijdt</label>
          <select id={`${voor}-rijdt`} name="rijdt" defaultValue={extra.rijdt ?? ""}>
            <option value="">niemand aangeduid</option>
            {volwassenen.map((persoon) => (
              <option key={persoon.id} value={persoon.id}>
                {persoon.naam}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${voor}-mee`}>Wat mee moet</label>
          <input id={`${voor}-mee`} name="mee" defaultValue={extra.mee.join(", ")} placeholder="zwemzak, handdoek" />
        </div>
      </div>
      <div style={{ marginBottom: 14 }}>
        <label htmlFor={`${voor}-dingen`}>Gaat over</label>
        <input id={`${voor}-dingen`} name="dingen" defaultValue={dingen ?? ""} placeholder="Finn, de school" />
        <p className="hulp">Namen met een komma ertussen. Wat nog niet bestaat, wordt een nieuw ding.</p>
      </div>
    </>
  );
}
