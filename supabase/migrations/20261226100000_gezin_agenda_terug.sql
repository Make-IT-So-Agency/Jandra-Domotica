-- Gezin, stap 3c vervolg: de terugweg van Google Agenda naar de hub. Wat
-- iemand in de agenda "Gezin" bij Google wijzigt of toevoegt, neemt de hub
-- over. Daarvoor onthoudt ze twee dingen:
--
--   gezin_agenda_items.etag      het merk dat Google aan een afspraak gaf toen
--                                de hub ze laatst schreef of las. Is het merk
--                                bij Google anders, dan wijzigde iemand ze daar.
--   gezin_koppelingen.sync_token waar de hub gebleven was in de lijst van
--                                wijzigingen, zodat een ronde enkel het nieuwe
--                                opvraagt.
--
-- Mag meermaals lopen.

alter table gezin_agenda_items add column if not exists etag text;
alter table gezin_agenda_items drop constraint if exists gezin_agenda_items_etag_check;
alter table gezin_agenda_items add constraint gezin_agenda_items_etag_check check (etag is null or char_length(etag) <= 200);

alter table gezin_koppelingen add column if not exists sync_token text;
alter table gezin_koppelingen drop constraint if exists gezin_koppelingen_sync_token_check;
alter table gezin_koppelingen add constraint gezin_koppelingen_sync_token_check check (sync_token is null or char_length(sync_token) <= 2000);

notify pgrst, 'reload schema';
