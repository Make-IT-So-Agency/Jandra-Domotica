-- Gezin, deel 2b: delen vanuit andere apps.
--
--   gezin_ingangen  een persoonlijke sleutel waarmee een Opdracht op iPhone of
--                   iPad iets naar de hub stuurt, zonder aanmelding. Enkel de
--                   vingerafdruk (SHA-256) van de sleutel staat hier: de
--                   sleutel zelf zie je één keer, bij het aanmaken. Per ingang
--                   staat wanneer hij laatst werkte.
--
-- Idempotent, Row Level Security aan zonder policies. Voegt enkel iets toe.

create table if not exists gezin_ingangen (
  id               uuid         primary key default gen_random_uuid(),
  persoon_id       uuid         not null references gezin_personen (id) on delete cascade,
  naam             text         not null check (char_length(naam) between 1 and 60),
  sleutel_hash     text         not null check (sleutel_hash ~ '^[0-9a-f]{64}$'),
  laatst_gebruikt  timestamptz,
  gebruikt         integer      not null default 0,
  -- Hoeveel keer vandaag, om misbruik van een gelekte sleutel te begrenzen.
  teldag           date,
  telling          integer      not null default 0,
  created_at       timestamptz  not null default now()
);

create unique index if not exists gezin_ingangen_sleutel on gezin_ingangen (sleutel_hash);
create index if not exists gezin_ingangen_persoon on gezin_ingangen (persoon_id);

alter table gezin_ingangen enable row level security;

notify pgrst, 'reload schema';
