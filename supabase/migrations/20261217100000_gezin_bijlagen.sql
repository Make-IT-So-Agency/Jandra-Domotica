-- Gezin, deel 1c vervolg: foto's bij een bron.
--
-- Een foto hangt aan de bron waarmee ze binnenkwam (een briefje van school,
-- een affiche). Wie de bron mag zien, mag de foto zien: "enkel voor mij"
-- geldt dus vanzelf ook voor de foto.
--
-- De foto zelf staat in een privé-bucket van Supabase Storage, en een tweede
-- keer in een bucket ernaast: de dagelijkse back-up van Supabase bevat enkel
-- de databank, geen bestanden. Elke nacht kijkt de hub na of beide er nog
-- staan (zie web/lib/gezin/bijlagen-opslag.ts).
--
-- Idempotent: kan zonder schade meerdere keren lopen.

create table if not exists gezin_bijlagen (
  id              uuid         primary key default gen_random_uuid(),
  -- Leeg zolang de foto nog niet bij een bron hoort (net opgeladen), en
  -- opnieuw leeg als de bron gewist is: dan ruimt de hub het bestand op.
  bron_id         uuid         references gezin_bronnen (id) on delete set null,
  -- Wie de foto oplaadde. Enkel die persoon kan ze aan een bron hangen.
  van_persoon_id  uuid         not null references gezin_personen (id) on delete restrict,
  pad             text         not null unique check (char_length(pad) between 1 and 200),
  mime_type       text         not null check (mime_type in ('image/jpeg')),
  grootte_bytes   bigint       not null default 0 check (grootte_bytes >= 0),
  -- wacht: de toelating is gegeven, het bestand is nog niet nagekeken.
  status          text         not null default 'wacht' check (status in ('wacht', 'klaar')),
  gekoppeld_op    timestamptz,
  created_at      timestamptz  not null default now(),
  updated_at      timestamptz  not null default now(),

  constraint gezin_bijlagen_koppeling_check check (bron_id is null or gekoppeld_op is not null)
);

create index if not exists gezin_bijlagen_bron on gezin_bijlagen (bron_id) where bron_id is not null;
create index if not exists gezin_bijlagen_los on gezin_bijlagen (created_at) where bron_id is null;

drop trigger if exists gezin_bijlagen_updated_at on gezin_bijlagen;
create trigger gezin_bijlagen_updated_at
  before update on gezin_bijlagen
  for each row execute function set_updated_at();

alter table gezin_bijlagen enable row level security;

-- Het laatste nachtelijke nazicht van de foto's en hun kopie: één rij.
create table if not exists gezin_bijlagen_nazicht (
  id            boolean      primary key default true check (id),
  gelopen_op    timestamptz  not null default now(),
  bijlagen      integer      not null default 0,
  gekopieerd    integer      not null default 0,
  hersteld      integer      not null default 0,
  vermist       integer      not null default 0,
  opgeruimd     integer      not null default 0,
  fout          text
);

alter table gezin_bijlagen_nazicht enable row level security;

-- Hangt foto's aan een bron. Enkel foto's die klaar zijn, nog nergens aan
-- hangen en van dezelfde persoon komen als de bron; hoogstens zes per bron.
-- Geeft terug hoeveel er gekoppeld zijn.
create or replace function gezin_koppel_bijlagen(p_bron uuid, p_bijlagen uuid[], p_door uuid)
returns integer
language plpgsql
set search_path = public
as $$
declare
  al integer;
  aantal integer;
begin
  if p_bijlagen is null or cardinality(p_bijlagen) = 0 then
    return 0;
  end if;
  if not exists (select 1 from gezin_bronnen b where b.id = p_bron and b.van_persoon_id = p_door) then
    raise exception 'Een foto kan enkel bij je eigen bron.' using errcode = 'P0001';
  end if;

  select count(*) into al from gezin_bijlagen where bron_id = p_bron;

  with kandidaten as (
    select b.id
    from gezin_bijlagen b
    where b.id = any (p_bijlagen)
      and b.bron_id is null
      and b.gekoppeld_op is null
      and b.status = 'klaar'
      and b.van_persoon_id = p_door
    order by b.created_at, b.id
    limit greatest(0, 6 - al)
  )
  update gezin_bijlagen b
    set bron_id = p_bron, gekoppeld_op = now()
    from kandidaten
    where b.id = kandidaten.id;
  get diagnostics aantal = row_count;
  return aantal;
end;
$$;

-- De foto's bij deze bronnen, voor wie kijkt: enkel van een bron die de kijker
-- mag zien. Dezelfde regel als bij de kaarten.
create or replace function gezin_bijlagen_voor(p_kijker uuid, p_bronnen uuid[])
returns setof gezin_bijlagen
language sql
stable
set search_path = public
as $$
  select bijlage.*
  from gezin_bijlagen bijlage
  join gezin_bronnen b on b.id = bijlage.bron_id
  where bijlage.bron_id = any (p_bronnen)
    and bijlage.status = 'klaar'
    and (b.zichtbaar = 'gezin' or b.van_persoon_id = p_kijker)
  order by bijlage.created_at, bijlage.id;
$$;

do $$
declare
  functie text;
  rol text;
begin
  foreach functie in array array[
    'gezin_koppel_bijlagen(uuid, uuid[], uuid)',
    'gezin_bijlagen_voor(uuid, uuid[])'
  ]
  loop
    execute format('revoke all on function %s from public', functie);
    foreach rol in array array['anon', 'authenticated']
    loop
      if exists (select 1 from pg_roles where rolname = rol) then
        execute format('revoke all on function %s from %I', functie, rol);
      end if;
    end loop;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', functie);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- De twee privé-buckets: de foto's en hun kopie.
--
-- Enkel als Supabase Storage er is: de CI draait deze migraties tegen een
-- gewone PostgreSQL, en daar bestaat het schema storage niet.
--
-- Een foto wordt op het toestel verkleind tot ongeveer een halve megabyte;
-- 2 MB is de bovengrens. Bestaat een bucket al, dan wordt hij hoe dan ook
-- terug privé gezet. Objecten verwijderen gebeurt altijd via de Storage-API.
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'Geen Supabase Storage in deze databank: buckets van Gezin overgeslagen.';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('gezin', 'gezin', false, 2097152, array['image/jpeg']),
         ('gezin-kopie', 'gezin-kopie', false, 2097152, array['image/jpeg'])
  on conflict (id) do update
    set public = false,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;
end;
$$;

notify pgrst, 'reload schema';
