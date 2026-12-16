-- Gezin, stap 3c: de koppeling met Google Agenda. Wie koppelt, krijgt in het
-- eigen Google-account een agenda "Gezin" waarin de hub de afspraken van het
-- gezin zet. De toestemming zelf staat versleuteld in de kluis (gezin_kluis),
-- niet hier.
--
--   gezin_koppelingen    per persoon één koppeling: met welk account, welke
--                        agenda de hub er maakte, wat die persoon toeliet, en
--                        hoe de laatste ronde liep.
--   gezin_agenda_items   welke kaart welke afspraak is in iemands agenda, met
--                        een afdruk van wat de hub er laatst in zette. Van de
--                        inhoud van iemands eigen agenda's staat hier niets:
--                        die wordt nooit bewaard.
--
-- Mag meermaals lopen.

create table if not exists gezin_koppelingen (
  persoon_id      uuid         primary key references gezin_personen (id) on delete cascade,
  -- Het adres van het Google-account, zoals die persoon het bij het koppelen opgaf. Leeg als het niet gekend is.
  account         text         not null default '' check (char_length(account) <= 320),
  -- Het nummer van de agenda "Gezin" bij Google; leeg tot de eerste ronde ze maakte.
  agenda_id       text         check (agenda_id is null or char_length(agenda_id) between 1 and 300),
  -- Of de hub mag zien wanneer deze persoon bezet is in de eigen agenda's.
  leest_bezet     boolean      not null default false,
  -- actief: werkt. verlopen: Google weigert de toestemming; opnieuw koppelen.
  staat           text         not null default 'actief' check (staat in ('actief', 'verlopen')),
  laatste_ronde   timestamptz,
  laatste_fout    text         check (laatste_fout is null or char_length(laatste_fout) <= 300),
  -- Hoeveel wijzigingen na de laatste ronde nog wachtten.
  wacht           integer      not null default 0 check (wacht >= 0),
  created_at      timestamptz  not null default now(),
  updated_at      timestamptz  not null default now()
);

alter table gezin_koppelingen enable row level security;

create table if not exists gezin_agenda_items (
  persoon_id      uuid         not null references gezin_koppelingen (persoon_id) on delete cascade,
  -- Geen verwijzing: een kaart die gewist is, moet hier blijven staan tot de afspraak bij Google ook weg is.
  kaart_id        uuid         not null,
  event_id        text         not null check (char_length(event_id) between 1 and 1100),
  afdruk          text         not null check (char_length(afdruk) between 1 and 64),
  updated_at      timestamptz  not null default now(),
  primary key (persoon_id, kaart_id)
);

alter table gezin_agenda_items enable row level security;

notify pgrst, 'reload schema';
