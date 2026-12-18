-- Gezin: de assistent kan zelf een kaart dragen.
--
-- Tot nu droeg een kaart een persoon, of "samen". Er komt een derde keuze
-- bij: "hub", voor werk dat de assistent zelf kan afwerken (iemand
-- herinneren, iets opvolgen, iets opzoeken). Wat hij ermee doet, staat in de
-- kenmerken van de kaart; daar is geen nieuwe kolom voor nodig.
--
-- De regel dat enkel "persoon" een persoon heeft, blijft zoals ze was.
--
-- Herhaalbaar: een tweede keer draaien verandert niets.

alter table gezin_kaarten drop constraint if exists gezin_kaarten_draagt_soort_check;
alter table gezin_kaarten add constraint gezin_kaarten_draagt_soort_check check (draagt_soort in ('persoon', 'samen', 'hub'));

notify pgrst, 'reload schema';
