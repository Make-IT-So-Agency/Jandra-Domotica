# Jandra-Domotica

[![CI](https://github.com/Make-IT-So-Agency/Jandra-Domotica/actions/workflows/ci.yml/badge.svg)](https://github.com/Make-IT-So-Agency/Jandra-Domotica/actions/workflows/ci.yml)
[![Validatie](https://github.com/Make-IT-So-Agency/Jandra-Domotica/actions/workflows/validatie.yml/badge.svg)](https://github.com/Make-IT-So-Agency/Jandra-Domotica/actions/workflows/validatie.yml)

Automatisering voor ons gezin. Alles draait in één omgeving: de code in deze
repository, één webapp op Vercel, één databank in Supabase, en GitHub Actions
voor wat lang loopt of een browser nodig heeft. Elke functie is een module
met haar eigen stukje in elk van die lagen en haar eigen tests.

## Modules

| Module | Wat het doet | Waar het draait | Map |
| --- | --- | --- | --- |
| **Laadkosten** | Laadsessies uit evcc doorrekenen en per vennootschap rapporteren | Home Assistant, Vercel, Supabase | `custom_components/laadkosten/`, `web/`, `supabase/` |
| **Opvang** | Buitenschoolse opvang aanduiden in Telegram en automatisch reserveren in i-Active | Vercel, Supabase, GitHub Actions | [`opvang/`](opvang/LEESMIJ.md), `web/lib/opvang/` |
| **Gezin** | Eén gesprek voor het gezin en de hub, met bovenaan wat nog van jou verwacht wordt; een bericht is voor het gezin tenzij je het slotje aanzet, en kan achteraf alsnog privé. Wie wat draagt in ons gezin: de afspraak per taak en per fase, met geschiedenis. Het geheugen: wat de hub weet, als kaarten met hun bron en de foto's die erbij horen, na te kijken, te verbeteren en te wissen; “enkel voor mij” blijft van wie het ingaf. De chat: zeg, plak of fotografeer iets, en de hub zegt terug wat hij onthield, met een wisknop per item; de afspraak wijzigt enkel na bevestiging. Vandaag: wat de hub voor jou klaarzette (iets te doen, wat eraan komt, wat vervalt), met Gedaan, Later, Niet nodig en Kan deze week niet, een pauze voor een taak of het hele gezin, en een bericht als de ander de afspraak wijzigde. Op de gsm: de app op je beginscherm, met hoogstens twee gebundelde meldingen per dag per toestel, en een mail als geen toestel bereikbaar is; delen vanuit andere apps, op Android langs het deelblad en op iPhone en iPad met een Opdracht en een persoonlijke sleutel. De week: de agenda van het hele gezin met wie wat draagt, de punten voor het weekoverleg en wat elk deze week afvinkte, zonder score. De gezinschat: jullie praten met elkaar, de hub leest mee als het stil is, onthoudt wat jullie afspreken en antwoordt enkel als je hem aanspreekt; hij begint hoogstens één keer per dag zelf, over wat niemand draagt of botst. Een vraag aan de ander krijgt ja, nee of later. Mail: wat jullie doorsturen naar het ontvangstadres leest de hub zoals een bericht (een factuur wordt iets te doen met bedrag en vervaldag); van een afzender die niemand toeliet, wacht de mail ongelezen op jullie keuze. Agenda: wie dat wil, koppelt de eigen Google Agenda; de hub zet de afspraken in een eigen agenda “Gezin”, neemt over wat je daar wijzigt of toevoegt, zegt het meteen als een nieuwe afspraak botst, onthoudt bij een afspraak wie rijdt en wat mee moet, en toont in De week wanneer die persoon bezet is, zonder ooit de eigen afspraken te lezen. Ritmes: wat terugkomt, met een beginritme dat de hub per taak voorstelt en dat pas geldt na een ja; de hub herkent ook zelf wat terugkomt, met hoe zeker ze is en met de AI die ’s nachts meekijkt welke afspraken over hetzelfde gaan, en vraagt na twee keer “niet nodig” of een ritme nog nodig is. Dossier: op vraag een korte samenvatting over één ding of één taak, enkel voor wie het vraagt. Onderhoud: de hub stelt voor wat dubbel is, wat niet meer nodig lijkt en welk ritme te vroeg of te laat komt; uit jullie ja en nee leert ze wat ze zelf mag doen en waarover ze moet zwijgen. Meelezen: de opvangdagen uit Opvang en het onderhoud en de garanties uit het woningdossier komen vanzelf in het geheugen, als de hoofdbeheerder die bron aanzet. Een mail die enkel zegt dat er elders iets klaarstaat (zoals van Gimme) wordt een kaart met een knop naar die site, zonder dat de mail zelf gelezen of bewaard wordt. Enkel voor wie bij Gebruikers als gezinslid aangeduid is. Het denkwerk loopt via een instelbare AI-dienst (onder Beheer: de sleutel, model per soort werk, test, verbruik en kost). De sleutel van de AI-dienst geef je in de app in en de sleutels voor de meldingen maakt de app zelf; ze staan versleuteld in de databank | Vercel, Supabase | `web/lib/gezin/`, `web/app/gezin/` |
| **Bouw** | Ons vastgoed, per huis: de plannen van de architect met hun versies, omgezet naar ruimtes per verdieping, de punten voor de elektricien met hun wensenlijst, de keuzes en de planning, het huis in 3D, het geld, de werf, het woningdossier met garanties en onderhoud, een eigen Telegram-bot voor alle huizen, en een persoonlijke link voor de architect en de aannemers | Vercel, Supabase met Storage | [`bouw/`](bouw/LEESMIJ.md), `web/lib/bouw/`, `web/app/vastgoed/` |

### Afspraken voor een nieuwe module

- **Eén `LEESMIJ.md` per module** in een eigen map in de root, die zegt wat
  het doet, waar elk stuk staat en wat er nog met de hand moet.
- **Geen nieuw platform** zonder goede reden. Schermen en webhooks horen in
  `web/`, onder `web/lib/<module>/` en `web/app/...`. Gegevens horen in
  Supabase, via een migratie in `supabase/migrations/`, met de naam van de
  module voor de tabel. Wat lang loopt of een browser nodig heeft, wordt een
  workflow in GitHub Actions.
- **Geen sleutels in de code of in de repository.** Elk geheim staat bij
  GitHub, in de omgeving `productie`, en wordt van daaruit naar Vercel gezet
  (zie `infra/vercel-omgeving.json`). Eén uitzondering: het token van de bot
  van Bouw vul je in de app in, zodat je hem kan koppelen zonder de app te
  verlaten. Het staat versleuteld in de databank, met een sleutel uit
  `AUTH_SECRET` (zie [`bouw/LEESMIJ.md`](bouw/LEESMIJ.md)).
- **Bestanden in een privé-bucket per module** in Supabase Storage, met een
  UUID als pad en nooit de oorspronkelijke naam. De browser laadt ze op en
  bekijkt ze via een ondertekende URL, rechtstreeks bij Storage: een functie
  op Vercel laat maar ongeveer 4,5 MB per aanvraag door.
- **Eén item in het menu.** Een module is een icoon in de modulebalk links,
  met haar pagina's in het paneel ernaast, eventueel in secties. Je voegt ze
  toe in `menuVoor` in `web/lib/navigatie.ts`, met een kort label, een icoon
  en wie ze mag zien. Ze krijgt één eigen basispad, bv. `/laadpalen`.
- **Eén stijl voor alle modules**, beschreven in
  [docs/STIJLGIDS.md](docs/STIJLGIDS.md). Kleuren, lettertypes en hoeken
  staan als tokens bovenaan `web/app/globals.css`; gebruik die in plaats van
  vaste kleuren.
- **Een overdracht vóór het bouwen.** Is de module eerst als prototype
  ontworpen, laat dat gesprek dan een overdracht schrijven met
  [docs/MODULE-BRIEFING.md](docs/MODULE-BRIEFING.md).
- **Telegram voor meldingen en vragen aan het gezin, met één bot per module**
  die meldingen stuurt. Zo lopen de berichten van de modules nooit door
  elkaar. Opvang_bot is de eerste. Geef een bot een neutrale naam: een
  botnaam is in Telegram voor iedereen te vinden.

De CI-badge hierboven dekt alle modules. De mappen `custom_components/` en
`hacs.json` blijven in de root staan: HACS verwacht ze daar.

## Laadkosten

Overzicht en rapportage van de laadkosten van thuisladen, per vennootschap.

Home Assistant leest de laadsessies uit evcc en stuurt ze naar een webapp op
Vercel. Daar reken je ze met één klik door aan het geldende maximumtarief en
krijg je per vennootschap een PDF en een Excel om de terugbetaling mee te
staven.

### Wat het doet

- **Alle sessies uit evcc**, ook die van vóór de installatie: evcc houdt zijn
  eigen sessiedatabank bij, en die wordt volledig ingelezen.
- **Toewijzing per laadpaal.** Elke laadpaal hangt aan één vennootschap; alles
  wat erop geladen wordt, komt op het rapport van die vennootschap.
- **Kwartaaltarief.** Het maximumbedrag per kWh voor terugbetaling van
  thuisladen wijzigt elk kwartaal. De app zoekt het zelf op, maar rekent er pas
  mee nadat jij het bevestigd hebt.
- **Btw apart**, en **meterstanden** als controlegetal naast de optelling van
  de sessies.
- **Maand of kwartaal**, op afroep of automatisch bij het einde van de periode.
- **Toegang per vennootschap.** Elke vennootschap kan haar eigen mensen en
  boekhouder uitnodigen, en ziet daarbij enkel haar eigen cijfers. Jij houdt
  het overzicht over alles.

### Wat je maandelijks moet doen

Openen, kiezen, downloaden. Zie [docs/GEBRUIK.md](docs/GEBRUIK.md) — dat is
één schermpje werk.

### Installeren

De draaiende omgeving staat beschreven in deze repository en wordt toegepast
door GitHub Actions. Je maakt eenmalig de accounts aan, zet de secrets klaar in
de omgeving `productie`, en start twee workflows: **Databankmigraties** en
**Productie uitrollen**.

Stap voor stap in [docs/INSTALLATIE.md](docs/INSTALLATIE.md). Reken op een
uurtje, waarvan het Google-luik voor het inloggen het enige echte klikwerk is.

### Wat waar staat

| Map | Wat het is |
| --- | --- |
| `custom_components/laadkosten/` | De Home Assistant-integratie (installeren via HACS) |
| `web/` | De webapp voor Vercel |
| `supabase/migrations/` | Het databankschema, in volgorde van tijdstempel |
| `infra/vercel-omgeving.json` | Welke omgevingsvariabelen het Vercel-project hoort te hebben |
| `scripts/` | Migraties testen, variabelen gelijkzetten, vragen aan de databank |
| `docs/` | Installatiegids, maandelijkse routine en achtergrond |

### Voor wie later aan de code komt

- Achtergrond en keuzes: [docs/ARCHITECTUUR.md](docs/ARCHITECTUUR.md)
- Uitrollen, en waarom de volgorde uitmaakt: [docs/UITROL.md](docs/UITROL.md)
- Toegang instellen zodat er zo weinig mogelijk handwerk overblijft:
  [docs/AUTONOMIE.md](docs/AUTONOMIE.md)
- Tests draaien:
  ```bash
  python3 -m pytest tests/          # de Home Assistant-integratie
  cd web && npm test                # de webapp
  ```
