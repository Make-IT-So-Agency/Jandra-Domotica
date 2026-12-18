import Link from "next/link";

import type { Menumodule, Paginalink } from "@/lib/navigatie";

import { ModuleIcoon } from "./module-icoon";

/** De snelkoppelingen van een module: bij Vastgoed elk huis, anders haar pagina's. */
function snelkoppelingen(module: Menumodule): Paginalink[] {
  if (module.huizen) {
    return [
      ...module.huizen.map((huis) => ({ pad: huis.paginas[0]?.pad ?? module.start, naam: huis.naam })),
      ...module.secties.flatMap((sectie) => sectie.paginas),
    ];
  }
  return module.secties.flatMap((sectie) => sectie.paginas);
}

/** Een kaart per module, in de volgorde van het menu: Beheer achteraan. Hoort binnen een `<Pagina>`. */
export function Startmodules({ menu }: { menu: Menumodule[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 ruim:grid-cols-3">
      {menu.map((module) => (
        <section
          key={module.id}
          className="group/module relative flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:border-primary/40"
          aria-labelledby={`module-${module.id}`}
        >
          {/* De kop is de link van de hele kaart: zijn ::after ligt over de kaart, de snelkoppelingen liggen erboven. */}
          <Link href={module.start} className="flex items-center gap-2.5 rounded-lg outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
              <ModuleIcoon icoon={module.icoon} />
            </span>
            <h2 id={`module-${module.id}`} className="font-heading text-xl leading-tight font-semibold group-hover/module:text-primary">
              {module.naam}
            </h2>
          </Link>
          <p className="text-xs text-muted-foreground">{module.uitleg}</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {snelkoppelingen(module).map((pagina) => (
              <li key={pagina.pad}>
                <Link href={pagina.pad} className="relative z-10 flex min-h-8 items-center rounded-lg border bg-vlak px-2.5 text-[0.8rem] font-bold hover:border-primary/40 hover:text-primary">
                  {pagina.naam}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
