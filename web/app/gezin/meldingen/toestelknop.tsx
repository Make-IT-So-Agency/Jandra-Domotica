"use client";

import { Melding } from "@/components/jandra/melding";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { bewaarToestelActie } from "./acties";
import { useHub } from "../hubnaam";

type Stand = "laden" | "kan-niet" | "eerst-installeren" | "geweigerd" | "uit" | "aan";

function naarBytes(sleutel: string): Uint8Array<ArrayBuffer> {
  const opgevuld = (sleutel + "=".repeat((4 - (sleutel.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const ruw = atob(opgevuld);
  const bytes = new Uint8Array(new ArrayBuffer(ruw.length));
  for (let i = 0; i < ruw.length; i += 1) bytes[i] = ruw.charCodeAt(i);
  return bytes;
}

/**
 * Zet meldingen aan op het toestel waarop je kijkt. De browser vraagt eerst je
 * toestemming; daarna schrijft hij zich in bij zijn meldingsdienst en bewaart
 * de server het adres. Op een iPhone of iPad kan dat enkel vanuit de app op
 * het beginscherm.
 */
export function Toestelknop({ sleutel, bekend }: { sleutel: string; bekend: string[] }) {
  const hub = useHub();
  const router = useRouter();
  const [stand, setStand] = useState<Stand>("laden");
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState<{ ok: boolean; tekst: string } | null>(null);

  useEffect(() => {
    let weg = false;
    (async () => {
      const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
      const alsApp = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return setStand(apple && !alsApp ? "eerst-installeren" : "kan-niet");
      }
      if (Notification.permission === "denied") return setStand("geweigerd");
      const registratie = await navigator.serviceWorker.register("/sw.js").catch(() => null);
      const abonnement = registratie ? await registratie.pushManager.getSubscription().catch(() => null) : null;
      if (!weg) setStand(abonnement && bekend.includes(abonnement.endpoint) ? "aan" : "uit");
    })();
    return () => {
      weg = true;
    };
  }, [bekend]);

  async function zetAan() {
    setBezig(true);
    setMelding(null);
    try {
      const toestemming = await Notification.requestPermission();
      if (toestemming !== "granted") {
        setStand(toestemming === "denied" ? "geweigerd" : "uit");
        setMelding({ ok: false, tekst: `Zonder je toestemming kan ${hub.de} geen melding sturen.` });
        return;
      }
      await navigator.serviceWorker.register("/sw.js");
      const registratie = await navigator.serviceWorker.ready;
      const abonnement = (await registratie.pushManager.getSubscription()) ?? (await registratie.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: naarBytes(sleutel) }));
      const uitkomst = await bewaarToestelActie(abonnement.toJSON());
      setMelding({ ok: uitkomst.ok, tekst: uitkomst.melding });
      if (uitkomst.ok) {
        setStand("aan");
        router.refresh();
      }
    } catch (fout) {
      setMelding({ ok: false, tekst: `Aanzetten mislukte${fout instanceof Error && fout.message ? `: ${fout.message}` : "."}` });
    } finally {
      setBezig(false);
    }
  }

  if (stand === "laden") return <p className="text-sm text-muted-foreground">Even kijken wat dit toestel kan…</p>;
  if (stand === "eerst-installeren") {
    return (
      <Melding soort="let-op">
        <p>
          <strong>Zet de app eerst op je beginscherm.</strong> Op een iPhone of iPad kan een melding enkel vanuit de app.
        </p>
        <p className="mt-1">Tik in Safari op Delen, kies “Zet op beginscherm”, open Jandra daar en kom terug naar deze pagina.</p>
      </Melding>
    );
  }
  if (stand === "kan-niet") return <Melding soort="let-op">Deze browser kan geen meldingen ontvangen. Probeer Chrome, Edge, Firefox of Safari.</Melding>;
  if (stand === "geweigerd") return <Melding soort="let-op">Meldingen van Jandra zijn op dit toestel geblokkeerd. Laat ze toe in de instellingen van je browser of gsm, en laad deze pagina opnieuw.</Melding>;

  return (
    <div className="flex flex-col gap-3">
      {melding ? <Melding soort={melding.ok ? "goed" : "fout"}>{melding.tekst}</Melding> : null}
      {stand === "aan" ? (
        <Melding>
          <strong>Meldingen staan aan op dit toestel.</strong>
        </Melding>
      ) : (
        <Button type="button" onClick={zetAan} disabled={bezig} className="self-start">
          {bezig ? "Bezig…" : "Meldingen aanzetten op dit toestel"}
        </Button>
      )}
    </div>
  );
}
