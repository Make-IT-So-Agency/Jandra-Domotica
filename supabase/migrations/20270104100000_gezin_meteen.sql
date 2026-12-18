-- Gezin, meldingen meteen: wat in het gesprek gebeurt, kan ook meteen een
-- melding geven, naast de bundel van 's ochtends en 's avonds.
--
--   gezin_meldinstellingen     per persoon en per soort of ze meteen komt:
--                              een vraag aan jou, iets dat op jou gezet is,
--                              een antwoord van de ander, iets van de
--                              assistent, een gewoon bericht.
--   gezin_gezinschat_gelezen   wanneer er voor het laatst een melding "nieuw
--                              bericht" vertrok. Na de eerste blijft het stil
--                              tot je het gesprek opende: dan gaat dit veld
--                              weer leeg.
--
-- Herhaalbaar: een tweede keer draaien verandert niets.

alter table gezin_meldinstellingen add column if not exists vraag      boolean not null default true;
alter table gezin_meldinstellingen add column if not exists toewijzing boolean not null default true;
alter table gezin_meldinstellingen add column if not exists antwoord   boolean not null default true;
alter table gezin_meldinstellingen add column if not exists assistent  boolean not null default true;
alter table gezin_meldinstellingen add column if not exists bericht    boolean not null default true;

alter table gezin_gezinschat_gelezen add column if not exists bericht_gemeld_op timestamptz;

notify pgrst, 'reload schema';
