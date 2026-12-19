import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { auth, signIn } from "@/auth";
import { Melding } from "@/components/jandra/melding";
import { Button } from "@/components/ui/button";
import { Weergavekeuze } from "@/components/jandra/weergavekeuze";
import { cn } from "@/lib/utils";
import { WEERGAVE_COOKIE, leesWeergave } from "@/lib/weergave";

import geheugenDonker from "./schermen/geheugen-donker.jpg";
import geheugen from "./schermen/geheugen.jpg";
import gesprekDonker from "./schermen/gesprek-donker.jpg";
import gesprek from "./schermen/gesprek.jpg";
import planningDonker from "./schermen/planning-donker.jpg";
import planning from "./schermen/planning.jpg";
import { WisPlancache } from "./wis-plancache";

/**
 * Wat de app doet, in drie schermen. De afbeeldingen komen uit een proefgezin
 * met verzonnen namen: deze pagina staat voor de aanmelding en toont dus
 * nooit iets van het echte gezin.
 */
const TROEVEN = [
  {
    titel: "Je zegt het gewoon",
    tekst: "Typ een zin, deel een foto of stuur een mail van school door. De assistent leest mee en maakt er zelf een kaart van: wat, wanneer en voor wie.",
    bewijs: "Antwoorden op één bericht of reageren met een emoji kan ook, zoals je dat gewoon bent.",
    beeld: gesprek,
    donker: gesprekDonker,
    alt: "Het gesprek: Lies zegt dat Mila dinsdag zwemmen heeft, de assistent maakt er twee kaarten van, en Tom antwoordt op het bericht van Lies. Lies reageerde daarop met een hartje.",
    onder: true,
  },
  {
    titel: "Eén planning voor iedereen",
    tekst: "Twee weken in één compacte lijst. Bij elke regel staat wie het draagt, en de strook bovenaan springt naar de dag die je wil zien.",
    bewijs: "In één oogopslag: wat van jou is, wat van de ander, en wat nog niemand draagt.",
    beeld: planning,
    donker: planningDonker,
    alt: "De planning: een weekstrook bovenaan en daaronder een lijst per dag, met bij elke regel wie het draagt.",
    onder: false,
  },
  {
    titel: "Niets raakt vergeten",
    tekst: "Alles wat ooit gezegd is, staat in het geheugen van het gezin. Je zoekt het op, verbetert het of wist het, en je ziet altijd uit welk bericht het komt.",
    bewijs: "De assistent draagt zelf mee: hij herinnert, volgt op en zoekt uit.",
    beeld: geheugen,
    donker: geheugenDonker,
    alt: "Het geheugen: een doorzoekbare lijst met alles wat de assistent weet, zoals Bib boeken terug en Boodschappen.",
    onder: false,
  },
];

export default async function Inloggen({
  searchParams,
}: {
  searchParams: Promise<{ volgende?: string; error?: string }>;
}) {
  const sessie = await auth();
  if (sessie?.user) redirect("/");

  const { volgende, error } = await searchParams;
  const weergave = leesWeergave((await cookies()).get(WEERGAVE_COOKIE)?.value);

  async function meldAan() {
    "use server";
    await signIn("google", { redirectTo: volgende || "/" });
  }

  const knop = (
    <form action={meldAan} className="flex flex-col items-start gap-2">
      <Button type="submit" size="lg">
        Aanmelden met Google
      </Button>
      <p className="text-sm text-muted-foreground">Enkel voor wie toegang kreeg van het gezin.</p>
    </form>
  );

  return (
    // Buiten het menu: zelf de klasse ui.
    <div className="ui mx-auto flex w-full max-w-[880px] flex-col gap-14 px-4 py-10 breed:py-16">
      <WisPlancache />

      <header className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- het icoon van de app, getekend door een eigen route */}
          <img src="/pictogram/192" alt="" width={56} height={56} className="size-14 rounded-[22.5%] shadow-sm" />
          <p className="font-heading text-lg font-bold">Jandra</p>
        </div>
        <h1 className="font-heading text-[clamp(2.25rem,8vw,4rem)] leading-none font-bold tracking-tight text-balance">
          Het gezin regelen in <span className="text-primary">één gesprek</span>
        </h1>
        <p className="max-w-[34em] text-lg text-muted-foreground">Jandra luistert mee, onthoudt wat gezegd is en toont wie wat draagt. Zo weet iedereen wat er moet gebeuren, zonder lijstjes bij te houden.</p>

        {error ? (
          <Melding soort="fout">{error === "AccessDenied" ? "Dit account heeft geen toegang. Voeg het adres toe aan TOEGELATEN_EMAILS." : "Aanmelden is niet gelukt. Probeer het opnieuw."}</Melding>
        ) : null}

        {knop}
      </header>

      <ol className="flex flex-col gap-14">
        {TROEVEN.map((troef, index) => (
          <li key={troef.titel} className="grid items-center gap-5 breed:grid-cols-2 breed:gap-10">
            <figure className={cn("mx-auto aspect-[9/16] w-[240px] max-w-full overflow-hidden rounded-[2rem] border-[7px] border-[#1f2a26] bg-[#1f2a26] shadow-lg breed:w-[280px] dark:border-[#33403b] dark:bg-[#33403b]", index % 2 === 1 && "breed:order-2")}>
              {/* Twee keer hetzelfde scherm, licht en donker: de stijl toont er één van, en de browser haalt enkel dat ene op. */}
              {/* eslint-disable-next-line @next/next/no-img-element -- een vaste schermafbeelding uit de bundel */}
              <img src={troef.beeld.src} alt={troef.alt} width={troef.beeld.width} height={troef.beeld.height} loading="lazy" className={cn("size-full object-cover dark:hidden", troef.onder ? "object-bottom" : "object-top")} />
              {/* eslint-disable-next-line @next/next/no-img-element -- een vaste schermafbeelding uit de bundel */}
              <img src={troef.donker.src} alt={troef.alt} width={troef.donker.width} height={troef.donker.height} loading="lazy" className={cn("hidden size-full object-cover dark:block", troef.onder ? "object-bottom" : "object-top")} />
            </figure>
            <div className="flex min-w-0 flex-col gap-2.5">
              <span className="grid size-8 place-items-center rounded-full bg-primary font-heading text-sm font-bold text-primary-foreground" aria-hidden="true">
                {index + 1}
              </span>
              <h2 className="font-heading text-[clamp(1.6rem,4.6vw,2.2rem)] leading-tight font-bold tracking-tight text-balance">{troef.titel}</h2>
              <p className="max-w-[30em]">{troef.tekst}</p>
              <p className="max-w-[30em] border-l-[3px] border-secondary pl-3 text-sm text-muted-foreground">{troef.bewijs}</p>
            </div>
          </li>
        ))}
      </ol>

      <section className="flex flex-col gap-4 rounded-2xl bg-secondary p-6 text-secondary-foreground breed:p-8">
        <div className="flex flex-col gap-1.5">
          <h2 className="font-heading text-2xl leading-tight font-bold">Van jullie, en van niemand anders</h2>
          <p className="max-w-[44em]">Wat “enkel voor mij” is, blijft privé, ook voor de ander. En de assistent wijzigt nooit een afspraak zonder dat een van jullie bevestigt.</p>
        </div>
        {knop}
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">De schermen komen uit een proefgezin met verzonnen namen.</p>
        <Weergavekeuze nu={weergave} />
      </footer>
    </div>
  );
}
