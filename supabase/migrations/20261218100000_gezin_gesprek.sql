-- Gezin, deel 1d: de chat en het begrijpen.
--
-- Elk gezinslid heeft een eigen gesprek met de hub. Wat je zegt, wordt eerst
-- bewaard als bron (kanaal 'chat', staat 'te_verwerken') en pas daarna
-- begrepen: zo gaat geen invoer verloren als de AI-dienst even niet wil.
--
--   gezin_gesprek   de regels van het gesprek. Een regel van een gezinslid
--                   bewaart zelf geen tekst: die staat in de bron. Een regel
--                   van de hub bewaart haar antwoord en verwijzingen naar de
--                   kaarten die ze maakte, nooit de inhoud van die kaarten.
--                   Verdwijnt de bron (omdat haar kaarten gewist zijn), dan
--                   verdwijnen de regels mee: wissen is echt wissen.
--
-- De bron krijgt drie velden erbij om het verwerken te volgen: hoeveel
-- pogingen er waren, wanneer de laatste begon, en waarom ze mislukte.
--
-- Idempotent, Row Level Security aan zonder policies. Voegt enkel iets toe.

alter table gezin_bronnen add column if not exists pogingen integer not null default 0;
alter table gezin_bronnen add column if not exists gestart_op timestamptz;
-- Een zin voor het scherm; nooit de inhoud van het bericht.
alter table gezin_bronnen add column if not exists laatste_fout text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'gezin_bronnen_laatste_fout_check') then
    alter table gezin_bronnen add constraint gezin_bronnen_laatste_fout_check
      check (laatste_fout is null or char_length(laatste_fout) <= 300);
  end if;
end;
$$;

create table if not exists gezin_gesprek (
  id          uuid         primary key default gen_random_uuid(),
  -- Van wie dit gesprek is. Enkel die persoon leest het.
  persoon_id  uuid         not null references gezin_personen (id) on delete cascade,
  rol         text         not null check (rol in ('gebruiker', 'hub')),
  -- Het bericht waar deze regel bij hoort: het bericht zelf, of waar de hub op antwoordt.
  bron_id     uuid         not null references gezin_bronnen (id) on delete cascade,
  -- Enkel bij de hub: haar antwoord in woorden.
  tekst       text         not null default '' check (char_length(tekst) <= 8000),
  -- Enkel bij de hub: welke kaarten ze maakte, welke dubbel waren, en een voorstel voor de afspraak.
  gegevens    jsonb        not null default '{}'::jsonb,
  created_at  timestamptz  not null default now()
);

create index if not exists gezin_gesprek_persoon on gezin_gesprek (persoon_id, created_at);
create index if not exists gezin_gesprek_bron on gezin_gesprek (bron_id);

alter table gezin_gesprek enable row level security;

-- Neemt een bericht om te verwerken, zodat twee pogingen nooit tegelijk
-- lopen (het antwoord op het scherm en de nachtelijke ronde). Geeft waar
-- terug als het bericht nu van deze poging is.
create or replace function gezin_neem_bron(p_bron uuid)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  genomen uuid;
begin
  update gezin_bronnen
    set gestart_op = now(), pogingen = pogingen + 1
    where id = p_bron
      and kanaal = 'chat'
      and staat = 'te_verwerken'
      and (gestart_op is null or gestart_op < now() - interval '10 minutes')
    returning id into genomen;
  return genomen is not null;
end;
$$;

-- Schrijft in één beweging alles weg wat de hub uit een bericht begreep:
-- eerst wie het mag zien, dan elke kaart met haar dingen. Lukt één kaart
-- niet, dan staat er geen enkele. p_kaarten is een lijst van
-- {"kaart": {...}, "dingen": [...], "vervangt": nummer of null}.
create or replace function gezin_verwerk_bron(p_bron uuid, p_prive boolean, p_kaarten jsonb, p_vandaag date)
returns uuid[]
language plpgsql
set search_path = public
as $$
declare
  bron gezin_bronnen%rowtype;
  deel jsonb;
  nummers uuid[] := '{}';
begin
  select * into bron from gezin_bronnen where id = p_bron for update;
  if not found then
    raise exception 'Dat bericht bestaat niet meer.' using errcode = 'P0001';
  end if;
  if bron.kanaal <> 'chat' or bron.staat <> 'te_verwerken' then
    raise exception 'Dat bericht is al verwerkt.' using errcode = 'P0001';
  end if;

  if p_prive and bron.zichtbaar <> 'eigenaar' then
    perform gezin_zet_bron_zichtbaar(p_bron, 'eigenaar');
  end if;

  for deel in select * from jsonb_array_elements(coalesce(p_kaarten, '[]'::jsonb))
  loop
    nummers := nummers || gezin_schrijf_kaart(
      p_bron,
      deel->'kaart',
      coalesce(array(select jsonb_array_elements_text(coalesce(deel->'dingen', '[]'::jsonb))), '{}'),
      nullif(deel->>'vervangt', '')::uuid,
      p_vandaag
    );
  end loop;

  update gezin_bronnen set staat = 'verwerkt', gestart_op = null, laatste_fout = null where id = p_bron;
  return nummers;
end;
$$;

-- Maakt het gesprek van één persoon leeg. Wat de hub onthield, blijft in het
-- geheugen; berichten waar niets uit onthouden is (een vraag, een praatje)
-- gaan helemaal weg, met hun bron.
create or replace function gezin_wis_gesprek(p_persoon uuid)
returns integer
language plpgsql
set search_path = public
as $$
declare
  aantal integer;
begin
  select count(*)::integer into aantal from gezin_gesprek where persoon_id = p_persoon;
  delete from gezin_bronnen b
    where b.kanaal = 'chat'
      and b.van_persoon_id = p_persoon
      and not exists (select 1 from gezin_kaarten k where k.bron_id = b.id);
  delete from gezin_gesprek where persoon_id = p_persoon;
  return aantal;
end;
$$;

do $$
declare
  functie text;
  rol text;
begin
  foreach functie in array array[
    'gezin_neem_bron(uuid)',
    'gezin_verwerk_bron(uuid, boolean, jsonb, date)',
    'gezin_wis_gesprek(uuid)'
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

notify pgrst, 'reload schema';
