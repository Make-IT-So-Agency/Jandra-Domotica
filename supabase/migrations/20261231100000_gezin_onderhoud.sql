-- Gezin, stap 4f: het onderhoud van het geheugen, dat leert uit wat het gezin
-- antwoordt. De hub stelt voor (twee kaarten zijn dubbel, dit is wellicht niet
-- meer nodig, dit ritme komt te vroeg of te laat), het gezin zegt ja of nee,
-- en per soort voorstel leert de hub of ze moet blijven vragen, het zelf mag
-- doen, of moet zwijgen.
--
--   gezin_onderhoud         elk voorstel: over welke kaart, volgens welke
--                           regel, wat het gezin antwoordde, en wat er nodig
--                           is om het terug te draaien. Niets wordt gewist:
--                           een dubbel wordt opgevolgd door de kaart die
--                           blijft, wat vervaagt krijgt een einddag.
--   gezin_onderhoudsregels  per regel: hoe vaak ja en nee, de reeks op rij, en
--                           de stand (vragen, vanzelf, nooit).
--
-- Mag meermaals lopen.

create table if not exists gezin_onderhoud (
  id               uuid         primary key default gen_random_uuid(),
  -- Vast per voorstel: hetzelfde voorstel komt geen twee keer, ook niet na een nee.
  sleutel          text         not null check (char_length(sleutel) between 3 and 200),
  regel            text         not null check (regel ~ '^[a-z]+:[a-z-]+$'),
  -- De kaart waar het over gaat, en bij een dubbel de kaart die blijft. Geen verwijzing: een gewiste kaart sluit het voorstel gewoon af.
  kaart_id         uuid         not null,
  ander_kaart_id   uuid,
  -- De zin voor het scherm, door de code gemaakt, en wat nodig is om het terug te draaien.
  reden            text         not null check (char_length(reden) between 1 and 500),
  gegevens         jsonb        not null default '{}'::jsonb,
  staat            text         not null default 'open' check (staat in ('open', 'ja', 'nee', 'vanzelf', 'teruggedraaid')),
  door_persoon_id  uuid         references gezin_personen (id) on delete set null,
  beslist_op       timestamptz,
  created_at       timestamptz  not null default now()
);

create unique index if not exists gezin_onderhoud_sleutel on gezin_onderhoud (sleutel);
create index if not exists gezin_onderhoud_staat on gezin_onderhoud (staat, created_at);

alter table gezin_onderhoud enable row level security;

create table if not exists gezin_onderhoudsregels (
  regel          text         primary key check (regel ~ '^[a-z]+:[a-z-]+$'),
  ja             integer      not null default 0 check (ja >= 0),
  nee            integer      not null default 0 check (nee >= 0),
  -- Hoeveel keer op rij hetzelfde antwoord: positief voor ja, negatief voor nee.
  reeks          integer      not null default 0,
  stand          text         not null default 'vragen' check (stand in ('vragen', 'vanzelf', 'nooit')),
  -- Pas opnieuw vragen of de stand mag wijzigen als er zoveel antwoorden zijn.
  meta_na        integer      not null default 0 check (meta_na >= 0),
  -- Hoe vaak iets teruggedraaid werd sinds de hub het zelf doet.
  teruggedraaid  integer      not null default 0 check (teruggedraaid >= 0),
  updated_at     timestamptz  not null default now()
);

alter table gezin_onderhoudsregels enable row level security;

notify pgrst, 'reload schema';
