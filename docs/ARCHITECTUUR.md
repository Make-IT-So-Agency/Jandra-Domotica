# Achtergrond en gemaakte keuzes

Voor wie later iets aan deze code wil veranderen — ook als dat jijzelf bent
over twee jaar.

## Hoe de stukken samenhangen

```
evcc  ──/api/sessions──▶  Home Assistant  ──HTTPS + sleutel──▶  Vercel-app
(sessiedatabank)          (HACS-integratie)                     │
                                                                ▼
                                                          Supabase
                                                          (Postgres)
```

De richting van die middelste pijl is de belangrijkste keuze in dit ontwerp.

### Waarom Home Assistant duwt, en de app niet trekt

Een app op Vercel kan niet zomaar bij een computer thuis achter een router. De
gebruikelijke oplossingen — poorten openzetten, een tunnel, Nabu Casa — vragen
allemaal onderhoud en zetten iets van het thuisnetwerk bloot aan het internet.

Daarom werkt het omgekeerd: Home Assistant maakt zelf een uitgaande verbinding
naar de app en levert de sessies af. Er hoeft niets open te staan, er is geen
tunnel, en een router die van IP-adres wisselt maakt niets uit.

### Waarom de sessies uit evcc komen en niet uit Home Assistant

De recorder van Home Assistant bewaart standaard tien dagen. evcc houdt zijn
eigen sessiedatabank bij, met begin- en eindmeterstand per sessie. Die is
volledig én preciezer, en laat toe om ook met terugwerkende kracht te
rapporteren.

De integratie leest dus `GET /api/sessions` bij evcc rechtstreeks uit, en
gebruikt Home Assistant enkel als de altijd-aan computer die dat periodiek
doorstuurt.

### Waarom Supabase en niet alleen Vercel

Vercel-functies bewaren niets tussen twee bezoeken. Er moet dus een databank
zijn. De app praat met Supabase via de `service_role`-sleutel en enkel
server-side; Row Level Security staat aan zonder policies, zodat de publieke
sleutel niets kan.

## Keuzes rond de cijfers

### Het tarief moet bevestigd worden

De overheid publiceert het maximumbedrag per kWh als **tekst op een webpagina**,
niet als gegevensbron. Er is geen API, en de vorm van die pagina kan wijzigen.

De app haalt het cijfer daarom best-effort op en bewaart het als *onbevestigd*,
samen met de zin waaruit het komt. Pas na één klik op **Bevestigen** wordt
ermee gerekend. Zonder bevestigd tarief weigert de app een rapport te maken.

Dat is bewust één klik meer werk: het alternatief is dat een gewijzigde
webpagina stilzwijgend tot een verkeerd bedrag op een onkostennota leidt.

Werkt de automatische ophaling niet meer? Dan is er niets stuk — je vult het
bedrag zelf in, en eventueel pas je bij **Instellingen** de bron-URL aan.

### Btw is instelbaar, niet vastgelegd

Of het gepubliceerde bedrag btw bevat, staat per tarief opgeslagen
(`includes_vat`) in plaats van vast in de code. Standaard *inclusief*, want het
gaat om een consumentenprijs, maar je kan het per kwartaal omzetten zonder de
code aan te raken. Ook het btw-percentage staat per tarief.

### Afronden gebeurt per regel

Elke sessieregel wordt op de eurocent afgerond, en het totaal is de som van die
afgeronde regels. Zo telt de kolom op het rapport exact op tot het eindtotaal —
wat een boekhouder verwacht van een document waarop terugbetaald wordt.

Het btw-bedrag is altijd het *verschil* tussen inclusief en exclusief, nooit
een eigen afronding. Anders zou "excl + btw = incl" op een regel niet meer
kloppen.

`afrondenCent()` corrigeert eerst de binaire representatiefout: € 1,005 wordt
opgeslagen als 1,00499999999999989 en zou anders op € 1,00 uitkomen in plaats
van € 1,01.

### Periodes lopen op Belgische tijd

Sessies staan in UTC, maar "juli" loopt van 1 juli 00:00 Belgische tijd tot
1 augustus 00:00 Belgische tijd. In de winter scheelt dat een uur met UTC, in
de zomer twee. `lokaleDatumNaarUtc()` in `web/lib/periods.ts` rekent dat om,
met een tweede passage voor de dagen waarop het uur verzet wordt.

Zonder die correctie zou een sessie van 30 juni om 23:30 in het juli-rapport
belanden.

### Bewaarde rapporten zijn momentopnames

Een rapport bewaart de volledige berekening als JSON (`reports.snapshot`), niet
alleen een verwijzing naar de sessies. Corrigeer je nadien een tarief, dan
verandert een rapport dat je al afgeleverd hebt niet mee. De PDF en de Excel
worden telkens opnieuw uit die momentopname gerenderd, dus ze zijn ook jaren
later nog identiek.

### Sessies zijn idempotent

`sessions.external_id` (`evcc:<id>`) is uniek. Dezelfde sessie meermaals
binnensturen werkt ze bij in plaats van te dupliceren. Daarom mag de integratie
gerust telkens álles opnieuw sturen, en kan je zonder zorgen op **Nu
synchroniseren** drukken.

Een sessie die nog loopt komt binnen met `is_complete = false` en wordt wel
getoond maar niet doorgerekend. Zodra ze afgerond is, wordt dezelfde rij
bijgewerkt.

### De sessie die nu loopt komt uit een andere bron

De sessielijst van evcc bevat enkel afgeronde sessies. Wat er op dit moment
laadt staat alleen in `/api/state`, per laadpunt, zonder sessie-id. De
integratie leest dat mee en stuurt het als aparte `live_sessions`, met een
verzonnen id `evcc:live:<naam van het laadpunt>`.

Daardoor bestaat er per laadpunt hoogstens één lopende rij, die elke
synchronisatie overschreven wordt. Zo'n rij is altijd `is_complete = false` --
de ingest dwingt dat af en gelooft de integratie daarin niet op haar woord --
en telt dus in geen enkel totaal en in geen enkel rapport mee. Zodra de sessie
afgerond is stuurt evcc ze met haar échte id als een gewone rij, en verwijdert
de ingest de lopende versie. Dubbeltellen kan dus niet, ook niet in het korte
moment dat beide rijen naast elkaar bestaan.

Het opruimen gebeurt enkel wanneer `live_observed` waar is. Een evcc dat even
niet antwoordt zou anders elke lopende sessie wissen alsof er niets meer laadt.

## Keuzes rond toegang

### De rol wordt bij elke paginaweergave opgezocht

Het zou goedkoper zijn om de rol in het aanmeldkoekje te stoppen, maar dan
werkt het intrekken van iemands toegang pas nadat die persoon zich opnieuw
aanmeldt. Nu kost het één databankvraag per pagina en is een wijziging meteen
van kracht.

### De middleware weet enkel óf je aangemeld bent

`middleware.ts` draait op de edge-omgeving en mag niet aan de databank. Daarom
is de aanmeldconfiguratie gesplitst: `auth.config.ts` bevat het edge-veilige
deel, `auth.ts` voegt daar de databankcontrole aan toe voor de Node-omgeving.
De middleware stuurt enkel niet-aangemelde bezoekers naar het inlogscherm; het
échte rechtenwerk gebeurt op elke pagina en in elke serveractie apart.

Dat betekent ook: elke serveractie doet zijn eigen controle. Een verborgen knop
is geen beveiliging.

### TOEGELATEN_EMAILS is de noodingang

Adressen in die omgevingsvariabele zijn altijd hoofdbeheerder, wat er ook in
`app_users` staat. Ze kunnen via de app niet gedegradeerd of verwijderd worden.
Zo kan een fout in de app of een verkeerde klik je nooit buitensluiten uit je
eigen installatie, en geraakt de eerste gebruiker binnen bij een lege databank.

### Filteren gebeurt in de databankvraag

Wie geen hoofdbeheerder is, krijgt een `.in("company_id", ...)` mee in de vraag
zelf, niet pas bij het tonen. Zo kan er geen rij van een andere vennootschap
door een vergeten controle op het scherm belanden. De download-URL's van PDF en
Excel controleren dat afzonderlijk, en geven 404 in plaats van 403 bij een
rapport van iemand anders — zo valt er via die URL niet uit te vissen welke
rapporten er bestaan.

### Rapporten maken blijft bij de hoofdbeheerder

Het rapport is de onkostennota van de begunstigde. Dat een vennootschap haar
eigen claim tegen die persoon zou opmaken, klopt niet. Inkijken en downloaden
mag wel; zie `magRapportenMaken()` in `web/lib/rollen.ts`.

### Het kwartaalrapport gaat vanzelf naar de vennootschap

Een rapport dat vanzelf verschijnt zonder dat iemand het weet, is een halve
functie. Daarom stuurt de maandelijkse taak elk kwartaalrapport dat ze maakt
per mail naar het adres van die vennootschap, met de PDF en de Excel in
bijlage. Het maandrapport blijft in de app: dat is er om zelf op te volgen, en
een boekhouder die per kwartaal afrekent zit niet te wachten op twaalf extra
berichten per jaar.

Drie dingen houden die post in toom. Er vertrekt alleen iets voor rapporten die
de taak **zelf in die ronde gemaakt heeft** -- bestond het rapport al, dan is
het ergens anders vandaan gekomen en beslist iemand zelf wat ermee gebeurt, dus
een nieuwe taak kan nooit een stapel oude rapporten alsnog de deur uit sturen.
`reports.emailed_at` zorgt dat hetzelfde rapport nooit twee keer vertrekt.
En zonder `RESEND_API_KEY` verstuurt de taak niets: zo kan de code uitgerold
worden zonder dat er meteen post op gang komt, en zet je het aan door het
geheim in te vullen. Die sleutel staat bewust enkel op production, zodat een
voorbeelduitrol nooit echte post kan versturen.

Het rapport wordt eerst bewaard en pas daarna verstuurd, en `emailed_at` wordt
pas geschreven als de mail echt weg is. Mislukt het versturen, dan staat het
rapport er nog en kan het alsnog met de hand gedownload worden; de lijst met
bewaarde rapporten toont per kwartaalrapport of het vertrokken is.

## Wat opzettelijk niet gebeurt

- **Geen toewijzing per auto.** Toewijzing gebeurt per laadpaal, zoals gekozen.
  Het voertuig staat nergens meer op het scherm of in een document, omdat evcc
  het in deze opstelling niet invult. Wil je later per auto toewijzen, dan is
  `sessions.vehicle` nog altijd het aanknopingspunt: de kolom wordt nog gevuld.
- **Geen zonne-energie in het rapport.** `solar_percentage` komt binnen en het
  overzicht splitst het verbruik in net en zon, maar het rapport zwijgt erover
  en de berekening gebruikt het niet. Het rapport is voor de boekhouder; welk
  deel van je eigen dak kwam, is een interne zaak.
- **Geen doorrekening tussen de twee vennootschappen.** Elk rapport staat op
  zich, met jou als begunstigde.

## Waar wat staat

| Bestand | Waarvoor |
| --- | --- |
| `custom_components/laadkosten/session_mapper.py` | evcc-sessies omzetten; los te testen, geen HA-afhankelijkheid |
| `custom_components/laadkosten/api.py` | Praten met evcc en met de app |
| `supabase/migrations/` | Het databankschema, in volgorde van tijdstempel |
| `scripts/test-migraties.sh` | Draait de migraties tweemaal tegen een lege Postgres, en toetst de conflictdoelen |
| `scripts/controleer-conflictdoelen.mjs` | Leest de `onConflict` uit de webapp en eist een unieke index op precies die kolommen |
| `scripts/controleer-omgevingsnamen.mjs` | Eist dat elk geheim uit het manifest ook echt doorgegeven wordt in de uitrolworkflow |
| `scripts/sql/` | Vragen aan de databank, via de workflow SQL uitvoeren |
| `web/lib/rollen.ts` | Wie wat mag; puur, zonder databank, volledig getest |
| `web/lib/mail.ts` | Mail versturen via Resend; staat uit zonder `RESEND_API_KEY` |
| `web/lib/gezin/geheugen.ts`, `geheugen-opslag.ts` | Het geheugen van Gezin: bronnen, kaarten, dingen en verbanden. Lezen loopt langs `gezin_kaarten_voor` en `gezin_dingen_voor`, die de kijker meekrijgen: “enkel voor mij” wordt in de databank afgedwongen |
| `web/lib/gezin/bijlagen.ts`, `bijlagen-opslag.ts` | Foto's bij een bron. De browser verkleint de foto en zet ze met een ondertekende URL rechtstreeks in de privé-bucket `gezin`; de server kijkt na wat aankwam. Lezen loopt langs `gezin_bijlagen_voor`: wie de bron niet mag zien, krijgt de foto niet. Elke foto staat een tweede keer in `gezin-kopie`, omdat de back-up van Supabase geen bestanden bevat. `/api/cron/gezin` kijkt elke nacht na of beide er staan, zet terug wat uit de hoofdbucket verdween en meldt wat nergens meer staat; het resultaat staat onderaan de pagina Geheugen. De kopie zit in hetzelfde Supabase-project: ze beschermt tegen een verdwenen bestand, niet tegen het verlies van het hele project. |
| `web/lib/gezin/begrijpen.ts`, `verwerken.ts`, `gesprek-opslag.ts` | De chat van Gezin. Een bericht wordt eerst bewaard als bron (`te_verwerken`) en pas na het antwoord aan de browser begrepen (`after`); wat mislukt, herneemt `/api/cron/gezin` 's nachts, hoogstens drie pogingen. De AI-dienst krijgt het geheugen zoals de schrijver het mag zien en antwoordt in een vaste vorm; de code leest die na: ze rekent zelf de datums uit, zoekt de drager op in de afspraak, en verwijst naar bestaande kaarten met K1, K2… in plaats van echte nummers. Alles uit één bericht wordt in één beweging bewaard (`gezin_verwerk_bron`). De afspraak wijzigt nooit vanzelf: de hub toont een voorstel met een knop. Het gesprek (`gezin_gesprek`) bewaart enkel verwijzingen naar kaarten, zodat wissen echt wissen blijft |
| `web/lib/gezin/signalen.ts`, `signalen-opslag.ts` | Vandaag van Gezin. Zonder AI: gewone code beslist wat bij wie komt (wie de kaart draagt, anders wie fase 1 van haar taak draagt, anders wie het ingaf; iets “enkel voor mij” enkel bij de eigenaar) en wanneer (de avond ervoor; wat vervalt dertig dagen vooraf). `zetSignalenKlaar` loopt 's nachts in `/api/cron/gezin` en meteen nadat er een kaart bijkwam; de unieke index op `gezin_signalen` houdt dubbels tegen, en per persoon komen er hoogstens acht nieuwe per dag bij. Lezen haalt de kaart op zoals de kijker ze mag zien. Elke reactie komt ook in `gezin_reacties`, als leerstof voor later. Een pauze (`gezin_pauzes`) laat alles zwijgen zonder iets te wissen |
| `web/lib/gezin/meldingen.ts`, `meldingen-opslag.ts`, `web/app/sw.js`, `web/app/manifest.ts` | De app op de gsm. Het manifest en het pictogram (`/pictogram/<grootte>`, getekend door de server) maken de app installeerbaar; de service worker (`/sw.js`) toont enkel meldingen en bewaart geen pagina's. Een toestel schrijft zich in bij de meldingsdienst van zijn browser en de server bewaart dat adres (`gezin_toestellen`); hij stuurt enkel naar de bekende meldingsdiensten. `/api/cron/gezin-meldingen` loopt elk uur en verstuurt 's ochtends en 's avonds (Belgische tijd) één gebundelde melding per persoon; de rij in `gezin_meldingen` wordt eerst aangemaakt, zodat er nooit twee vertrekken. Komt ze op geen enkel toestel aan, dan gaat er een mail. Een adres dat de dienst dood verklaart, of vijf keer op rij faalt, gaat weg. Staat uit zonder `VAPID_PUBLIC_KEY` en `VAPID_PRIVATE_KEY` |
| `web/lib/gezin/delen.ts`, `ingangen-opslag.ts`, `web/app/gezin/delen/`, `web/app/api/gezin/in` | Delen naar de hub vanuit andere apps. Op Android staat de app in het deelblad (`share_target` in het manifest); de service worker vangt het gedeelde op, zet het opzij op het toestel en stuurt door naar de pagina Delen, waar de browser de foto's verkleint zoals overal. Op iPhone en iPad stuurt een Opdracht naar `/api/gezin/in` met een persoonlijke sleutel; de databank kent enkel de vingerafdruk (`gezin_ingangen`), een sleutel mag honderd keer per dag, en de server verkleint de foto's zelf en haalt de plaats eruit. Wat binnenkomt, gaat de chat in als een gewoon bericht: inhoud, nooit een opdracht |
| `web/lib/gezin/week.ts`, `web/app/gezin/week/` | De week: de agenda van het hele gezin per dag, met bij elk punt wie het draagt (de kaart zelf, anders fase 5 van de taak, anders fase 1). Daaronder de punten voor het weekoverleg (wie neemt dit, wat bleef een week liggen, wat kon iemand niet) en wat elk sinds maandag afvinkte: informatie, geen score. Op zondagavond gaat de melding "De week staat klaar" mee met de avondronde. Alles uit regels, zonder AI; kaarten enkel voor de ander komen er niet in |
| `web/lib/gezin/gezinschat.ts`, `gezinschat-opslag.ts`, `web/app/gezin/gezinschat/`, `web/app/api/cron/gezin-gezinschat` | De gezinschat: één gesprek voor de volwassenen en de hub (`gezin_gezinschat`). De hub leest niet elk bericht apart: een taak die om de vijf minuten loopt, neemt alles wat nieuw is zodra het drie minuten stil is (`gezin_neem_gezinschat`), en leest het in één keer; wie "hub, …" zegt, krijgt meteen antwoord. Ze zegt enkel iets als ze aangesproken werd of iets onthield; wat ze onthoudt, krijgt één bron met kanaal `gezinschat`, die nooit privé kan worden. De AI-dienst krijgt hier enkel kaarten en dingen mee die het hele gezin ziet. 's Ochtends begint de hub hoogstens één keer zelf, met vaste zinnen en zonder AI, over wat de komende week niemand draagt of botst; elk punt maar één keer. Een vraag aan de ander (`gezin_vragen`, vanop Vandaag of met "vraag Sandra of ze…" in de eigen chat, herkend met een vaste regel) krijgt ja, nee of later; ze gaat één keer mee in de gebundelde melding, en na twee dagen zonder antwoord ziet de vrager dat op Vandaag |
| `web/lib/gezin/ai/` | De AI-dienst van Gezin: één deur (`vraagAi`), model en inspanning per soort werk in de databank, elk verbruik gelogd; staat uit zonder sleutel |
| `web/lib/gezin/kluis.ts`, `kluisregels.ts` | De kluis (`gezin_kluis`): geheimen die je in de app ingeeft in plaats van bij Vercel. Versleuteld met AES-256-GCM (`lib/bouw/geheim.ts`), met een sleutel die uit `AUTH_SECRET` afgeleid is; wie enkel de databank heeft, kan er niets mee. Erin: de sleutel van de AI-dienst (pagina AI-dienst, enkel de hoofdbeheerder; het scherm toont daarna enkel de laatste vier tekens) en het sleutelpaar voor de meldingen, dat de app zelf maakt met één knop. Wat in de app staat, wint van het geheim met dezelfde rol bij Vercel (`ANTHROPIC_API_KEY`, `VAPID_*`). Wijzigt `AUTH_SECRET`, dan is de kluis onleesbaar: de sleutel opnieuw ingeven, en meldingen opnieuw aanzetten op de server en op elk toestel |
| `web/lib/gezin/mail-in.ts`, `mail-opslag.ts`, `web/app/api/gezin/mail/`, `web/app/gezin/mail/` | Mail die binnenkomt (stap 3a). De gezinsmailbox stuurt door naar een ontvangstadres van Resend; Resend verwittigt `/api/gezin/mail` (zonder aanmelding, wel met zijn handtekening: HMAC-SHA256 met het geheim van de webhook, dat in de kluis staat). De verwittiging bevat enkel afzender en onderwerp. Wat een gezinslid zelf doorstuurt (het adres waarmee het aanmeldt, én de mailserver bevestigt dat adres via DMARC) en wat van een toegelaten afzender komt (`gezin_afzenders`: adres of domein), haalt de hub bij Resend op en leest ze zoals een bericht: tekst, pdf’s en foto’s gaan naar de AI-dienst, bewaard wordt enkel wat ze eruit onthoudt, met de tekst van de mail als bron (kanaal `mail`, vertrouwen `doorgestuurd` of `van_buiten`). Bijlagen worden niet bewaard. Al de rest wacht ongelezen op de pagina Mail tot iemand kiest. Een mail is van het hele gezin: de AI krijgt enkel mee wat het hele gezin ziet, en een mail levert nooit een voorkeur, een wijziging van de afspraak of iets om te vergeten op. Hoogstens 60 mails per dag; de nachtelijke ronde leest wat bleef liggen |
| `web/lib/gezin/agenda.ts`, `agenda-opslag.ts`, `web/app/gezin/agenda/`, `web/app/api/gezin/google/terug/`, `web/app/api/cron/gezin-agenda/` | Google Agenda (stap 3c). Elk gezinslid koppelt voor zichzelf en kan dat losmaken. De hub vraagt Google twee toestemmingen: `calendar.app.created` (een eigen agenda “Gezin” maken en enkel daarin schrijven) en, als die persoon dat aanvinkt, `calendar.freebusy` (wanneer die bezet is: enkel begin en einde). Iemands eigen afspraken kan de hub dus niet lezen. De blijvende toestemming staat versleuteld in de kluis (`google:<persoon>`); de client is die van het aanmelden, of een eigen in de kluis (`google:client`). Om het kwartier zet een ronde de agenda gelijk met de kaarten die die persoon mag zien (gebeurtenissen en ritmes; “enkel voor mij” van een ander komt er nooit in); `gezin_agenda_items` onthoudt welke kaart welke afspraak werd. De bezette blokken vraagt De week op het moment zelf op: ze worden niet bewaard en gaan niet naar de AI-dienst. Welke oproep naar Google gaat, staat in vaste code; de AI beslist dat nooit. De terugweg: elke ronde vraagt eerst wat in de agenda “Gezin” wijzigde (met het merkteken van Google, `sync_token`; een eigen schrijfbeurt herkent de hub aan het merk `etag` van de afspraak). Een andere titel, dag of uur verbetert de kaart (de oude versie blijft, bron met kanaal `agenda`); een afspraak die iemand er zelf bij zette, wordt een kaart voor het hele gezin; wat in Google gewist werd, zet de hub terug, want wissen gebeurt in de hub. Beschrijving, plaats en genodigden neemt ze niet over, en afspraken die terugkomen maakt ze niet zelf aan. Een botsing meteen horen (`botsing.ts`): komt er in de chat of de gezinschat een afspraak met een uur bij, dan zoekt vaste code of ze binnen het uur valt van een andere afspraak van dezelfde persoon, of in een blok waarin die persoon bezet is; de zinnen staan bij het antwoord (`bewijs.botsingen`) en komen niet van de AI. In de gezinschat tellen enkel kaarten mee die het hele gezin ziet. Wie rijdt en wat mee moet: bij een afspraak op een dag onthoudt de hub in het vrije deel van de kaart (`kenmerken`) welke volwassene rijdt en een korte lijst van wat mee moet. Het komt uit het bericht (de AI geeft een naam en een lijst, de code houdt enkel een volwassene van het gezin en hoogstens tien korte woorden over) of uit het formulier van de kaart; een verbetering die er niets over zegt, laat het staan. Het staat bij de kaart, op Vandaag, in De week en in de beschrijving van de afspraak in Google. Ontkoppelen trekt de toestemming in bij Google en wist ze |
| `web/lib/gezin/ritmes.ts`, `ritmes-opslag.ts`, `web/app/gezin/ritmes/` | Ritmes (stap 4a). De pagina toont wat terugkomt (de kaarten met een herhaling, met hun volgende keer en hoe zeker) en het beginritme: een vaste lijst voorstellen per taak van de afspraak (de ketel elk jaar, kleren twee keer per jaar), plus de auto. Een voorstel is geen kennis: het staat in de code, niet in het geheugen, en gaat dus ook nooit naar de AI-dienst. Pas als een gezinslid ja zegt (met een eigen dag en hoe vaak), wordt het een gewone ritme-kaart, gezegd door die persoon; `gezin_ritmevoorstellen` onthoudt enkel ja of nee per voorstel, zodat het niet terugkomt. Een nee is terug te halen. Herkennen en leren (stap 4b), allemaal vaste code zonder AI: komt dezelfde titel bij dezelfde taak minstens drie keer voor, telkens even ver uit elkaar (week, twee weken, maand, jaar), dan stelt de hub een ritme voor met de dagen als bewijs; enkel uit kaarten die het hele gezin ziet. Uit de reacties op Vandaag telt ze hoe vaak een ritme gedaan werd, en na twee keer “niet nodig” op rij vraagt ze of het nog nodig is: stoppen (de kaart geldt tot gisteren en blijft bij wat voorbij is) of houden. De hub stopt of start nooit zelf een ritme. Soepeler herkennen (stap 4c): `leesPatroon` aanvaardt een dag speling en overgeslagen keren (een week vakantie), herkent ook twee keer per jaar, en geeft een zekerheid mee (twee keer: misschien; drie keer zonder gat: vrij zeker; vier of meer: zeker; met een gat een trap lager). De AI kijkt ’s nachts mee (`zoekRitmesMetAi`, in de nachtelijke ronde, enkel als de invoer wijzigde): ze krijgt van de losse afspraken die het hele gezin ziet enkel een verwijzing, de titel, de dag en de taak, en zegt welke over hetzelfde gaan, wat ze erin ziet en waarom. Daarvan blijft in `gezin_ritmekandidaten` enkel over welke kaarten samen horen, een vermoeden en één zin. De code rekent elke groep na met de dagen uit de kaarten zelf; vindt ze geen patroon, dan staat het vermoeden er als “onzeker”. De zin van de AI staat enkel op de pagina Ritmes en komt nooit in het geheugen; de titel van een ritme komt altijd uit de kaarten. Een nee onthoudt de hub per onderwerp, zodat het niet terugkomt als de groep verandert. De last per soort taak (stap 4d): elke taak heeft `hoe_vaak` (elke dag, elke week, af en toe; aan te passen op de pagina van de taak), en de pagina Afspraak splitst de telling van het denkwerk daarop uit |
| `web/lib/gezin/dossier.ts`, `dossier-opslag.ts`, `web/app/gezin/dossier.tsx`, `dossier-acties.ts` | Het dossier (stap 4e): op vraag schrijft de AI-dienst een korte samenvatting over één ding of één taak, uit de kaarten die de vrager mag zien (dus ook wat “enkel voor mij” is van de vrager zelf, nooit van de ander). Het is een weergave, geen kennis: het wordt nooit een kaart. `gezin_dossiers` bewaart het per onderwerp en per persoon, met een afdruk van de regels waaruit het geschreven is; wijzigt daar iets (of wordt een kaart gewist), dan toont de hub het niet meer en gaat het weg. Een dossier wordt enkel getoond aan wie het vroeg |
| `web/lib/gezin/onderhoud.ts`, `onderhoud-opslag.ts`, `web/app/gezin/onderhoud/` | Het onderhoud van het geheugen (stap 4f), dat leert uit wat het gezin antwoordt. Elke nacht zoekt vaste code voorstellen volgens negen regels in drie groepen: dubbels (dezelfde titel op dezelfde dag, of zonder dag; hetzelfde uur bij dezelfde taak), wat wellicht niet meer nodig is (iets te doen dat een maand voorbij is, of twee maanden open staat zonder dag; iets om te bekijken van een maand oud) en ritmes die te vroeg, te laat of voor niets komen (twee keer “later”, twee keer te laat afgevinkt, drie keer blijven liggen). Elke regel heeft een stand in `gezin_onderhoudsregels`: vragen (het voorstel staat op de pagina Onderhoud, de zekerste eerst, hoogstens vijf tegelijk), vanzelf (de hub doet het en noteert het) of nooit. Het leren zit per regel: na drie keer ja op rij vraagt de hub of ze het voortaan zelf mag doen, na drie keer nee of ze moet zwijgen; “blijf vragen” geeft vijf antwoorden rust. Waar de hub niet zeker van is (zekerheid onder 0,6) blijft ze altijd vragen, en wat “enkel voor mij” is doet ze nooit vanzelf. Niets wordt gewist: een dubbel wordt opgevolgd door de kaart die blijft, wat vervaagt of stopt krijgt een einddag, en een ritme krijgt `kenmerken.vooraf` (0, 1, 3 of 7 dagen) waarmee de planner rekent. Alles is terug te draaien; dat telt als een nee, en na twee keer terugdraaien van iets wat de hub zelf deed, gaat ze weer vragen |
| `web/lib/gezin/meelezen.ts`, `meelezen-opslag.ts`, `web/app/gezin/meelezen/` | Meelezen (stap 5a): de hub maakt kaarten van wat andere delen van de app al bijhouden. Uit Opvang: per dag één gebeurtenis met per kind de momenten waarop het ingeschreven is of op de reservelijst staat, voor de komende twee maanden. Uit het woningdossier van één gekozen huis: onderhoud als iets te doen op de dag dat het weer moet (zonder dag als het nog nooit gebeurde), en garanties als een weetje dat vervalt. Een bron staat uit tot de hoofdbeheerder ze aanzet (`gezin_meeleesbronnen`). De ronde loopt elke nacht en meteen na het aanzetten: `gezin_meelezen` onthoudt per ding uit de bron de kaart en een afdruk, zodat enkel een wijziging een nieuwe versie geeft (de oude blijft bewaard); wat uit de bron verdwijnt en nog moest komen, krijgt een einddag; een kaart die iemand wiste, komt niet terug tot de bron wijzigt. Het komt binnen als bron van buiten (kanaal `meelezen`, zichtbaar voor het gezin), dus nooit als voorkeur. Vaste code, geen AI |
| `web/lib/gezin/mail-in.ts` (`linksNaar`), `verwerken.ts` (`maakMelding`), `supabase/migrations/20270102100000_gezin_meldingsmail.sql` | De meldingsmail (stap 5b): een afzender kan op “enkel melden” staan, met de site waar de knop heen mag en de taak waar ze bij hoort. Zo’n mail wordt niet gelezen door de AI-dienst en haar tekst wordt niet bewaard: er komt één kaart “te doen” voor vandaag met het onderwerp en een knop naar de site (enkel https-links naar het domein van de afzender of de ingestelde site, één per mail, geen afmeldlinks). Meerdere meldingen van dezelfde afzender op één dag komen op dezelfde kaart, tot ze op Gedaan staat. Een mail die de echtheidscontrole niet haalt, wacht op een keuze. |
| `web/lib/rapport-mail.ts` | Het bericht en de bijlagen van één kwartaalrapport |
| `web/vercel.json` (`regions`), `web/components/bezig.tsx` | Snelheid. De functies van Vercel draaien in Stockholm (`arn1`), waar ook de databank staat: elke databankvraag blijft zo binnen Europa in plaats van heen en terug naar de VS. `Bezig` staat één keer in de layout en laat meteen zien dat een klik aangekomen is: een balk bovenaan na een klik op een link, en een draaiend rondje op de knop van een formulier, die dan niet nog eens ingedrukt kan worden. |
| `web/lib/navigatie.ts` (`tabs`), `web/components/zijmenu.tsx`, `web/app/page.tsx`, `web/app/api/gezin/signaal/`, `web/app/sw.js/`, `web/app/manifest.ts` | De indeling van Gezin, stap 1. Een gezinslid opent de app op Vandaag in plaats van op de modules. Op de gsm zijn de tabs onderaan die van de hub (Vandaag, Week, Chat, Gezin, Meer) zolang je in Gezin zit; de andere modules staan onder Meer. Het menu van Gezin heeft drie groepen: elke dag, nakijken, instellen. Gaat een melding over precies één signaal, dan staan Gedaan en Later op de melding zelf: de service worker stuurt het antwoord naar `/api/gezin/signaal`, achter de gewone aanmelding en enkel vanaf de app zelf. Het icoon toont hoeveel er open staat, en lang drukken geeft snelkoppelingen naar een nieuw bericht, Vandaag en De week. |
| `web/app/gezin/page.tsx`, `invoer.tsx`, `lade.tsx`, `bijblijven.tsx`, `stroom-acties.ts`, `web/lib/gezin/stroom.ts`, `supabase/migrations/20270103100000_gezin_stroom.sql` | De stroom (indeling, stap 2): het gezinsgesprek, het eigen gesprek met de hub en wat open staat op één pagina, `/gezin`. De twee chatpagina's zijn weg; hun adressen sturen door. Bovenaan staat vast wat nog van jou verwacht wordt, met de knoppen erbij. Het invoerveld toont je bericht meteen, en de pagina haalt om de paar seconden op wat de ander of de hub zei. Het veld is één rij zoals in een berichtenapp: een foto-icoon (het toestel vraagt zelf camera of bibliotheek), de tekst, het slotje en sturen; de knoppen in een ballon zijn iconen met een titel. Een bericht is voor het gezin, tenzij het slotje aanstaat; het slotje geldt voor één bericht. Een foto gaat naar de hub, en wat hij eruit onthoudt is voor het gezin. In het gezinsgesprek leest de hub mee zodra het 25 seconden stil is, en meteen als je hem aanspreekt. Een eigen bericht kan achteraf privé: `gezin_maak_gezinschat_prive` verhuist het stuk gesprek in één beweging naar het eigen gesprek en zet de kaarten en hun bron op “enkel voor mij”; dat kan enkel als alles wat de hub toen las van die ene persoon was. De databank weigert een privé-bron zolang er nog een regel uit de gezinschat aan hangt, en omgekeerd. |
| `web/lib/gezin/ochtend.ts`, `web/app/gezin/kaartkop.tsx` | De stroom, afwerking (indeling, stap 3). Het ochtendbericht: in de ochtendronde van de meldingen zet de hub in het gezinsgesprek wat er die dag in de agenda staat, zonder AI en enkel uit kaarten die het hele gezin ziet; hoogstens één per dag, en geen als er niets staat. Het telt niet mee als “nieuw in de gezinschat”. `Kaartkop` is de kop van een kaart, overal dezelfde: in het gesprek, in “Open voor jou” en op Vandaag. |
| `web/lib/gezin/assistent.ts`, `assistent-opslag.ts`, `web/app/gezin/hubnaam.tsx` | De naam van de assistent. De hoofdbeheerder kiest op de pagina AI-dienst één woord; zonder naam heet hij “de hub”. In de code en in elke zin van een actie of een fout staat “de hub”: een scherm zet daar de gekozen naam voor in de plaats, met `hub.de` en `hub.De` in zijn eigen tekst en met `noem` voor een zin die van elders komt, ook een antwoord van de AI-dienst. De assistent krijgt zijn naam mee in zijn opdracht. Aanspreken in het gesprek gaat met de naam die nu geldt; “hub” werkt enkel zolang er geen naam is. De naam geldt met terugwerkende kracht: opgeslagen berichten, citaten en vragen wijzigen niet, maar `hernoem` zet bij het tonen de naam van nu waar “hub” stond, en na een tweede wissel ook waar de vorige naam als aanspreking stond (“@Bert”, “Bert, …”); de vorige namen staan daarvoor bij de instelling. Typ je een apenstaartje in het invoerveld, dan toont het een lijst: de assistent (antwoordt meteen) en de andere volwassenen (krijgen meteen een melding, de enige melding buiten de twee vaste momenten). |
| `web/lib/gezin/aanpassen.ts`, `web/app/gezin/kaart-acties.ts`, `web/app/gezin/kaartkop.tsx`, `web/app/gezin/geheugen/kaart/[id]/page.tsx` | Een kaart aanpassen. Een kaart wordt nooit overschreven: elke aanpassing is een nieuwe versie met een zin die zegt wat er wijzigde, en die zin schrijft de app zelf. Op de kaartpagina staat bovenaan “Aanpassen”, veld per veld en enkel wat bij de soort kaart hoort; “Zet terug zoals het was” maakt een nieuwe versie met de vorige inhoud. “Klopt er iets niet?” stuurt één zin door het gewone lezen, met de kaart zeker in wat de assistent meekrijgt; de pagina toont daarna wat er verschilt. Wie het draagt, staat ook als knop op de kaart zelf (gesprek, “Open voor jou”, Vandaag): één tik. Treft dat iemand anders, dan komt er een regel in het gezinsgesprek waar die persoon “Dat gaat niet voor mij” kan zeggen: niemand draagt het dan nog, en de vraag wie het neemt staat in het gesprek met “Ik neem het”. Het gesprek toont een kaart altijd zoals ze nu is. |
| `web/lib/toegang.ts` | De aangemelde gebruiker met zijn actuele rol |
| `web/lib/gebruikers.ts` | Gebruikers lezen en schrijven in de databank |
| `web/lib/billing.ts` | Kostenberekening en afronding |
| `web/lib/periods.ts` | Maanden en kwartalen in Belgische tijd |
| `web/lib/creg.ts` | Het kwartaaltarief uit het CSV-bestand van CREG lezen; op een gewone webpagina terugvallen op raden in de tekst |
| `web/lib/reports.ts` | Een rapport samenstellen en bewaren |
| `web/lib/pdf.tsx` / `web/lib/excel.ts` | De documenten renderen |
| `web/app/api/ingest/route.ts` | Waar Home Assistant zijn data aflevert |

## De pijplijn

`.github/workflows/ci.yml` draait bij elke push en elke pull request:

| Taak | Wat het bewaakt |
| --- | --- |
| Home Assistant-integratie | de tests op de sessieomzetting, en of elk JSON-bestand nog leesbaar is |
| Webapp | typecontrole, alle tests, en of de app nog te bouwen is |
| Databankschema | het schema tegen een echte Postgres, twee keer na elkaar |
| Geen sleutels in de code | geen `.env`-bestanden, geen vastgelegde tokens |

Die derde taak verdient toelichting: het schema wordt twee keer uitgevoerd. De
installatiegids belooft dat je de scripts gerust mag herhalen, en dit bewaakt
dat die belofte klopt.

`validatie.yml` draait `hassfest` en de HACS-actie, ook wekelijks op maandag.
Die regels wijzigen buiten ons om; zo merk je een probleem vóór je het nodig
hebt in plaats van erna.

Dependabot stelt maandelijks één gebundeld voorstel voor de npm-pakketten en
één voor de GitHub-acties. De CI draait mee op elk voorstel, dus een update die
iets breekt, kleurt rood voor je hem samenvoegt.

## Infrastructuur als code

De draaiende omgeving staat beschreven in `infra/` en wordt toegepast door
`.github/workflows/infra.yml`. De geheimen staan bij GitHub, niet in de
repository en niet op iemands laptop.

### Migreren en uitrollen zijn twee workflows

Bij een push naar `main` lopen ze naast elkaar en staat niet vast wie eerst
klaar is. Dat is met opzet zo gelaten in plaats van er één keten van te maken,
want de juiste volgorde hangt af van wat de wijziging doet: bij een toevoeging
moet de migratie eerst, bij een verwijdering juist de code. Eén vaste volgorde
zou in het tweede geval fout zijn.

Maakt de volgorde uit, dan splits je de wijziging over twee commits en start je
de eerste met de hand. Zie [UITROL.md](UITROL.md).

Elke workflow heeft een eigen `concurrency`-groep: twee keer tegelijk migreren
of uitrollen loopt gegarandeerd mis.

### Migraties

Bestanden met een tijdstempel in `supabase/migrations/`, toegepast met
`supabase db push` vanuit de workflow **Databankmigraties**. Dat is de
standaardwerkwijze van de Supabase CLI; het zusterproject Cadanza doet het
net zo, zodat wie aan allebei werkt niet twee gewoontes hoeft te onthouden.

De CLI houdt zelf bij welke migraties al gedraaid zijn. Pas een reeds toegepaste
migratie daarom nooit achteraf aan — zet de wijziging in een nieuw bestand met
een latere tijdstempel.

Huisregel: elke migratie is idempotent. `scripts/test-migraties.sh` bewaakt dat
door in CI alle migraties twee keer na elkaar tegen een lege PostgreSQL te
draaien. Dat script zet zijn eigen tijdelijke server op met enkel een
unix-socket, dus er is geen service-container nodig en de job loopt naast de
andere in plaats van erachter.

### Omgevingsvariabelen

`infra/vercel-omgeving.json` declareert wélke variabelen bestaan en voor welke
omgevingen, niet wat ze bevatten. De waarden komen uit GitHub Actions-secrets
met dezelfde naam. `scripts/zet-vercel-omgeving.mjs` zet Vercel daarmee gelijk.

Ontbreekt een secret, dan wordt die variabele overgeslagen met een melding in
plaats van een fout. Bij de eerste opzet bestaan de Google-gegevens nog niet, en
de rest moet dan wel al gezet kunnen worden.

Variabelen die bij Vercel staan maar nergens gedeclareerd zijn, worden gemeld
maar niet verwijderd. Automatisch opruimen van iets wat je misschien met opzet
hebt toegevoegd, is een verrassing te veel.

### De databank bevragen

De workflow **SQL uitvoeren** draait een bestand uit `scripts/sql/` via de
Management API van Supabase, die over HTTPS werkt en dus geen rauwe
Postgres-verbinding nodig heeft.

Waarom een bestand uit de repository en niet een vrij invoerveld: zo staat in de
geschiedenis wat er gedraaid heeft en wanneer. Blijkt een cijfer achteraf niet
te kloppen, dan valt er iets na te kijken.

Daarbovenop staat de schakelaar **alleen lezen** standaard aan, die de inhoud in
een read-only transactie verpakt. Dat is een extra slot, geen vervanging van de
eerste eis: de eigenlijke waarborg is dat het bestand via een pull request
binnenkomt.

`scripts/sql/inspecteer-sessies.sql` is de nuttigste van het stel — die zet per
sessie in een kolom waarom ze niet meetelt.

### Uitrollen

Gebeurt vanuit de workflow, niet via de Git-integratie van Vercel. Koppel de
repository daar dus niet: twee systemen die allebei deployen, geeft
verrassingen over wat er nu eigenlijk live staat.

## Tests

```bash
python3 -m pytest tests/     # 20 tests op de sessieomzetting
cd web && npm test           # 76 tests op berekening, periodes, tarieven,
                             # documenten en toegangsrechten
scripts/test-migraties.sh    # alle migraties tweemaal tegen een lege Postgres, plus de conflictdoelen
```

De documenttests genereren een echte PDF en een echte Excel en lezen die weer
in. Dat is traag genoeg om op te vallen, maar het is het enige dat bewijst dat
de rapporten daadwerkelijk renderen op een serveromgeving zonder browser.
