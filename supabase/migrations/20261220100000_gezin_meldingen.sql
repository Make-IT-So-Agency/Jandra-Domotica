-- Gezin, deel 2a: de hub als app, met meldingen.
--
--   gezin_toestellen        een toestel waarop een gezinslid meldingen aanzette:
--                           het adres bij de meldingsdienst van de browser, en
--                           of het de laatste keer nog werkte.
--   gezin_meldinstellingen  per persoon: 's ochtends, de avond vooraf, en of
--                           er een mail mag komen als geen toestel bereikbaar is.
--   gezin_meldingen         elke gebundelde melding die vertrok, of niet kon
--                           vertrekken. Eén per persoon, soort en dag: de taak
--                           die ze verstuurt mag twee keer lopen.
--
-- Idempotent, Row Level Security aan zonder policies. Voegt enkel iets toe.

create table if not exists gezin_toestellen (
  id               uuid         primary key default gen_random_uuid(),
  persoon_id       uuid         not null references gezin_personen (id) on delete cascade,
  -- Het adres waar de meldingsdienst van de browser de melding aanneemt.
  eindpunt         text         not null check (eindpunt like 'https://%' and char_length(eindpunt) <= 2000),
  p256dh           text         not null check (char_length(p256dh) <= 300),
  auth             text         not null check (char_length(auth) <= 100),
  naam             text         not null default '' check (char_length(naam) <= 80),
  laatst_gelukt    timestamptz,
  laatst_mislukt   timestamptz,
  laatste_fout     text,
  mislukt_op_rij   integer      not null default 0,
  created_at       timestamptz  not null default now()
);

create unique index if not exists gezin_toestellen_eindpunt on gezin_toestellen (eindpunt);
create index if not exists gezin_toestellen_persoon on gezin_toestellen (persoon_id);

create table if not exists gezin_meldinstellingen (
  persoon_id  uuid     primary key references gezin_personen (id) on delete cascade,
  ochtend     boolean  not null default true,
  avond       boolean  not null default true,
  -- Op zondagavond: De week staat klaar.
  week        boolean  not null default true,
  mail        boolean  not null default true
);

create table if not exists gezin_meldingen (
  id          uuid         primary key default gen_random_uuid(),
  persoon_id  uuid         not null references gezin_personen (id) on delete cascade,
  soort       text         not null check (soort in ('ochtend', 'avond', 'week', 'test')),
  dag         date         not null,
  -- Hoe ze aankwam: op een toestel, per mail, of niet.
  kanaal      text         not null default 'bezig' check (kanaal in ('bezig', 'toestel', 'mail', 'geen')),
  aantal      integer      not null default 0,
  fout        text,
  created_at  timestamptz  not null default now()
);

-- Eén melding van elke soort per persoon per dag. Een test mag zo vaak je wil.
create unique index if not exists gezin_meldingen_uniek on gezin_meldingen (persoon_id, soort, dag) where soort <> 'test';
create index if not exists gezin_meldingen_persoon on gezin_meldingen (persoon_id, created_at desc);

do $$
declare
  tabel text;
begin
  foreach tabel in array array['gezin_toestellen', 'gezin_meldinstellingen', 'gezin_meldingen']
  loop
    execute format('alter table %I enable row level security', tabel);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
