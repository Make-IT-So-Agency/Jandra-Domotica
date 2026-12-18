"use client";

import type { ComponentProps, ReactNode } from "react";

import { Button } from "@/components/ui/button";

/**
 * Een verzendknop die eerst vraagt of het echt moet. Voor wat niet terug te
 * draaien is, zoals een plan met al zijn bestanden verwijderen.
 */
export function Bevestigknop({
  vraag,
  formAction,
  variant = "destructive",
  size,
  children,
}: {
  vraag: string;
  formAction?: (formulier: FormData) => void | Promise<void>;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  children: ReactNode;
}) {
  return (
    <Button
      type="submit"
      variant={variant}
      size={size}
      formAction={formAction}
      formNoValidate
      onClick={(gebeurtenis) => {
        if (!window.confirm(vraag)) gebeurtenis.preventDefault();
      }}
    >
      {children}
    </Button>
  );
}
