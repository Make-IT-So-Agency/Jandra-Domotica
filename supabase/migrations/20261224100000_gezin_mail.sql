-- Gezin, stap 3a: mail die binnenkomt. De gezinsmailbox stuurt alles door naar
-- een ontvangstadres van Resend; Resend verwittigt de hub, en die haalt de
-- mail op. Wat de hub eruit onthoudt, wordt een bron (kanaal 'mail') met
-- kaarten, zoals bij de chat.
--
--   gezin_mail        één rij per mail die aankwam: van wie, het onderwerp en
--                     wat ermee gebeurde. De tekst van de mail staat hier
--                     niet: die blijft in de mailbox, en komt enkel in een
--                     bron als de hub er iets uit onthield. Een mail van een
--                     afzender die niemand toeliet, wacht op een keuze en
--                     wordt tot dan niet gelezen.
--   gezin_afzenders   van wie mail verwerkt mag worden: een adres, of een
--                     heel domein ('@school.be'). Toegelaten of geblokkeerd.
--
-- Mag meermaals lopen.

create table if not exists gezin_mail (
  id              uuid         primary key default gen_random_uuid(),
  -- Het nummer van de mail bij Resend: daarmee haalt de hub de inhoud op, en
  -- eenzelfde mail komt er geen twee keer in.
  resend_id       text         not null unique check (char_length(resend_id) between 1 and 100),
  van             text         not null check (char_length(van) between 3 and 320 and van = lower(van)),
  van_naam        text         not null default '' check (char_length(van_naam) <= 200),
  onderwerp       text         not null default '' check (char_length(onderwerp) <= 300),
  -- Het gezinslid dat de mail zelf doorstuurde; leeg bij post van buiten.
  van_persoon_id  uuid         references gezin_personen (id) on delete set null,
  -- wacht: niemand liet deze afzender toe. te_lezen: de hub mag ze lezen.
  -- verwerkt: gelezen. weg: iemand wou ze niet. mislukt: lezen lukte niet.
  staat           text         not null default 'wacht' check (staat in ('wacht', 'te_lezen', 'verwerkt', 'weg', 'mislukt')),
  -- Waarom ze wacht: 'onbekend' (afzender niet toegelaten) of 'niet_echt'
  -- (de mailserver kon niet bevestigen dat ze van die afzender komt).
  reden           text         check (reden is null or reden in ('onbekend', 'niet_echt')),
  bijlagen        integer      not null default 0 check (bijlagen >= 0),
  -- De bron met wat de hub eruit onthield; leeg als er niets te onthouden viel.
  bron_id         uuid         references gezin_bronnen (id) on delete set null,
  -- Wat de hub eruit haalde, zoals bij een antwoord in de chat.
  gegevens        jsonb        not null default '{}'::jsonb,
  pogingen        integer      not null default 0 check (pogingen >= 0),
  gestart_op      timestamptz,
  laatste_fout    text         check (laatste_fout is null or char_length(laatste_fout) <= 300),
  created_at      timestamptz  not null default now(),
  updated_at      timestamptz  not null default now()
);

create index if not exists gezin_mail_staat on gezin_mail (staat, created_at);
create index if not exists gezin_mail_van on gezin_mail (van);

alter table gezin_mail enable row level security;

create table if not exists gezin_afzenders (
  -- Een adres ('juf@school.be') of een heel domein ('@school.be'), in kleine letters.
  adres           text         primary key check (char_length(adres) between 3 and 320 and adres = lower(adres) and adres ~ '^[^@\s]*@[^@\s]+\.[^@\s]+$'),
  staat           text         not null check (staat in ('toegelaten', 'geblokkeerd')),
  door_persoon_id uuid         references gezin_personen (id) on delete set null,
  created_at      timestamptz  not null default now(),
  updated_at      timestamptz  not null default now()
);

alter table gezin_afzenders enable row level security;

-- Neemt één mail om te lezen, zodat twee rondes ze niet tegelijk lezen. Een
-- poging die tien minuten oud is, geldt als gestrand.
create or replace function gezin_neem_mail(p_mail uuid)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  genomen uuid;
begin
  update gezin_mail
    set gestart_op = now(), pogingen = pogingen + 1, updated_at = now()
    where id = p_mail
      and staat = 'te_lezen'
      and (gestart_op is null or gestart_op < now() - interval '10 minutes')
    returning id into genomen;
  return genomen is not null;
end;
$$;

-- Zoals in deel 2c, maar ook voor een bron uit een mail. Een mail is van het
-- hele gezin, nooit enkel voor één.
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
  if bron.kanaal not in ('chat', 'gezinschat', 'mail') or bron.staat <> 'te_verwerken' then
    raise exception 'Dat bericht is al verwerkt.' using errcode = 'P0001';
  end if;
  -- Wat in de gezinschat gezegd is of per mail binnenkwam, is nooit enkel voor één.
  if p_prive and bron.kanaal = 'gezinschat' then
    raise exception 'De gezinschat is van het hele gezin.' using errcode = 'P0001';
  end if;
  if p_prive and bron.kanaal = 'mail' then
    raise exception 'Een mail is van het hele gezin.' using errcode = 'P0001';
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
    'gezin_neem_mail(uuid)',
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
