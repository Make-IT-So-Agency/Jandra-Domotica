-- Gezin, deel 1b: de AI-dienst, instelbaar.
--
-- Per soort werk (lezen, nadenken, chatten) kiezen we welke dienst en welk
-- model het doet. Elke oproep laat een rij achter in gezin_ai_verbruik: welk
-- model, hoeveel tokens, wat het kostte, hoe lang het duurde en of het lukte.
-- Daar komen de cijfers op de pagina AI-dienst vandaan.
--
-- Hier staat geen enkele sleutel: die zijn een geheim bij Vercel.
--
-- Idempotent, Row Level Security aan zonder policies. Voegt enkel iets toe: de
-- oude code kent deze tabellen niet.

create table if not exists gezin_ai_instellingen (
  werk        text         primary key check (werk in ('lezen', 'nadenken', 'chatten')),
  dienst      text         not null check (char_length(dienst) between 1 and 40),
  model       text         not null check (char_length(model) between 1 and 80),
  -- Hoe grondig het model werkt: meer kost meer tokens en tijd.
  inspanning  text         not null default 'medium' check (inspanning in ('low', 'medium', 'high')),
  created_at  timestamptz  not null default now(),
  updated_at  timestamptz  not null default now()
);

create table if not exists gezin_ai_verbruik (
  id          bigint       generated always as identity primary key,
  werk        text         not null,
  dienst      text         not null,
  model       text         not null,
  tokens_in   integer      not null default 0 check (tokens_in >= 0),
  tokens_uit  integer      not null default 0 check (tokens_uit >= 0),
  -- In dollar, zoals de dienst aanrekent; berekend uit de prijs per model op dat moment.
  kost_usd    numeric(12, 6) not null default 0 check (kost_usd >= 0),
  duur_ms     integer      not null default 0 check (duur_ms >= 0),
  gelukt      boolean      not null,
  -- Bij een mislukking: wat er misging, in één regel. Nooit de inhoud van de vraag.
  fout        text         check (fout is null or char_length(fout) <= 300),
  created_at  timestamptz  not null default now()
);

create index if not exists gezin_ai_verbruik_wanneer on gezin_ai_verbruik (created_at);

do $$
begin
  drop trigger if exists gezin_ai_instellingen_set_updated_at on gezin_ai_instellingen;
  create trigger gezin_ai_instellingen_set_updated_at before update on gezin_ai_instellingen
    for each row execute function set_updated_at();
  alter table gezin_ai_instellingen enable row level security;
  alter table gezin_ai_verbruik enable row level security;
end;
$$;

-- De start: alles bij Claude, met Opus 5.5. Een keuze die al gemaakt is, blijft staan.
insert into gezin_ai_instellingen (werk, dienst, model, inspanning) values
  ('lezen',    'claude', 'claude-opus-5-5', 'medium'),
  ('nadenken', 'claude', 'claude-opus-5-5', 'medium'),
  ('chatten',  'claude', 'claude-opus-5-5', 'medium')
on conflict (werk) do nothing;

-- Het verbruik opgeteld per dag (in België), dienst, model en soort werk. De
-- pagina AI-dienst leest dit in plaats van de losse rijen: zo blijft het klein,
-- hoeveel oproepen er ook zijn.
create or replace function gezin_ai_verbruik_per_dag(p_sinds date)
returns table (
  dag         date,
  dienst      text,
  model       text,
  werk        text,
  oproepen    integer,
  mislukt     integer,
  tokens_in   bigint,
  tokens_uit  bigint,
  kost_usd    numeric,
  -- De som van de duur van de gelukte oproepen; gedeeld door (oproepen - mislukt) geeft het gemiddelde.
  duur_ms     bigint
)
language sql
stable
set search_path = public
as $$
  select
    (v.created_at at time zone 'Europe/Brussels')::date,
    v.dienst,
    v.model,
    v.werk,
    count(*)::integer,
    (count(*) filter (where not v.gelukt))::integer,
    coalesce(sum(v.tokens_in), 0)::bigint,
    coalesce(sum(v.tokens_uit), 0)::bigint,
    coalesce(sum(v.kost_usd), 0)::numeric,
    coalesce(sum(v.duur_ms) filter (where v.gelukt), 0)::bigint
  from gezin_ai_verbruik v
  where (v.created_at at time zone 'Europe/Brussels')::date >= p_sinds
  group by 1, 2, 3, 4
  order by 1 desc, 2, 3, 4;
$$;

-- Enkel de server roept dit aan, met de service-sleutel.
revoke all on function gezin_ai_verbruik_per_dag(date) from public;
do $$
declare
  rol text;
begin
  foreach rol in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = rol) then
      execute format('revoke all on function gezin_ai_verbruik_per_dag(date) from %I', rol);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function gezin_ai_verbruik_per_dag(date) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
