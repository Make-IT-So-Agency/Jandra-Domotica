-- Gezin: de kluis. Sleutels die je in de app ingeeft in plaats van bij Vercel:
-- de sleutel van de AI-dienst, en het sleutelpaar voor de meldingen dat de app
-- zelf maakt. Later ook de toegang tot mail en agenda per persoon.
--
--   gezin_kluis   per naam één geheim. `waarde` is versleuteld door de app
--                 (AES-256-GCM, met een sleutel afgeleid uit AUTH_SECRET, die
--                 enkel bij Vercel staat): wie enkel de databank heeft, kan er
--                 niets mee. `zichtbaar` is wat het scherm mag tonen en geen
--                 geheim is: de laatste vier tekens, of de publieke helft van
--                 een sleutelpaar.
--
-- Idempotent, Row Level Security aan zonder policies. Voegt enkel iets toe.

create table if not exists gezin_kluis (
  naam            text         primary key check (naam ~ '^[a-z][a-z0-9:_-]{1,79}$'),
  -- Altijd versleuteld: "v1:<iv>:<tag>:<versleuteld>". Nooit de sleutel zelf.
  waarde          text         not null check (waarde like 'v1:%' and char_length(waarde) <= 8000),
  zichtbaar       text         not null default '' check (char_length(zichtbaar) <= 200),
  gewijzigd_door  text         check (gewijzigd_door is null or char_length(gewijzigd_door) <= 200),
  updated_at      timestamptz  not null default now()
);

alter table gezin_kluis enable row level security;

notify pgrst, 'reload schema';
