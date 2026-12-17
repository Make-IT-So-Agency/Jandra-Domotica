-- Gezin, stap 5a: meelezen. De hub leest mee uit wat andere delen van de app al
-- bijhouden en maakt er gewone kaarten van, zodat niemand het twee keer moet
-- ingeven: de opvangdagen uit Opvang, en het onderhoud en de garanties uit het
-- woningdossier.
--
--   gezin_meeleesbronnen   per bron: staat ze aan, voor welk huis (bij het
--                          woningdossier), en hoe de laatste ronde liep. Een
--                          bron staat uit tot de hoofdbeheerder ze aanzet.
--   gezin_meelezen         welke kaart bij welk ding uit de bron hoort, met een
--                          afdruk van wat de hub er laatst over wist. Zo maakt
--                          een ronde enkel een nieuwe versie als er iets wijzigde.
--
-- Wat meegelezen is, komt binnen als een bron van buiten (kanaal 'meelezen'):
-- het kan dus nooit een voorkeur of een opdracht worden.
--
-- Mag meermaals lopen.

alter table gezin_bronnen drop constraint if exists gezin_bronnen_kanaal_check;
alter table gezin_bronnen add constraint gezin_bronnen_kanaal_check
  check (kanaal in ('geheugen', 'chat', 'mail', 'agenda', 'gezinschat', 'meelezen'));

create table if not exists gezin_meeleesbronnen (
  bron             text         primary key check (bron in ('opvang', 'woning')),
  aan              boolean      not null default false,
  -- Enkel bij het woningdossier: het huis waaruit de hub meeleest.
  huis_id          bigint       references bouw_huizen (id) on delete set null,
  door_persoon_id  uuid         references gezin_personen (id) on delete set null,
  gelopen_op       timestamptz,
  fout             text         check (fout is null or char_length(fout) <= 300),
  updated_at       timestamptz  not null default now()
);

alter table gezin_meeleesbronnen enable row level security;

create table if not exists gezin_meelezen (
  -- Vast per ding uit de bron, bijvoorbeeld 'opvang:2027-01-04' of 'woning:onderhoud:12'.
  sleutel     text         primary key check (sleutel ~ '^(opvang|woning):[a-z0-9:-]{1,60}$'),
  -- Geen verwijzing: wist iemand de kaart, dan blijft de afdruk staan en komt ze niet vanzelf terug.
  kaart_id    uuid,
  afdruk      text         not null check (char_length(afdruk) between 1 and 64),
  updated_at  timestamptz  not null default now()
);

alter table gezin_meelezen enable row level security;

notify pgrst, 'reload schema';
