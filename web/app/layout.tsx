import { cookies } from "next/headers";
import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, Bricolage_Grotesque } from "next/font/google";
import { Suspense, type ReactNode } from "react";

import { signOut } from "@/auth";
import { Bezig } from "@/components/bezig";
import { Werker } from "@/components/werker";
import { OMHULSEL } from "@/components/omhulsel";
import { Button } from "@/components/ui/button";
import { Zijmenu } from "@/components/zijmenu";
import { lijstHuizen } from "@/lib/bouw/huizen";
import { menuVoor } from "@/lib/navigatie";
import { ROLNAMEN, magBouwZien } from "@/lib/rollen";
import { huidigeGebruiker } from "@/lib/toegang";

import "./stijl.css";
import { Weergavekeuze } from "@/components/jandra/weergavekeuze";
import { WEERGAVE_COOKIE, leesWeergave, themaVan } from "@/lib/weergave";

// Bricolage Grotesque voor titels, namen en grote getallen, met de optische
// maat mee zodat de browser per grootte de juiste vorm kiest. Atkinson
// Hyperlegible voor alle tekst. next/font zet ze mee op de eigen server.
const titelletter = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-bricolage",
  display: "swap",
});

const tekstletter = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-atkinson",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Jandra", template: "%s · Jandra" },
  description: "Automatisering voor ons gezin: laadkosten, opvang en ons vastgoed",
  // Op het beginscherm van een iPhone of iPad opent de app zonder de balken van Safari.
  appleWebApp: { capable: true, title: "Jandra", statusBarStyle: "default" },
  icons: { icon: "/pictogram/192", apple: "/pictogram/180" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Geen maximumschaal: inzoomen moet mogelijk blijven voor wie dat nodig heeft.
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Kan mislukken als de databank onbereikbaar is; het menu mag daar niet de
  // hele app voor onderuit halen.
  const gebruiker = await huidigeGebruiker().catch(() => null);
  // Licht of donker: wat op dit toestel gekozen is, anders volgt de stijl het toestel zelf.
  const weergave = leesWeergave((await cookies()).get(WEERGAVE_COOKIE)?.value);
  // De actieve huizen onder Vastgoed: enkel het nummer, de naam en het soort gaan naar de browser.
  const huizen =
    gebruiker && magBouwZien(gebruiker)
      ? (await lijstHuizen().catch(() => [])).map(({ id, naam, soort }) => ({ id, naam, soort }))
      : [];

  return (
    <html lang="nl" data-theme={themaVan(weergave)} className={`${titelletter.variable} ${tekstletter.variable}`}>
      {/* Heel de app is met de bouwstenen gemaakt: de klasse ui geeft elk element een schone start (zie stijl.css). */}
      <body className="ui">
        {/* useSearchParams vraagt een Suspense-grens. */}
        <Suspense fallback={null}>
          <Bezig teken={Date.now()} />
        </Suspense>
        {gebruiker ? (
          <Zijmenu
            menu={menuVoor(gebruiker, huizen)}
            wie={gebruiker.email}
            rol={ROLNAMEN[gebruiker.rol]}
            weergave={<Weergavekeuze key="weergave" nu={weergave} />}
            afmelden={
              // Een element van de server in een clientcomponent: zonder key klaagt React in ontwikkeling.
              <form
                key="afmelden"
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/login" });
                }}
              >
                <Button variant="outline" type="submit" className="justify-self-start">
                  Afmelden
                </Button>
              </form>
            }
          >
            <Werker />
            {children}
          </Zijmenu>
        ) : (
          <main className={OMHULSEL}>{children}</main>
        )}
      </body>
    </html>
  );
}
