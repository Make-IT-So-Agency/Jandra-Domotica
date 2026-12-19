-- Gezin, antwoorden op een bericht: een bericht in het gesprek kan naar een
-- ander bericht wijzen, zoals een citaat in WhatsApp.
--
--   gezin_gezinschat.antwoord_op   het bericht in het gezinsgesprek waarop
--                                  dit een antwoord is.
--   gezin_gesprek.antwoord_op      hetzelfde in het eigen gesprek met de
--                                  assistent; dat kan ook naar een bericht
--                                  uit het gezinsgesprek wijzen.
--   gezin_meldinstellingen.reactie of een antwoord op jouw bericht meteen
--                                  een melding geeft.
--
-- Bewust zonder verwijzing naar de tabel: het bericht waarop je antwoordt kan
-- in een van beide gesprekken staan, en kan later gewist of privé gemaakt
-- worden. Dan blijft het antwoord staan en toont het gesprek "gewist". De
-- tekst van het oorspronkelijke bericht wordt nooit mee bewaard: wat privé
-- wordt, blijft zo nergens anders hangen.
--
-- Herhaalbaar: een tweede keer draaien verandert niets.

alter table gezin_gezinschat add column if not exists antwoord_op uuid;
alter table gezin_gesprek    add column if not exists antwoord_op uuid;

alter table gezin_meldinstellingen add column if not exists reactie boolean not null default true;

notify pgrst, 'reload schema';
