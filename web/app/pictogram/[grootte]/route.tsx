import { ImageResponse } from "next/og";

const GROOTTES = [96, 180, 192, 512];

const GROEN = "#2f6b57";
const WIT = "#fbfcfa";
const ZACHT = "#dcebe4";
const GEEL = "#f2c96b";
const STER = "M0 -54 C6 -20 20 -6 54 0 C20 6 6 20 0 54 C-6 20 -20 6 -54 0 C-20 -6 -6 -20 0 -54 Z";

/** Een volwassene: een hoofd en een lijf. De vrouw draagt een rok, zodat je de twee uit elkaar houdt. */
function volwassene(x: number, rok = false): string {
  const lijf = rok
    ? `<path d="M${x - 16} 328 H${x + 16} L${x + 36} 394 H${x - 36} Z" fill="${WIT}" stroke="${WIT}" stroke-width="12" stroke-linejoin="round"/>`
    : `<rect x="${x - 33}" y="322" width="66" height="78" rx="22" fill="${WIT}"/>`;
  return `<circle cx="${x}" cy="288" r="27" fill="${WIT}"/>${lijf}`;
}

function kind(x: number): string {
  return `<circle cx="${x}" cy="324" r="20" fill="${ZACHT}"/><rect x="${x - 23}" y="350" width="46" height="50" rx="16" fill="${ZACHT}"/>`;
}

/**
 * De tekening: het gezin onder één dak, met het sterretje van de assistent
 * als vijfde in de rij. Iets kleiner dan het vlak, zodat er niets wegvalt
 * waar een toestel het icoon rond of in een andere vorm uitsnijdt.
 */
const PICTOGRAM = [
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">`,
  `<rect width="512" height="512" fill="${GROEN}"/>`,
  `<g transform="translate(256 256) scale(0.9) translate(-256 -256)">`,
  `<path d="M112 232 L256 108 L400 232" fill="none" stroke="${WIT}" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>`,
  volwassene(127),
  volwassene(215, true),
  kind(293),
  kind(349),
  `<path d="${STER}" transform="translate(408 356) scale(0.62)" fill="${GEEL}"/>`,
  `</g></svg>`,
].join("");

/** Het pictogram van de app, getekend in de gevraagde grootte. Zo hoeft er geen bestand in de repository. */
export async function GET(_request: Request, { params }: { params: Promise<{ grootte: string }> }) {
  const grootte = Number((await params).grootte);
  if (!GROOTTES.includes(grootte)) return new Response("Die grootte bestaat niet.", { status: 404 });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: GROEN }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" width={grootte} height={grootte} src={`data:image/svg+xml;utf8,${encodeURIComponent(PICTOGRAM)}`} />
      </div>
    ),
    { width: grootte, height: grootte, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
