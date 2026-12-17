import { describe, expect, it } from "vitest";

import type { Persoon } from "@/lib/gezin/afspraak";
import type { Kaart } from "@/lib/gezin/geheugen";
import { MAX_OCHTENDREGELS, ochtendbericht, ochtendregel } from "@/lib/gezin/ochtend";
import type { Weekitem } from "@/lib/gezin/week";

const PERSONEN = [{ id: "s", naam: "Sandra", soort: "volwassene" }] as Persoon[];
const item = (titel: string, tijdstip: string | null, drager = "", kenmerken: Record<string, unknown> = {}): Weekitem => ({ kaart: { titel, tijdstip, kenmerken } as unknown as Kaart, drager, samen: false });

describe("het ochtendbericht", () => {
  it("zwijgt als er niets in de agenda staat", () => {
    expect(ochtendbericht([], PERSONEN)).toBeNull();
  });

  it("schrijft het uur zoals je het zegt", () => {
    expect(ochtendregel(item("Zwemmen Finn", "08:30:00"), PERSONEN)).toBe("8u30 Zwemmen Finn");
    expect(ochtendregel(item("Ouderavond", "19:00:00"), PERSONEN)).toBe("19u Ouderavond");
    expect(ochtendregel(item("Schoolreis", null), PERSONEN)).toBe("Schoolreis");
  });

  it("zegt wie het draagt, wie rijdt en wat mee moet", () => {
    expect(ochtendregel(item("Zwemmen Finn", "08:30:00", "Sandra", { rijdt: "s", mee: ["zwemzak"] }), PERSONEN)).toBe("8u30 Zwemmen Finn · Sandra · Sandra rijdt · mee: zwemzak");
  });

  it("telt wat er vandaag staat, in enkelvoud en meervoud", () => {
    expect(ochtendbericht([item("Zwemmen", "08:30:00")], PERSONEN)).toBe("Goedemorgen. Vandaag staat er één ding in de agenda:\n8u30 Zwemmen");
    expect(ochtendbericht([item("A", null), item("B", null)], PERSONEN)?.split("\n")[0]).toBe("Goedemorgen. Vandaag staan er 2 dingen in de agenda:");
  });

  it("noemt hoogstens een handvol dingen en telt de rest", () => {
    const veel = Array.from({ length: MAX_OCHTENDREGELS + 3 }, (_, i) => item(`Ding ${i}`, null));
    const regels = ochtendbericht(veel, PERSONEN)!.split("\n");
    expect(regels).toHaveLength(MAX_OCHTENDREGELS + 2);
    expect(regels[regels.length - 1]).toBe("En nog 3: zie De week.");
  });
});
