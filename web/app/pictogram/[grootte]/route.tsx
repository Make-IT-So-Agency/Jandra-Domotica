import { ImageResponse } from "next/og";

const GROOTTES = [96, 180, 192, 512];

/**
 * Het pictogram van de app, getekend in de gevraagde grootte: de J van Jandra
 * op het donkere vlak uit het menu. Zo hoeft er geen bestand in de repository.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ grootte: string }> }) {
  const grootte = Number((await params).grootte);
  if (!GROOTTES.includes(grootte)) return new Response("Die grootte bestaat niet.", { status: 404 });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#1f2a26", color: "#ffffff", fontSize: grootte * 0.56, fontWeight: 700, fontFamily: "sans-serif" }}>
        J
      </div>
    ),
    { width: grootte, height: grootte, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
