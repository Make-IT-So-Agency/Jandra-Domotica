-- Gezin, deel 2c: de gezinschat, de hub die zelf begint, en een vraag aan de ander.
--
--   gezin_gezinschat          één gesprek voor de volwassenen en de hub. Een
--                             bericht van een gezinslid bewaart zijn tekst
--                             hier. De hub leest niet elk bericht apart: als
--                             het enkele minuten stil is, leest ze alles wat
--                             nieuw is in één keer. Wat ze daaruit onthoudt,
--                             krijgt één bron (kanaal 'gezinschat') waar de
--                             gelezen berichten aan hangen. Verdwijnt die
--                             bron omdat haar kaarten gewist zijn, dan gaan
--                             de berichten mee: wissen is echt wissen.
--   gezin_gezinschat_gelezen  tot waar elk het gesprek las.
--   gezin_vragen              "vraag Sandra of ze…": een vraag van de ene
--                             volwassene aan de andere, met ja, nee of later.
--
-- Kaarten "enkel voor mij" komen nooit in de gezinschat: de hub krijgt daar
-- enkel mee wat het hele gezin ziet.
--
-- Idempotent, Row Level Security aan zonder policies. Voegt enkel iets toe.

alter table gezin_bronnen drop constraint if exists gezin_bronnen_kanaal_check;
alter table gezin_bronnen add constraint gezin_bronnen_kanaal_check
  check (kanaal in ('geheugen', 'chat', 'mail', 'agenda', 'gezinschat'));

-- Wat in de gezinschat gezegd is, kan achteraf niet "enkel voor mij" worden.
alter table gezin_bronnen drop constraint if exists gezin_bronnen_gezinschat_check;
alter table gezin_bronnen add constraint gezin_bronnen_gezinschat_check
  check (kanaal <> 'gezinschat' or zichtbaar = 'gezin');

create table if not exists gezin_gezinschat (
  id          uuid         primary key default gen_random_uuid(),
  rol         text         not null check (rol in ('gebruiker', 'hub')),
  -- Wie het schreef; leeg bij de hub.
  persoon_id  uuid         references gezin_personen (id) on delete cascade,
  -- Bij de hub: 'antwoord' (ze werd aangesproken of onthield iets) of 'begin' (ze begon zelf).
  soort       text         not null default 'bericht' check (soort in ('bericht', 'antwoord', 'begin')),
  tekst       text         not null default '' check (char_length(tekst) <= 8000),
  -- Enkel bij de hub: welke kaarten ze maakte, een voorstel voor de afspraak, of over welke kaarten ze een vraag stelt.
  gegevens    jsonb        not null default '{}'::jsonb,
  -- De bron die de hub uit dit stuk gesprek maakte; leeg zolang er niets uit onthouden is.
  bron_id     uuid         references gezin_bronnen (id) on delete cascade,
  -- Enkel bij een gezinslid: 'nieuw' wacht op de hub, 'bezig' wordt gelezen, 'klaar' is gelezen.
  staat       text         not null default 'klaar' check (staat in ('nieuw', 'bezig', 'klaar')),
  pogingen    integer      not null default 0,
  genomen_op  timestamptz,
  created_at  timestamptz  not null default now(),

  constraint gezin_gezinschat_schrijver_check check ((rol = 'hub') = (persoon_id is null))
);

create index if not exists gezin_gezinschat_tijd on gezin_gezinschat (created_at);
create index if not exists gezin_gezinschat_wacht on gezin_gezinschat (staat) where staat <> 'klaar';
create index if not exists gezin_gezinschat_bron on gezin_gezinschat (bron_id);

alter table gezin_gezinschat enable row level security;

create table if not exists gezin_gezinschat_gelezen (
  persoon_id  uuid         primary key references gezin_personen (id) on delete cascade,
  tot         timestamptz  not null default now(),
  -- Tot waar de bundel al "nieuw in de gezinschat" meldde: hetzelfde bericht wordt geen twee keer gemeld.
  gemeld_tot  timestamptz
);

alter table gezin_gezinschat_gelezen enable row level security;

create table if not exists gezin_vragen (
  id              uuid         primary key default gen_random_uuid(),
  van_persoon_id  uuid         not null references gezin_personen (id) on delete cascade,
  aan_persoon_id  uuid         not null references gezin_personen (id) on delete cascade,
  tekst           text         not null check (char_length(tekst) between 1 and 500),
  antwoord        text         check (antwoord in ('ja', 'nee')),
  beantwoord_op   timestamptz,
  -- "Later": tot die dag staat de vraag niet bovenaan.
  later_tot       date,
  -- De vrager zag het antwoord en borg het op.
  gezien_op       timestamptz,
  -- Wanneer de vraag meeging in een melding aan de ander. Dat gebeurt één keer.
  gemeld_op       timestamptz,
  created_at      timestamptz  not null default now(),

  constraint gezin_vragen_ander_check check (van_persoon_id <> aan_persoon_id),
  constraint gezin_vragen_moment_check check ((antwoord is null) = (beantwoord_op is null))
);

create index if not exists gezin_vragen_aan on gezin_vragen (aan_persoon_id) where antwoord is null;
create index if not exists gezin_vragen_van on gezin_vragen (van_persoon_id) where gezien_op is null;

alter table gezin_vragen enable row level security;

-- Neemt alles wat nieuw is in de gezinschat om te lezen, in één beweging,
-- zodat twee rondes nooit hetzelfde lezen. Geeft niets terug zolang het
-- laatste nieuwe bericht jonger is dan p_stil_seconden: de hub valt niet in
-- de rede. Wat tien minuten "bezig" bleef, is blijven hangen en komt terug.
create or replace function gezin_neem_gezinschat(p_stil_seconden integer)
returns setof gezin_gezinschat
language plpgsql
set search_path = public
as $$
begin
  update gezin_gezinschat set staat = 'nieuw'
    where staat = 'bezig' and genomen_op < now() - interval '10 minutes';
  if exists (
    select 1 from gezin_gezinschat
      where staat = 'nieuw' and created_at > now() - make_interval(secs => greatest(p_stil_seconden, 0))
  ) then
    return;
  end if;
  return query
    update gezin_gezinschat set staat = 'bezig', genomen_op = now(), pogingen = pogingen + 1
      where staat = 'nieuw'
      returning *;
end;
$$;

-- Zoals in deel 1d, maar ook voor een bron uit de gezinschat.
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
  if bron.kanaal not in ('chat', 'gezinschat') or bron.staat <> 'te_verwerken' then
    raise exception 'Dat bericht is al verwerkt.' using errcode = 'P0001';
  end if;
  -- Wat in de gezinschat gezegd is, is nooit enkel voor één.
  if p_prive and bron.kanaal = 'gezinschat' then
    raise exception 'De gezinschat is van het hele gezin.' using errcode = 'P0001';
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

do $$
declare
  functie text;
  rol text;
begin
  foreach functie in array array[
    'gezin_neem_gezinschat(integer)',
    'gezin_verwerk_bron(uuid, boolean, jsonb, date)'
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
