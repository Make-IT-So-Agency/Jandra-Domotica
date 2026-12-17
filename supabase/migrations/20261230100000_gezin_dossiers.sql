-- Gezin, stap 4e: het dossier. Een samenvatting die de hub op vraag schrijft
-- over één ding of één taak, uit de kaarten die de vrager mag zien. Het is een
-- weergave, geen kennis: de kaarten blijven de bron.
--
--   gezin_dossiers   per onderwerp en per persoon het laatst geschreven
--                    dossier, met een afdruk van de kaarten waaruit het
--                    geschreven is. Wijzigen die kaarten (of wordt er één
--                    gewist), dan toont de hub het dossier niet meer en gaat
--                    het weg: wat vergeten is, blijft niet in een samenvatting
--                    staan.
--
-- Een dossier is van wie het vroeg: het kan iets bevatten dat "enkel voor mij"
-- is, en wordt dus nooit aan een ander getoond.
--
-- Mag meermaals lopen.

create table if not exists gezin_dossiers (
  id               uuid         primary key default gen_random_uuid(),
  soort            text         not null check (soort in ('ding', 'taak')),
  -- Geen verwijzing: het kan een ding of een taak zijn. Bestaat het niet meer, dan vraagt niemand het nog op.
  onderwerp_id     uuid         not null,
  voor_persoon_id  uuid         not null references gezin_personen (id) on delete cascade,
  tekst            text         not null check (char_length(tekst) between 1 and 6000),
  invoer           text         not null check (char_length(invoer) between 1 and 64),
  created_at       timestamptz  not null default now()
);

create unique index if not exists gezin_dossiers_uniek on gezin_dossiers (soort, onderwerp_id, voor_persoon_id);

alter table gezin_dossiers enable row level security;

notify pgrst, 'reload schema';
