/**
 * De service worker van de app: het stukje dat in de browser blijft luisteren
 * naar meldingen, ook als de app dicht is. Bewust klein: hij toont de melding
 * en opent de juiste pagina als je erop tikt. Hij bewaart geen pagina's, dus
 * er kan nooit een verouderd scherm uit komen.
 */
const CODE = `
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let bericht = {};
  try { bericht = event.data ? event.data.json() : {}; } catch (fout) { bericht = {}; }
  const pad = typeof bericht.pad === "string" && bericht.pad.startsWith("/") && !bericht.pad.startsWith("//") ? bericht.pad : "/gezin/vandaag";
  event.waitUntil(self.registration.showNotification(String(bericht.titel || "Jandra"), {
    body: String(bericht.tekst || ""),
    icon: "/pictogram/192",
    badge: "/pictogram/96",
    tag: "jandra-gezin",
    data: { pad },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const pad = (event.notification.data && event.notification.data.pad) || "/gezin/vandaag";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((vensters) => {
    for (const venster of vensters) {
      if ("focus" in venster) { venster.navigate(pad).catch(() => {}); return venster.focus(); }
    }
    return self.clients.openWindow(pad);
  }));
});
`;

export function GET() {
  return new Response(CODE, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-cache", "Service-Worker-Allowed": "/" },
  });
}
