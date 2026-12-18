"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import type { RenderTask } from "pdfjs-dist/legacy/build/pdf.mjs";

import {
  basisSchaal,
  passendBeeld,
  passendStuk,
  schermNaarPagina,
  zichtbaarStuk,
  zoomRond,
  type Beeld,
  type Grenzen,
  type Maat,
  type Punt,
} from "@/lib/bouw/beeld";
import { pdfFout } from "@/lib/bouw/pdf";
import { Melding } from "@/components/jandra/melding";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { useGebaren } from "./gebaren";
import { PLANHOOGTE_WERKBLAD, PLANVAK, PLANVAK_SLEPEN, PLANVAK_TIKKEN } from "../plan-opmaak";
import type { Geladenblad } from "./planblad";

/** Zoom in CSS-pixels per PDF-punt. Een A1 past op een laptop rond 0,4. */
const GRENZEN: Grenzen = { min: 0.05, max: 16 };

/** Het detailbeeld mag niet groter worden dan dit, voor een iPad of iPhone. */
const MAX_DETAIL_PIXELS = 6_000_000;

function isAfgebroken(fout: unknown): boolean {
  return fout instanceof Error && fout.name === "RenderingCancelledException";
}

/** Een knop op het plan: ondoorzichtig, zodat het plan er niet doorheen schijnt. */
const BALKKNOP = "min-w-[42px] bg-card hover:bg-vlak dark:bg-card dark:hover:bg-vlak";

export interface Stuk {
  x: number;
  y: number;
  breedte: number;
  hoogte: number;
}

/**
 * Een blad op het scherm, om te verschuiven en te zoomen. Het blad ligt als
 * één laag in het vak, met daarin:
 *
 * - het basisbeeld: één keer gerenderd, zo scherp als een iPad toelaat;
 * - het detailbeeld: na elke beweging opnieuw gerenderd, enkel voor wat in
 *   beeld is en op de echte resolutie, zodra het basisbeeld niet meer scherp
 *   genoeg is;
 * - een laag in paginapunten, bv. de ruimtes van een omzetting.
 *
 * Alles ligt in paginacoördinaten in die laag, dus bij het verschuiven en
 * zoomen beweegt het mee zonder opnieuw te renderen.
 */
export function Planvlak({
  blad,
  laag,
  opTik,
  balk,
  info,
  start,
  klasse,
  label = "Plan: sleep om te verschuiven, zoom met twee vingers of het muiswiel",
}: {
  blad: Geladenblad;
  /** Iets in paginapunten over het blad. Krijgt de zoom mee, om tekst en lijnen leesbaar te houden. */
  laag?: (zoom: number) => ReactNode;
  /** Een tik zonder te slepen, met het punt in paginapunten en de zoom van dat moment. */
  opTik?: (punt: Punt, zoom: number) => void;
  /** Extra knoppen naast inzoomen en uitzoomen. */
  balk?: ReactNode;
  info?: ReactNode;
  /** Wat bij het begin en bij "Passend" in beeld komt; anders het hele blad. */
  start?: Stuk | null;
  /** "tikken" voor een kruis als aanwijzer; ook Tailwind-klassen, bv. een eigen hoogte (h-…). */
  klasse?: string;
  label?: string;
}) {
  const vakRef = useRef<HTMLDivElement>(null);
  const basisRef = useRef<HTMLCanvasElement>(null);
  const detailRef = useRef<HTMLCanvasElement>(null);
  const beeldRef = useRef<Beeld | null>(null);

  const [beeld, setBeeldState] = useState<Beeld | null>(null);
  const [vak, setVak] = useState<Maat>({ breedte: 0, hoogte: 0 });
  const [basisscherpte, setBasisscherpte] = useState(0);
  const [fout, setFout] = useState<string | null>(null);

  const zetBeeld = useCallback((nieuw: Beeld) => {
    beeldRef.current = nieuw;
    setBeeldState(nieuw);
  }, []);

  const tik = useCallback(
    (punt: Punt) => {
      const huidig = beeldRef.current;
      if (huidig && opTik) opTik(schermNaarPagina(huidig, punt), huidig.zoom);
    },
    [opTik],
  );
  useGebaren(vakRef, beeldRef, zetBeeld, GRENZEN, opTik ? tik : undefined);

  // De maat van het vak volgen, bv. bij het draaien van een tablet.
  useEffect(() => {
    const element = vakRef.current;
    if (!element) return;
    const waarnemer = new ResizeObserver(([meting]) =>
      setVak({ breedte: meting.contentRect.width, hoogte: meting.contentRect.height }),
    );
    waarnemer.observe(element);
    return () => waarnemer.disconnect();
  }, []);

  const passend = useCallback(
    () => (start ? passendStuk(vak, start) : passendBeeld(vak, blad.maat)),
    [start, vak, blad.maat],
  );

  // De eerste keer: het hele blad, of het gevraagde stuk, in beeld.
  useEffect(() => {
    if (vak.breedte > 0 && !beeldRef.current) zetBeeld(passend());
  }, [vak, passend, zetBeeld]);

  // Het basisbeeld, één keer per blad.
  useEffect(() => {
    const canvas = basisRef.current;
    if (!canvas) return;
    const schaal = basisSchaal(blad.maat, Math.min(4, Math.max(2, (window.devicePixelRatio || 1) * 1.5)));
    const viewport = blad.pagina.getViewport({ scale: schaal });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const taak = blad.pagina.render({ canvas, viewport });
    taak.promise.then(
      () => setBasisscherpte(schaal),
      (oorzaak) => {
        if (!isAfgebroken(oorzaak)) setFout(pdfFout(oorzaak));
      },
    );
    return () => taak.cancel();
  }, [blad]);

  // Het detailbeeld, even nadat het beeld stilstaat.
  useEffect(() => {
    const zichtbaar = detailRef.current;
    if (!beeld || !zichtbaar || basisscherpte === 0) return;
    const nodig = beeld.zoom * (window.devicePixelRatio || 1);
    if (nodig <= basisscherpte * 1.1) {
      zichtbaar.style.display = "none";
      return;
    }
    const stuk = zichtbaarStuk(beeld, vak, blad.maat);
    if (!stuk) return;

    let taak: RenderTask | null = null;
    const wacht = window.setTimeout(() => {
      const schaal = Math.min(nodig, Math.sqrt(MAX_DETAIL_PIXELS / (stuk.breedte * stuk.hoogte)));
      if (schaal <= basisscherpte * 1.1) return;
      // Eerst buiten beeld renderen: pdf.js begint met een wit vlak, en dat
      // zou anders even over het basisbeeld flitsen.
      const buiten = document.createElement("canvas");
      buiten.width = Math.max(1, Math.ceil(stuk.breedte * schaal));
      buiten.height = Math.max(1, Math.ceil(stuk.hoogte * schaal));
      taak = blad.pagina.render({
        canvas: buiten,
        viewport: blad.pagina.getViewport({ scale: schaal }),
        transform: [1, 0, 0, 1, -stuk.x * schaal, -stuk.y * schaal],
      });
      taak.promise.then(
        () => {
          zichtbaar.width = buiten.width;
          zichtbaar.height = buiten.height;
          zichtbaar.getContext("2d")?.drawImage(buiten, 0, 0);
          Object.assign(zichtbaar.style, {
            display: "block",
            left: `${stuk.x}px`,
            top: `${stuk.y}px`,
            width: `${buiten.width / schaal}px`,
            height: `${buiten.height / schaal}px`,
          });
          buiten.width = buiten.height = 0;
        },
        () => {
          buiten.width = buiten.height = 0;
        },
      );
    }, 200);
    return () => {
      window.clearTimeout(wacht);
      taak?.cancel();
    };
  }, [blad, beeld, vak, basisscherpte]);

  const zoomKnop = (factor: number) => {
    const huidig = beeldRef.current;
    if (huidig) zetBeeld(zoomRond(huidig, { x: vak.breedte / 2, y: vak.hoogte / 2 }, factor, GRENZEN));
  };

  if (fout) return <Melding soort="fout">{fout}</Melding>;

  // Wat de oproeper meegeeft: het woord "tikken" wordt het kruis, de rest zijn gewone klassen.
  const woorden = klasse ? klasse.split(/\s+/).filter(Boolean) : [];
  const eigen = woorden.filter((woord) => woord !== "tikken").join(" ");
  const eigenHoogte = woorden.some((woord) => woord.startsWith("h-"));

  return (
    <div
      className={cn(PLANVAK, PLANVAK_SLEPEN, !eigenHoogte && PLANHOOGTE_WERKBLAD, woorden.includes("tikken") && PLANVAK_TIKKEN, eigen)}
      data-planvlak=""
      ref={vakRef}
      role="region"
      aria-label={label}
    >
      {/* Het blad staat er al voor het eerste beeld berekend is, zodat het
          basisbeeld meteen kan renderen; tot dan is het onzichtbaar. */}
      <div
        className="absolute top-0 left-0 origin-top-left bg-[#fff] shadow-[0_1px_6px_rgba(0,0,0,0.18)]"
        style={{
          width: blad.maat.breedte,
          height: blad.maat.hoogte,
          transform: beeld ? `translate(${beeld.x}px, ${beeld.y}px) scale(${beeld.zoom})` : undefined,
          visibility: beeld ? "visible" : "hidden",
        }}
      >
        <canvas ref={basisRef} className="absolute top-0 left-0 block" style={{ width: blad.maat.breedte, height: blad.maat.hoogte }} />
        {/* Het detailbeeld krijgt zijn plaats, maat en zichtbaarheid van de code hierboven. */}
        <canvas ref={detailRef} className="absolute top-0 left-0 block" />
        {laag && beeld ? (
          <svg
            className="pointer-events-none absolute top-0 left-0 overflow-visible"
            width={blad.maat.breedte}
            height={blad.maat.hoogte}
            viewBox={`0 0 ${blad.maat.breedte} ${blad.maat.hoogte}`}
          >
            {laag(beeld.zoom)}
          </svg>
        ) : null}
      </div>
      {beeld ? (
        <div className="absolute right-[10px] bottom-[10px] flex gap-[6px]">
          {balk}
          <Button type="button" variant="outline" className={BALKKNOP} onClick={() => zoomKnop(1 / 1.5)} aria-label="Uitzoomen">
            −
          </Button>
          <Button type="button" variant="outline" className={BALKKNOP} onClick={() => zoomKnop(1.5)} aria-label="Inzoomen">
            +
          </Button>
          <Button type="button" variant="outline" className={BALKKNOP} onClick={() => zetBeeld(passend())}>
            Passend
          </Button>
        </div>
      ) : null}
      {info ? <div className="absolute bottom-[10px] left-[10px] rounded-md border border-border bg-card px-[8px] py-[3px] text-[12px] text-muted-foreground">{info}</div> : null}
    </div>
  );
}
