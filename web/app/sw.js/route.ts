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
  const pad = typeof bericht.pad === "string" && bericht.pad.startsWith("/") && !bericht.pad.startsWith("//") ? bericht.pad : "/gezin";
  const signaal = typeof bericht.signaal === "string" && /^[0-9a-f-]{36}$/i.test(bericht.signaal) ? bericht.signaal : null;
  const open = Number.isInteger(bericht.open) && bericht.open >= 0 ? bericht.open : null;
  const merk = typeof bericht.merk === "string" && /^[a-z0-9-]{1,60}$/.test(bericht.merk) ? "jandra-" + bericht.merk : "jandra-gezin";
  // Knoppen die de server meestuurt: ja of nee op een vraag, nemen of weigeren van iets dat op jou gezet is.
  const antwoord = bericht.antwoord && (bericht.antwoord.soort === "vraag" || bericht.antwoord.soort === "toewijzing") && /^[0-9a-f-]{36}$/i.test(String(bericht.antwoord.id)) ? { soort: bericht.antwoord.soort, id: String(bericht.antwoord.id) } : null;
  const knoppen = antwoord && Array.isArray(bericht.knoppen) ? bericht.knoppen.filter((knop) => knop && /^[a-z]{1,12}$/.test(String(knop.actie)) && typeof knop.titel === "string").slice(0, 2).map((knop) => ({ action: "antwoord-" + knop.actie, title: knop.titel.slice(0, 30) })) : [];
  event.waitUntil(Promise.all([
    self.registration.showNotification(String(bericht.titel || "Jandra"), {
      body: String(bericht.tekst || ""),
      icon: "/pictogram/192",
      badge: "/pictogram/96",
      tag: merk,
      data: { pad, signaal, open, antwoord },
      // Gaat het over één ding, dan kan je op de melding zelf antwoorden. Niet elk toestel toont knoppen.
      actions: signaal ? [{ action: "gedaan", title: "Gedaan" }, { action: "later", title: "Later" }] : knoppen,
    }),
    // Het cijfer op het icoon: hoeveel er open staat.
    open !== null && self.navigator.setAppBadge ? (open > 0 ? self.navigator.setAppBadge(open) : self.navigator.clearAppBadge()).catch(() => {}) : null,
  ]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const gegevens = event.notification.data || {};
  const pad = gegevens.pad || "/gezin";
  const openen = () => self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((vensters) => {
    for (const venster of vensters) {
      if ("focus" in venster) { venster.navigate(pad).catch(() => {}); return venster.focus(); }
    }
    return self.clients.openWindow(pad);
  });
  if ((event.action === "gedaan" || event.action === "later") && gegevens.signaal) {
    // Antwoorden zonder de app te openen. Lukt dat niet (afgemeld, geen bereik), dan opent de pagina alsnog.
    event.waitUntil(fetch("/api/gezin/signaal", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ signaal: gegevens.signaal, reactie: event.action }),
    }).then((antwoord) => {
      // Wie afgemeld is, krijgt het aanmeldscherm terug in plaats van een antwoord.
      if (!antwoord.ok || antwoord.redirected) return openen();
      const rest = Number.isInteger(gegevens.open) ? gegevens.open - 1 : null;
      if (rest !== null && self.navigator.setAppBadge) return (rest > 0 ? self.navigator.setAppBadge(rest) : self.navigator.clearAppBadge()).catch(() => {});
    }).catch(openen));
    return;
  }
  if (event.action && event.action.startsWith("antwoord-") && gegevens.antwoord) {
    // Ook hier: lukt het niet, dan opent het gesprek, waar dezelfde knoppen staan.
    event.waitUntil(fetch("/api/gezin/antwoord", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ soort: gegevens.antwoord.soort, id: gegevens.antwoord.id, keuze: event.action.slice(9) }),
    }).then((antwoord) => {
      if (!antwoord.ok || antwoord.redirected) return openen();
    }).catch(openen));
    return;
  }
  event.waitUntil(openen());
});
`;

export function GET() {
  return new Response(CODE, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-cache", "Service-Worker-Allowed": "/" },
  });
}
