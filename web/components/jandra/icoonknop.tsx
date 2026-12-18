import type { ComponentProps, ReactNode } from "react";

import { Button } from "@/components/ui/button";

/** Een knop met enkel een icoon. Wat ze doet, staat in `wat`: voor wie voorleest en als je erboven hangt. */
export function Icoonknop({ wat, children, ...rest }: { wat: string; children: ReactNode } & Omit<ComponentProps<typeof Button>, "children" | "aria-label" | "title">) {
  return (
    <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={wat} title={wat} {...rest}>
      {children}
    </Button>
  );
}
