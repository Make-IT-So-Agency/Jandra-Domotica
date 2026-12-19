import { Dagblok, Dragerteken, Kaartregel } from "@/components/jandra/kaartregel";
import { heeftDrager } from "@/lib/gezin/aanpassen";
import type { Persoon } from "@/lib/gezin/afspraak";
import { GEHEUGEN, dagblok, dagblokTekst, linksVan, onderNaastBlok, type Kaart } from "@/lib/gezin/geheugen";

/**
 * Een kaart in een lijst van het geheugen: dezelfde rij als in het gesprek,
 * met het blokje van de dag links en wie het draagt rechts. Hier lees je
 * enkel; aanpassen doe je op de kaart zelf.
 */
export function Geheugenrij({ kaart, personen, vandaag, hubnaam, prive }: { kaart: Kaart; personen: Persoon[]; vandaag: string; hubnaam: string; prive?: boolean }) {
  const blok = dagblok(kaart, vandaag);
  const persoon = kaart.draagt_soort === "persoon" ? personen.find((kandidaat) => kandidaat.id === kaart.draagt_persoon_id) : undefined;
  const wie = !heeftDrager(kaart.soort) ? null : kaart.draagt_soort === "hub" ? (
    <Dragerteken soort="hub" naam={hubnaam} />
  ) : kaart.draagt_soort === "samen" ? (
    <Dragerteken soort="samen" naam="Jullie samen" />
  ) : persoon ? (
    <Dragerteken soort="persoon" naam={persoon.naam} kleur={persoon.kleur} />
  ) : kaart.soort === "te_doen" ? (
    <Dragerteken soort="niemand" naam="" />
  ) : null;
  return (
    <Kaartregel
      blok={<Dagblok blok={blok} tekst={dagblokTekst(blok, kaart)} />}
      titel={kaart.titel}
      href={`${GEHEUGEN}/kaart/${kaart.id}`}
      links={linksVan(kaart)}
      onder={[onderNaastBlok(kaart, personen, vandaag), prive ? "enkel voor jou" : ""].filter(Boolean).join(" · ") || undefined}
      wie={wie}
    />
  );
}
