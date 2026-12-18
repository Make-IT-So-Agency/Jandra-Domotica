import { Melding } from "@/components/jandra/melding";
import { Pagina, Paginakop } from "@/components/jandra/paneel";

/** Staat in de plaats van een hele pagina, en brengt daarom zijn eigen omhulsel mee. */
export function GeenToegang({ wat, voor = "de hoofdbeheerder" }: { wat: string; voor?: string }) {
  return (
    <Pagina>
      <Paginakop titel="Geen toegang" />
      <Melding soort="let-op">
        <div className="flex flex-col gap-2">
          <p>
            {wat} is voorbehouden aan {voor}.
          </p>
          <p>
            Heb je die rechten nodig? Vraag ze aan wie de app beheert. Wat je wél kan zien,
            staat in het menu.
          </p>
        </div>
      </Melding>
    </Pagina>
  );
}
