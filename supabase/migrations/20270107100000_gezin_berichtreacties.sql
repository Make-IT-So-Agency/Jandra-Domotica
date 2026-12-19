-- Gezin, reageren met een emoji: op een bericht in het gezinsgesprek zet
-- iemand een duimpje of een hartje, zonder er een bericht voor te typen.
--
--   gezin_berichtreacties   wie met welke emoji op welk bericht reageerde.
--                           Hoogstens één per persoon en per bericht: een
--                           tweede keuze vervangt de eerste. Verdwijnt het
--                           bericht, dan verdwijnen de reacties mee.
--
-- Enkel op het gezinsgesprek: in je eigen gesprek met de assistent kijkt
-- niemand mee, dus daar valt niets te reageren.
--
-- Herhaalbaar: een tweede keer draaien verandert niets.

create table if not exists gezin_berichtreacties (
  bericht_id  uuid         not null references gezin_gezinschat (id) on delete cascade,
  persoon_id  uuid         not null references gezin_personen (id) on delete cascade,
  emoji       text         not null check (char_length(emoji) between 1 and 16),
  created_at  timestamptz  not null default now(),

  primary key (bericht_id, persoon_id)
);

alter table gezin_berichtreacties enable row level security;

notify pgrst, 'reload schema';
