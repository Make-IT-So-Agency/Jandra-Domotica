-- Gezin, stap 5b: de meldingsmail. Sommige afzenders (zoals het platform van
-- de school) sturen enkel een verwittiging met een link: het bericht zelf
-- staat op hun site. Zo'n afzender krijgt een derde stand naast toegelaten en
-- geblokkeerd: 'melding'. De hub leest de mail dan niet met de AI-dienst en
-- bewaart de tekst niet; ze maakt één kaart "te doen" met een knop die
-- rechtstreeks naar het bericht gaat.
--
--   gezin_afzenders.site      de site waar de link naartoe mag gaan, als die
--                             anders is dan het domein van de afzender.
--   gezin_afzenders.taak_id   bij welke taak zo'n melding hoort: daarmee komt
--                             ze op Vandaag bij wie die taak vooruitziet.
--
-- Mag meermaals lopen.

alter table gezin_afzenders drop constraint if exists gezin_afzenders_staat_check;
alter table gezin_afzenders add constraint gezin_afzenders_staat_check check (staat in ('toegelaten', 'geblokkeerd', 'melding'));

alter table gezin_afzenders add column if not exists site text;
alter table gezin_afzenders drop constraint if exists gezin_afzenders_site_check;
alter table gezin_afzenders add constraint gezin_afzenders_site_check check (site is null or site ~ '^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?\.[a-z]{2,24}$');

alter table gezin_afzenders add column if not exists taak_id uuid references gezin_taken (id) on delete set null;

notify pgrst, 'reload schema';
