"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import {
  actieveModule,
  actievePagina,
  allePaden,
  huisVan,
  wisselPad,
  type Menumodule,
  type Menusectie,
  type Paginalink,
} from "@/lib/navigatie";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { ModuleIcoon } from "./module-icoon";
import { OMHULSEL } from "./omhulsel";

/**
 * Het menu links, per module. Een smalle balk met een icoon per module, en
 * ernaast een paneel met de pagina's van de module waarin je zit; op de
 * startpagina (/) toont het paneel de modules zelf. Heeft
 * iemand maar één module, dan is er geen balk: enkel het paneel.
 *
 * Op een smal scherm wordt de balk een tabbalk onderaan, en schuift het
 * paneel over de pagina met de knop Menu in de balk bovenaan. Een link volgen,
 * Escape of een tik naast het paneel sluit het weer.
 *
 * De pagina's van een link voor de architect of een aannemer (/extern) zijn
 * niet van de app: daar komt geen menu, ook niet voor wie aangemeld is.
 */
export function Zijmenu({
  menu,
  wie,
  rol,
  weergave,
  afmelden,
  children,
}: {
  menu: Menumodule[];
  wie: string;
  rol: string;
  /** De knopjes voor licht, donker of zoals het toestel. */
  weergave?: ReactNode;
  afmelden: ReactNode;
  children: ReactNode;
}) {
  const pad = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pad]);

  useEffect(() => {
    if (!open) return;
    const toets = (gebeurtenis: KeyboardEvent) => {
      if (gebeurtenis.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", toets);
    return () => window.removeEventListener("keydown", toets);
  }, [open]);

  if (pad.startsWith("/extern/")) return <main className={OMHULSEL}>{children}</main>;

  // "/" is de startpagina van alle modules samen en staat zelf niet in een module.
  const actief = pad === "/" ? "/" : actievePagina(pad, allePaden(menu));
  const module = actieveModule(pad, menu);
  const metBalk = menu.length > 1;

  const menulink = "block rounded-md px-2.5 py-1.5 text-[15px] text-foreground no-underline hover:bg-background aria-[current=page]:bg-foreground aria-[current=page]:font-bold aria-[current=page]:text-background";
  const link = (pagina: Paginalink) => (
    <li key={pagina.pad}>
      <Link href={pagina.pad} className={menulink} aria-current={actief === pagina.pad ? "page" : undefined}>
        {pagina.naam}
      </Link>
    </li>
  );
  const menukop = "mt-2 px-2.5 py-1 font-sans text-[11px] font-bold tracking-[0.08em] text-muted-foreground uppercase";
  const menulijst = "my-0.5 grid gap-px";
  const sectie = (deel: Menusectie, sleutel: string) => (
    <div key={sleutel}>
      {deel.naam ? <h2 className={menukop}>{deel.naam}</h2> : null}
      <ul className={menulijst}>{deel.paginas.map(link)}</ul>
    </div>
  );
  // Een module in de balk, of een tab onderaan: een icoon met een kort woord eronder.
  const modulelink = (breedte: string) =>
    cn("grid justify-items-center gap-[3px] rounded-[10px] pt-[7px] pb-[5px] text-[11px] leading-[1.2] font-bold text-muted-foreground no-underline hover:bg-background hover:text-foreground aria-[current]:bg-secondary aria-[current]:text-primary", breedte);
  const module_ = (item: Menumodule) => (
    <li key={item.id}>
      <Link href={item.start} className={modulelink("w-[72px] breed:w-14")} aria-current={item.id === module?.id ? "true" : undefined} title={item.naam}>
        <ModuleIcoon icoon={item.icoon} />
        <span>{item.kort}</span>
      </Link>
    </li>
  );
  const modules = "flex gap-1 breed:grid breed:gap-1.5";

  const huis = module?.huizen ? huisVan(pad, module.huizen) : null;
  // Op de gsm, in een module met eigen tabs: die tabs onderaan, en de modules onder Meer.
  const tabs = metBalk ? module?.tabs : undefined;
  const onderbalk = "fixed inset-x-0 bottom-0 z-30 justify-center border-t bg-vlak pt-1 pr-[max(8px,env(safe-area-inset-right))] pb-[max(4px,env(safe-area-inset-bottom))] pl-[max(8px,env(safe-area-inset-left))]";

  return (
    <div className={cn("ui", metBalk ? "breed:pl-[calc(var(--modulebalk)+var(--paneel))]" : "breed:pl-[232px]")}>
      <header className="sticky top-0 z-30 mb-[22px] flex items-center gap-3 border-b bg-vlak py-2 pr-[max(16px,env(safe-area-inset-right))] pl-[max(16px,env(safe-area-inset-left))] breed:hidden" data-topbalk="">
        <Link className="font-heading font-bold text-foreground no-underline" href="/">
          Jandra
        </Link>
        {metBalk && module ? <span className="text-muted-foreground">{module.naam}</span> : null}
        <Button type="button" variant="outline" className={cn("ml-auto", tabs && "hidden")} aria-expanded={open} aria-controls="zijmenu" onClick={() => setOpen((was) => !was)}>
          {open ? "Sluiten" : "Menu"}
        </Button>
      </header>

      {metBalk ? (
        <nav
          className={cn(
            onderbalk,
            tabs ? "hidden" : "flex",
            "flex-row gap-1 breed:fixed breed:inset-y-0 breed:right-auto breed:left-0 breed:z-[41] breed:box-content breed:flex breed:w-(--modulebalk) breed:flex-col breed:items-center breed:justify-start breed:gap-3.5 breed:border-t-0 breed:border-r breed:pt-3.5 breed:pr-0 breed:pb-4 breed:pl-[env(safe-area-inset-left)]",
          )}
          aria-label="Modules"
        >
          <Link
            className="hidden size-[34px] place-items-center rounded-[10px] bg-foreground font-heading text-[17px] font-bold text-background no-underline aria-[current]:shadow-[0_0_0_2px_var(--vlak),0_0_0_4px_var(--accent)] breed:grid"
            href="/"
            title="Start"
            aria-current={pad === "/" ? "page" : undefined}
          >
            J
          </Link>
          <ul className={modules}>{menu.filter((item) => !item.onderaan).map(module_)}</ul>
          <ul className={cn(modules, "breed:mt-auto")}>{menu.filter((item) => item.onderaan).map(module_)}</ul>
        </nav>
      ) : null}

      {tabs ? (
        <nav className={cn(onderbalk, "flex breed:hidden")} aria-label={module?.naam}>
          <ul className="flex gap-1">
            {tabs.map((tab) => (
              <li key={tab.pad}>
                <Link href={tab.pad} className={modulelink("w-16")} aria-current={actief === tab.pad ? "page" : undefined}>
                  <ModuleIcoon icoon={tab.icoon} />
                  <span>{tab.naam}</span>
                </Link>
              </li>
            ))}
            <li>
              <button type="button" className={modulelink("w-16")} aria-expanded={open} aria-controls="zijmenu" onClick={() => setOpen((was) => !was)}>
                <ModuleIcoon icoon="meer" />
                <span>Meer</span>
              </button>
            </li>
          </ul>
        </nav>
      ) : null}

      <aside
        id="zijmenu"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[min(300px,86vw)] flex-col gap-3.5 overflow-hidden border-r bg-vlak pt-[18px] pr-3 pb-4 pl-[max(12px,env(safe-area-inset-left))] transition-[transform,visibility] duration-200 motion-reduce:transition-none",
          // Op de gsm schuift het menu van links in beeld; op een breed scherm staat het er altijd.
          open ? "visible translate-x-0 shadow-[0_0_28px_rgb(0_0_0/0.25)]" : "invisible -translate-x-full",
          "breed:visible breed:translate-x-0 breed:shadow-none",
          metBalk ? "breed:left-[calc(var(--modulebalk)+1px+env(safe-area-inset-left))] breed:w-(--paneel) breed:pl-3" : "breed:w-[232px]",
        )}
      >
        {metBalk ? (
          <div className="px-2.5 font-heading text-xl font-bold">{module?.naam ?? "Start"}</div>
        ) : (
          <Link className="px-2.5 font-heading text-xl font-bold text-foreground no-underline" href="/">
            Jandra
          </Link>
        )}
        <nav aria-label={module?.naam ?? "Menu"} className="grid min-h-0 flex-1 content-start gap-1 overflow-y-auto overscroll-contain">
          {module?.huizen && huis ? (
            <>
              <label className="mx-2.5 mt-0.5 mb-1.5 grid gap-0.5 text-xs text-muted-foreground">
                <span>Huis</span>
                <select
                  className="h-9 w-full rounded-lg border border-input bg-vlak px-2 text-[15px] text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  value={huis.id}
                  onChange={(gebeurtenis) => {
                    // Naar hetzelfde onderdeel van het gekozen huis, of zijn overzicht.
                    const gekozen = module.huizen?.find((ander) => String(ander.id) === gebeurtenis.target.value);
                    if (gekozen) router.push(wisselPad(pad, huis, gekozen));
                  }}
                >
                  {module.huizen.map((ander) => (
                    <option key={ander.id} value={ander.id}>
                      {ander.naam}
                    </option>
                  ))}
                </select>
              </label>
              {huis.secties.map((deel, index) => sectie(deel, `huis-${index}`))}
            </>
          ) : null}
          {module?.secties.map((deel, index) => sectie(deel, `sectie-${index}`))}
          {tabs ? (
            // Enkel op de gsm zichtbaar: daar staan de modules niet meer onderaan.
            <div className="breed:hidden">
              <h2 className={menukop}>Modules</h2>
              <ul className={menulijst}>
                {menu
                  .filter((item) => item.id !== module?.id)
                  .map((item) => (
                    <li key={item.id}>
                      <Link href={item.start} className={menulink}>
                        {item.naam}
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
          {module === null ? (
            // Op de startpagina: de modules zelf, met hun eerste pagina.
            <ul className={menulijst}>
              {link({ pad: "/", naam: "Start" })}
              {menu.map((item) => (
                <li key={item.id}>
                  <Link href={item.start} className={menulink}>
                    {item.naam}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </nav>
        <div className="grid gap-2 border-t px-2.5 pt-3 text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
          <span>
            {wie}
            <span> · {rol}</span>
          </span>
          {weergave}
          {afmelden}
        </div>
      </aside>

      {open ? <div className="fixed inset-0 z-[35] bg-black/35 breed:hidden" aria-hidden="true" onClick={() => setOpen(false)} /> : null}

      <main className={cn(OMHULSEL, "breed:pt-7", metBalk && "max-breed:pb-[calc(96px+env(safe-area-inset-bottom))] max-breed:has-[.stroom]:pb-[calc(54px+max(4px,env(safe-area-inset-bottom)))]")}>{children}</main>
    </div>
  );
}
