/**
 * De service worker van de app: het stukje dat in de browser blijft luisteren
 * naar meldingen, ook als de app dicht is. Bewust klein: hij toont de melding
 * en opent de juiste pagina als je erop tikt. Hij bewaart geen pagina's, dus
 * er kan nooit een verouderd scherm uit komen.
 *
 * Hij vangt ook op wat je op Android vanuit een andere app naar Jandra deelt:
 * de tekst en de foto's blijven op het toestel staan tot de pagina Delen ze
 * ophaalt. Zo verkleint de browser de foto's, zoals overal elders.
 */
const CODE = `
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "POST" || url.origin !== self.location.origin || url.pathname !== "/gezin/delen/in") return;
  event.respondWith((async () => {
    try {
      const formulier = await event.request.formData();
      const bak = await caches.open("jandra-gedeeld");
      for (const sleutel of await bak.keys()) await bak.delete(sleutel);
      const woord = (naam) => (typeof formulier.get(naam) === "string" ? formulier.get(naam) : "");
      await bak.put("/gedeeld/tekst", new Response(JSON.stringify({ titel: woord("titel"), tekst: woord("tekst"), url: woord("url") }), { headers: { "Content-Type": "application/json" } }));
      const fotos = formulier.getAll("fotos").filter((deel) => deel instanceof File && deel.size > 0).slice(0, 6);
      for (let i = 0; i < fotos.length; i += 1) {
        await bak.put("/gedeeld/foto-" + i, new Response(fotos[i], { headers: { "Content-Type": fotos[i].type || "image/jpeg", "X-Naam": encodeURIComponent(fotos[i].name || "foto") } }));
      }
    } catch (fout) {}
    return Response.redirect("/gezin/delen?gedeeld=1", 303);
  })());
});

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
