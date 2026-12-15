/**
 * Foto's bij een bron: de regels, zonder databank of opslag. Zo zijn ze te
 * testen. De foto zelf staat in een privé-bucket, en een tweede keer in de
 * bucket ernaast: de back-up van Supabase bevat enkel de databank.
 */

/** De privé-bucket met de foto's, en die met hun kopie. */
export const EMMER = "gezin";
export const KOPIE = "gezin-kopie";

/** De map in beide buckets. */
export const MAP = "bijlagen";

/** Hoogstens zoveel foto's bij één bron. De databank bewaakt dit ook. */
export const MAX_BIJLAGEN = 6;

/**
 * Een foto wordt op het toestel verkleind tot ongeveer een halve megabyte.
 * Dit is de bovengrens voor wat de hub aanvaardt; de bucket weigert meer.
 */
export const MAX_GROOTTE = 2 * 1024 * 1024;

/** De langste zijde na het verkleinen, in pixels: leesbaar voor een briefje, klein genoeg om vlot op te laden. */
export const FOTO_ZIJDE = 1600;

/** Een upload die nooit afgerond of nergens aan gehangen wordt, ruimt de hub na drie uur op. */
export const VERLATEN_NA_MS = 3 * 60 * 60 * 1000;

/** Een bestand zonder rij in de databank blijft een dag staan voor het weg mag: een upload kan nog bezig zijn. */
export const WEES_NA_MS = 24 * 60 * 60 * 1000;

export interface Bijlage {
  id: string;
  bron_id: string | null;
  van_persoon_id: string;
  pad: string;
  mime_type: string;
  grootte_bytes: number;
  status: "wacht" | "klaar";
  gekoppeld_op: string | null;
  created_at: string;
}

export interface Nazicht {
  gelopen_op: string;
  bijlagen: number;
  gekopieerd: number;
  hersteld: number;
  vermist: number;
  opgeruimd: number;
  fout: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isBijlageId(waarde: string): boolean {
  return UUID.test(waarde);
}

export function maakPad(id: string): string {
  return `${MAP}/${id}.jpg`;
}

/** Wat de browser aanbiedt, nagekeken voor er een toelating vertrekt. Geeft de foutzin, of null. */
export function controleerAanbod(grootte: number): string | null {
  if (!Number.isFinite(grootte) || grootte <= 0) return "De foto is leeg.";
  if (grootte > MAX_GROOTTE) return "De foto is na het verkleinen nog te groot. Probeer een andere foto.";
  return null;
}

/** De foto's die het formulier meestuurt: enkel geldige nummers, elk één keer, hoogstens zes. */
export function leesBijlageIds(waarden: unknown[]): string[] {
  const ids = waarden.map((waarde) => String(waarde ?? "").trim().toLowerCase()).filter(isBijlageId);
  return [...new Set(ids)].slice(0, MAX_BIJLAGEN);
}

export function grootteTekst(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString("nl-BE", { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} kB`;
}

/** Een bestand zoals een bucket het opsomt. */
export interface Opslagbestand {
  pad: string;
  grootte: number;
  /** Wanneer het in de bucket kwam; null als de opslag dat niet zegt. */
  gemaaktOp: string | null;
}

export interface Nazichtplan {
  /** Staat in de hoofdbucket maar niet (of anders) in de kopie: kopiëren. */
  kopieer: string[];
  /** Weg uit de hoofdbucket, wel in de kopie: terugzetten. */
  herstel: string[];
  /** Nergens meer te vinden. */
  vermist: string[];
  /** Bestanden zonder rij in de databank, oud genoeg om weg te mogen. */
  weesInEmmer: string[];
  weesInKopie: string[];
}

/**
 * Wat het nachtelijke nazicht moet doen, gegeven wat de databank verwacht en
 * wat er in de twee buckets staat. Puur: de uitvoering zit in bijlagen-opslag.
 *
 * `verwacht` zijn de foto's die klaar zijn en aan een bron hangen. `gekend`
 * zijn alle paden waar de databank een rij voor heeft, ook een upload die nog
 * loopt: die blijven staan.
 */
export function planNazicht(
  verwacht: { pad: string; grootte: number }[],
  gekend: Set<string>,
  inEmmer: Opslagbestand[],
  inKopie: Opslagbestand[],
  nu: Date,
): Nazichtplan {
  const emmer = new Map(inEmmer.map((bestand) => [bestand.pad, bestand]));
  const kopie = new Map(inKopie.map((bestand) => [bestand.pad, bestand]));
  const plan: Nazichtplan = { kopieer: [], herstel: [], vermist: [], weesInEmmer: [], weesInKopie: [] };

  for (const { pad } of verwacht) {
    const hier = emmer.get(pad);
    const daar = kopie.get(pad);
    if (hier && hier.grootte > 0) {
      if (!daar || daar.grootte !== hier.grootte) plan.kopieer.push(pad);
    } else if (daar && daar.grootte > 0) {
      plan.herstel.push(pad);
    } else {
      plan.vermist.push(pad);
    }
  }

  const oudGenoeg = (bestand: Opslagbestand) =>
    bestand.gemaaktOp !== null && nu.getTime() - new Date(bestand.gemaaktOp).getTime() > WEES_NA_MS;
  plan.weesInEmmer = inEmmer.filter((bestand) => !gekend.has(bestand.pad) && oudGenoeg(bestand)).map((bestand) => bestand.pad);
  // In de kopie hoort enkel wat aan een bron hangt: wissen is ook daar echt weg.
  const hoort = new Set(verwacht.map((bijlage) => bijlage.pad));
  plan.weesInKopie = inKopie.filter((bestand) => !hoort.has(bestand.pad) && !gekend.has(bestand.pad)).map((bestand) => bestand.pad);
  return plan;
}

/** Eén zin over het laatste nazicht, voor onderaan de pagina Geheugen. */
export function nazichtTekst(nazicht: Nazicht | null, moment: (tijd: string) => string): string {
  if (!nazicht) return "De kopie van de foto's is nog niet nagekeken; dat gebeurt elke nacht.";
  const wanneer = moment(nazicht.gelopen_op);
  if (nazicht.fout) return `Het nazicht van de foto's mislukte op ${wanneer}: ${nazicht.fout}`;
  const aantal = nazicht.bijlagen === 1 ? "1 foto" : `${nazicht.bijlagen} foto's`;
  const delen = [`${aantal}, nagekeken op ${wanneer}`];
  if (nazicht.vermist > 0) delen.push(`${nazicht.vermist} niet meer te vinden, ook niet in de kopie`);
  else delen.push(nazicht.bijlagen === 0 ? "nog niets te kopiëren" : "elk met een kopie");
  if (nazicht.hersteld > 0) delen.push(`${nazicht.hersteld} teruggezet uit de kopie`);
  return `${delen.join(" · ")}.`;
}
