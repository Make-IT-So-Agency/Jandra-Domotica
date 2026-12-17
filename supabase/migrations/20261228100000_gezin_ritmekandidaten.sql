-- Gezin, stap 4c: de AI kijkt 's nachts mee bij het herkennen van ritmes. Ze
-- zegt enkel welke kaarten volgens haar over hetzelfde gaan; de code rekent
-- het patroon na en het gezin beslist.
--
--   gezin_ritmekandidaten   de groepen van de laatste nacht: welke kaarten
--                           samen horen, wat de AI erin zag, en waarom. Elke
--                           nacht vervangen. Geen titels of dagen: die komen
--                           altijd uit de kaarten zelf.
--   gezin_ritmeronde        één rij: wanneer de ronde laatst liep, op welke
--                           invoer (zodat ze niet opnieuw vraagt wat niet
--                           wijzigde), en wat er misging.
--
-- Mag meermaals lopen.

create table if not exists gezin_ritmekandidaten (
  id          uuid         primary key default gen_random_uuid(),
  -- Geen verwijzing: een kaart die gewist is, valt bij het tonen gewoon weg.
  kaart_ids   uuid[]       not null check (cardinality(kaart_ids) between 2 and 200),
  vermoeden   text         check (vermoeden in ('wekelijks', 'tweewekelijks', 'maandelijks', 'halfjaarlijks', 'jaarlijks')),
  reden       text         not null default '' check (char_length(reden) <= 300),
  created_at  timestamptz  not null default now()
);

alter table gezin_ritmekandidaten enable row level security;

create table if not exists gezin_ritmeronde (
  id          boolean      primary key default true check (id),
  invoer      text         check (invoer is null or char_length(invoer) <= 64),
  gelopen_op  timestamptz  not null default now(),
  groepen     integer      not null default 0 check (groepen >= 0),
  fout        text         check (fout is null or char_length(fout) <= 300)
);

alter table gezin_ritmeronde enable row level security;

-- Een nee op een herkend ritme onthoudt de hub per onderwerp ('stil:…'), en een
-- ritme houden per kaart ('houden:…'): de sleutel mag dus wat langer zijn.
notify pgrst, 'reload schema';
