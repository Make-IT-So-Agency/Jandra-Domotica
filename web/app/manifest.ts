import type { MetadataRoute } from "next";

/** Wat een gsm nodig heeft om de app op het beginscherm te zetten. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Jandra",
    short_name: "Jandra",
    description: "Automatisering voor ons gezin",
    lang: "nl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#eef1ee",
    theme_color: "#1f2a26",
    // Android: Jandra staat in het deelblad van elke app. De service worker vangt het gedeelde op.
    share_target: {
      action: "/gezin/delen/in",
      method: "POST",
      enctype: "multipart/form-data",
      params: { title: "titel", text: "tekst", url: "url", files: [{ name: "fotos", accept: ["image/*"] }] },
    },
    // Lang drukken op het icoon: recht naar wat je het vaakst doet.
    shortcuts: [
      { name: "Nieuw bericht", short_name: "Bericht", url: "/gezin/chat?nieuw=1#bericht", icons: [{ src: "/pictogram/192", sizes: "192x192", type: "image/png" }] },
      { name: "Vandaag", url: "/gezin/vandaag", icons: [{ src: "/pictogram/192", sizes: "192x192", type: "image/png" }] },
      { name: "De week", url: "/gezin/week", icons: [{ src: "/pictogram/192", sizes: "192x192", type: "image/png" }] },
    ],
    icons: [
      { src: "/pictogram/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pictogram/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pictogram/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
