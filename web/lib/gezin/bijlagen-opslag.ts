import "server-only";

import { randomUUID } from "node:crypto";

import { isJpegBegin } from "@/lib/bouw/bestanden";
import { db } from "@/lib/supabase";

import {
  FOTO_ZIJDE,
  EMMER,
  KOPIE,
  MAP,
  MAX_GROOTTE,
  VERLATEN_NA_MS,
  controleerAanbod,
  isBijlageId,
  maakPad,
  planNazicht,
  type Bijlage,
  type Nazicht,
  type Opslagbestand,
} from "./bijlagen";

/**
 * Foto's bij een bron: de rijen in de databank en de bestanden in Storage.
 *
 * Opladen gaat in drie stappen, zoals bij Vastgoed:
 *
 *   1. startBijlage    de server zet een rij op "wacht" en geeft een
 *                      ondertekende upload-URL voor precies dat ene pad
 *   2. de browser      verkleint de foto en zet ze rechtstreeks in Storage
 *                      (een functie op Vercel laat maar 4,5 MB door)
 *   3. rondBijlageAf   de server kijkt na of ze er staat, hoe groot ze is en
 *                      of het echt een JPEG is, en zet de rij op "klaar"
 *
 * Daarna hangt het formulier de foto aan de bron (gezin_koppel_bijlagen).
 * Wat nooit afgerond of nergens aan gehangen wordt, verdwijnt na drie uur.
 *
 * Lezen krijgt de kijker mee en loopt langs gezin_bijlagen_voor: de foto van
 * een bron die "enkel voor mij" is van de ander, komt nooit terug.
 */

const VELDEN = "id, bron_id, van_persoon_id, pad, mime_type, grootte_bytes, status, gekoppeld_op, created_at";

/** Hoelang een link naar een foto werkt: lang genoeg om de pagina te bekijken. */
const KIJKTIJD_SECONDEN = 10 * 60;

function emmer(naam: string = EMMER) {
  return db().storage.from(naam);
}

function boodschap(fout: unknown): string {
  return fout instanceof Error ? fout.message : String(fout);
}

/** Haalt een foto overal weg: uit beide buckets en uit de databank. Klaagt niet als ze al weg is. */
async function gooiWeg(bijlagen: Pick<Bijlage, "id" | "pad">[]): Promise<void> {
  if (bijlagen.length === 0) return;
  const paden = bijlagen.map((bijlage) => bijlage.pad);
  const [hier, daar] = await Promise.all([emmer().remove(paden), emmer(KOPIE).remove(paden)]);
  const fout = hier.error ?? daar.error;
  // Lukt het weghalen niet, dan blijft de rij staan: zo probeert de volgende ronde opnieuw.
  if (fout) throw new Error(`Foto verwijderen mislukt: ${fout.message}`);
  const { error } = await db()
    .from("gezin_bijlagen")
    .delete()
    .in(
      "id",
      bijlagen.map((bijlage) => bijlage.id),
    );
  if (error) throw new Error(`Foto verwijderen mislukt: ${error.message}`);
}

/**
 * Ruimt op wat nergens meer bij hoort: een upload die na drie uur nog niet
 * aan een bron hangt, en de foto's van een bron die gewist is.
 */
export async function ruimLosseBijlagenOp(nu = new Date()): Promise<number> {
  const grens = new Date(nu.getTime() - VERLATEN_NA_MS).toISOString();
  const { data, error } = await db()
    .from("gezin_bijlagen")
    .select("id, pad")
    .is("bron_id", null)
    .or(`gekoppeld_op.not.is.null,created_at.lt.${grens}`)
    .limit(500);
  if (error) throw new Error(`Foto's opruimen mislukt: ${error.message}`);
  await gooiWeg(data ?? []);
  return (data ?? []).length;
}

export interface Gestart {
  id: string;
  uploadUrl: string;
  contentType: string;
}

/** Stap 1: een rij op "wacht" en een toelating om precies dit ene bestand op te laden. */
export async function startBijlage(kijker: string, grootte: number): Promise<Gestart> {
  const bezwaar = controleerAanbod(grootte);
  if (bezwaar) throw new Error(bezwaar);

  await ruimLosseBijlagenOp().catch((fout) => {
    // Opruimen is een bijzaak: een upload mag daar nooit op mislukken.
    console.error("Gezin: losse foto's opruimen mislukt", boodschap(fout));
  });

  const id = randomUUID();
  const pad = maakPad(id);
  const { error } = await db().from("gezin_bijlagen").insert({ id, van_persoon_id: kijker, pad, mime_type: "image/jpeg", grootte_bytes: Math.round(grootte) });
  if (error) throw new Error(`Opladen voorbereiden mislukt: ${error.message}`);

  const toelating = await emmer().createSignedUploadUrl(pad);
  if (toelating.error || !toelating.data) {
    await db().from("gezin_bijlagen").delete().eq("id", id);
    throw new Error(`Opladen voorbereiden mislukt: ${toelating.error?.message ?? "geen antwoord van de opslag"}`);
  }
  return { id, uploadUrl: toelating.data.signedUrl, contentType: "image/jpeg" };
}

/**
 * Een foto die langs de server binnenkomt (een Opdracht op iPhone of iPad)
 * in plaats van uit de browser. De server verkleint ze zelf tot dezelfde
 * maat, draait ze recht en laat alles vallen wat erin verstopt zit, ook de
 * plaats waar ze genomen is. Geeft het nummer van de foto, klaar om aan een
 * bron te hangen.
 */
export async function bewaarFotoVanBuiten(kijker: string, bytes: Uint8Array): Promise<string> {
  let foto: Buffer;
  try {
    const { default: sharp } = await import("sharp");
    foto = await sharp(bytes, { limitInputPixels: 60_000_000 }).rotate().resize({ width: FOTO_ZIJDE, height: FOTO_ZIJDE, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
  } catch {
    throw new Error("Dit bestand is geen foto die de hub kan lezen. Zet ze eerst om naar JPEG.");
  }
  const bezwaar = controleerAanbod(foto.length);
  if (bezwaar) throw new Error(bezwaar);

  const id = randomUUID();
  const pad = maakPad(id);
  const { error } = await db().from("gezin_bijlagen").insert({ id, van_persoon_id: kijker, pad, mime_type: "image/jpeg", grootte_bytes: foto.length });
  if (error) throw new Error(`De foto bewaren mislukt: ${error.message}`);
  const opgeladen = await emmer().upload(pad, foto, { contentType: "image/jpeg", upsert: false });
  if (opgeladen.error) {
    await db().from("gezin_bijlagen").delete().eq("id", id);
    throw new Error(`De foto bewaren mislukt: ${opgeladen.error.message}`);
  }
  const klaar = await db().from("gezin_bijlagen").update({ status: "klaar" }).eq("id", id);
  if (klaar.error) throw new Error(`De foto bewaren mislukt: ${klaar.error.message}`);
  return id;
}

async function eigenBijlage(kijker: string, id: string): Promise<Bijlage | null> {
  if (!isBijlageId(id)) return null;
  const { data, error } = await db().from("gezin_bijlagen").select(VELDEN).eq("id", id).eq("van_persoon_id", kijker).maybeSingle();
  if (error) throw new Error(`Foto opzoeken mislukt: ${error.message}`);
  return (data as Bijlage | null) ?? null;
}

/** Stap 3: nakijken wat er echt aankwam. Wat geen foto blijkt, of te groot is, gaat meteen weer weg. */
export async function rondBijlageAf(kijker: string, id: string): Promise<void> {
  const bijlage = await eigenBijlage(kijker, id);
  if (!bijlage) throw new Error("Deze foto is niet (meer) gekend. Laad ze opnieuw op.");
  if (bijlage.status === "klaar") return;

  const { data: bestand, error } = await emmer().download(bijlage.pad);
  if (error || !bestand) throw new Error("De foto is niet aangekomen. Laad ze opnieuw op.");

  if (bestand.size <= 0 || bestand.size > MAX_GROOTTE) {
    await gooiWeg([bijlage]);
    throw new Error("De foto is leeg of te groot, en werd niet bewaard.");
  }
  const begin = new Uint8Array(await bestand.slice(0, 3).arrayBuffer());
  if (!isJpegBegin(begin)) {
    await gooiWeg([bijlage]);
    throw new Error("Dit bestand is geen foto. Het werd niet bewaard.");
  }

  const klaar = await db().from("gezin_bijlagen").update({ status: "klaar", grootte_bytes: bestand.size }).eq("id", bijlage.id);
  if (klaar.error) throw new Error(`De foto bewaren mislukt: ${klaar.error.message}`);
}

/** Een foto die je net oplaadde toch niet meesturen, of een foto van je eigen bron wissen. */
export async function wisBijlage(kijker: string, id: string): Promise<void> {
  const bijlage = await eigenBijlage(kijker, id);
  if (!bijlage) throw new Error("Die foto bestaat niet meer, of is niet van jou.");
  await gooiWeg([bijlage]);
}

/** Hangt de foto's van het formulier aan de bron. Geeft terug hoeveel er echt aan hangen. */
export async function koppelBijlagen(kijker: string, bronId: string, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const { data, error } = await db().rpc("gezin_koppel_bijlagen", { p_bron: bronId, p_bijlagen: ids, p_door: kijker });
  if (error) throw new Error(error.code === "P0001" ? error.message : `De foto's koppelen mislukt: ${error.message}`);
  const aantal = Number(data ?? 0);
  if (aantal > 0) {
    // De kopie meteen maken; lukt dat niet, dan haalt het nachtelijke nazicht het in.
    await kopieerBijlagenVan(bronId).catch((fout) => console.error("Gezin: kopie van een foto maken mislukt", boodschap(fout)));
  }
  return aantal;
}

async function kopieerBijlagenVan(bronId: string): Promise<void> {
  const { data, error } = await db().from("gezin_bijlagen").select("pad").eq("bron_id", bronId).eq("status", "klaar");
  if (error) throw new Error(error.message);
  for (const { pad } of data ?? []) await kopieer(EMMER, KOPIE, pad as string);
}

/** Zet een bestand van de ene bucket in de andere, over wat er eventueel al stond. */
async function kopieer(van: string, naar: string, pad: string): Promise<void> {
  await emmer(naar).remove([pad]);
  const { error } = await emmer(van).copy(pad, pad, { destinationBucket: naar });
  if (error) throw new Error(`Kopiëren van ${pad} mislukt: ${error.message}`);
}

export interface Foto {
  bijlage: Bijlage;
  /** Een link die na tien minuten vervalt. */
  url: string;
  /** Mag de kijker deze foto wissen: enkel wie ze oplaadde. */
  eigen: boolean;
}

/** De foto's bij deze bronnen die de kijker mag zien, elk met een link die kort werkt. */
export async function fotosVan(kijker: string, bronIds: string[]): Promise<Foto[]> {
  if (bronIds.length === 0) return [];
  const { data, error } = await db().rpc("gezin_bijlagen_voor", { p_kijker: kijker, p_bronnen: bronIds });
  if (error) throw new Error(`Foto's ophalen mislukt: ${error.message}`);
  const bijlagen = (data ?? []) as Bijlage[];
  if (bijlagen.length === 0) return [];

  const links = await emmer().createSignedUrls(
    bijlagen.map((bijlage) => bijlage.pad),
    KIJKTIJD_SECONDEN,
  );
  if (links.error || !links.data) throw new Error(`Foto's openen mislukt: ${links.error?.message ?? "geen antwoord van de opslag"}`);
  const url = new Map(links.data.flatMap((rij) => (rij.path && rij.signedUrl && !rij.error ? [[rij.path, rij.signedUrl] as const] : [])));
  // Een foto die (tijdelijk) niet in de opslag staat, valt weg: het nazicht zet ze terug.
  return bijlagen.flatMap((bijlage) => {
    const link = url.get(bijlage.pad);
    return link ? [{ bijlage, url: link, eigen: bijlage.van_persoon_id === kijker }] : [];
  });
}

async function lijstBucket(naam: string): Promise<Opslagbestand[]> {
  const alles: Opslagbestand[] = [];
  const stap = 1000;
  for (let begin = 0; begin < 200_000; begin += stap) {
    const { data, error } = await emmer(naam).list(MAP, { limit: stap, offset: begin, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`De bucket ${naam} oplijsten mislukt: ${error.message}`);
    for (const bestand of data ?? []) {
      // Een map heeft geen metadata.
      if (!bestand.metadata) continue;
      alles.push({ pad: `${MAP}/${bestand.name}`, grootte: Number(bestand.metadata.size ?? 0), gemaaktOp: bestand.created_at ?? null });
    }
    if (!data || data.length < stap) break;
  }
  return alles;
}

async function bewaarNazicht(nazicht: Omit<Nazicht, "gelopen_op">, nu: Date): Promise<void> {
  const { error } = await db()
    .from("gezin_bijlagen_nazicht")
    .upsert({ id: true, gelopen_op: nu.toISOString(), ...nazicht }, { onConflict: "id" });
  if (error) console.error("Gezin: het nazicht van de foto's bewaren mislukt", error.message);
}

/**
 * Het nachtelijke nazicht: opruimen wat los hangt, elke foto die nog geen
 * kopie heeft kopiëren, en wat uit de hoofdbucket verdween terugzetten uit de
 * kopie. Het resultaat staat daarna onderaan de pagina Geheugen.
 */
export async function kijkBijlagenNa(nu = new Date()): Promise<Omit<Nazicht, "gelopen_op">> {
  const verslag: Omit<Nazicht, "gelopen_op"> = { bijlagen: 0, gekopieerd: 0, hersteld: 0, vermist: 0, opgeruimd: 0, fout: null };
  try {
    verslag.opgeruimd = await ruimLosseBijlagenOp(nu);

    const { data, error } = await db().from("gezin_bijlagen").select("pad, grootte_bytes, status, bron_id").limit(100_000);
    if (error) throw new Error(`Foto's oplijsten mislukt: ${error.message}`);
    const rijen = data ?? [];
    const verwacht = rijen
      .filter((rij) => rij.status === "klaar" && rij.bron_id)
      .map((rij) => ({ pad: rij.pad as string, grootte: Number(rij.grootte_bytes) }));
    const gekend = new Set(rijen.map((rij) => rij.pad as string));
    verslag.bijlagen = verwacht.length;

    const [inEmmer, inKopie] = await Promise.all([lijstBucket(EMMER), lijstBucket(KOPIE)]);
    const plan = planNazicht(verwacht, gekend, inEmmer, inKopie, nu);

    for (const pad of plan.kopieer) {
      await kopieer(EMMER, KOPIE, pad);
      verslag.gekopieerd += 1;
    }
    for (const pad of plan.herstel) {
      await kopieer(KOPIE, EMMER, pad);
      verslag.hersteld += 1;
    }
    verslag.vermist = plan.vermist.length;
    if (plan.vermist.length > 0) console.error("Gezin: foto's niet meer te vinden, ook niet in de kopie:", plan.vermist.join(", "));

    if (plan.weesInEmmer.length > 0) await emmer().remove(plan.weesInEmmer);
    if (plan.weesInKopie.length > 0) await emmer(KOPIE).remove(plan.weesInKopie);
    verslag.opgeruimd += plan.weesInEmmer.length + plan.weesInKopie.length;
  } catch (fout) {
    verslag.fout = boodschap(fout).slice(0, 500);
  }
  await bewaarNazicht(verslag, nu);
  return verslag;
}

export async function laatsteNazicht(): Promise<Nazicht | null> {
  const { data, error } = await db()
    .from("gezin_bijlagen_nazicht")
    .select("gelopen_op, bijlagen, gekopieerd, hersteld, vermist, opgeruimd, fout")
    .maybeSingle();
  if (error) throw new Error(`Het nazicht ophalen mislukt: ${error.message}`);
  return (data as Nazicht | null) ?? null;
}

/**
 * De foto's van één bron als base64, om ze aan de AI-dienst te laten lezen.
 * Enkel voor de server zelf: wie de bron mag zien, is dan al nagekeken. Een
 * foto die niet te lezen valt, wordt overgeslagen.
 */
export async function leesFotosVanBron(bronId: string): Promise<string[]> {
  const { data, error } = await db().from("gezin_bijlagen").select("pad").eq("bron_id", bronId).eq("status", "klaar").order("created_at");
  if (error) throw new Error(`Foto's ophalen mislukt: ${error.message}`);
  const fotos: string[] = [];
  for (const { pad } of data ?? []) {
    const { data: bestand, error: leesfout } = await emmer().download(pad as string);
    if (leesfout || !bestand) {
      console.error("Gezin: een foto lezen voor de AI-dienst mislukt", leesfout?.message ?? "leeg");
      continue;
    }
    fotos.push(Buffer.from(await bestand.arrayBuffer()).toString("base64"));
  }
  return fotos;
}
