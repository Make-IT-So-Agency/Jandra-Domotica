-- Gezin, deel 1a: de afspraak over wie wat draagt.
--
-- De afspraak komt van blad 1 van onze Excel: 22 taken in vier domeinen, elk
-- in vijf fasen (anticiperen, opties zoeken, beslissen, monitoren, uitvoeren).
-- Per taak en fase draagt één persoon, of we dragen samen, of de fase is niet
-- van toepassing. Een drager wijzigen overschrijft niets: de oude rij krijgt
-- een einddatum en er komt een nieuwe bij. Zo blijft de geschiedenis leesbaar.
--
-- Wie Gezin mag zien, hangt niet aan de rollen van Laadpalen maar aan de
-- koppeling van een gebruiker met een persoon (gezin_personen.gebruiker_id).
--
-- Idempotent, Row Level Security aan zonder policies. Voegt enkel iets toe: de
-- oude code kent deze tabellen niet.

create table if not exists gezin_personen (
  id            uuid         primary key default gen_random_uuid(),
  naam          text         not null check (char_length(naam) between 1 and 40),
  soort         text         not null check (soort in ('volwassene', 'kind')),
  -- De kleur van deze persoon in de schermen: de naam van een token uit de stijlgids.
  kleur         text         check (kleur in ('jan', 'sandra')),
  volgorde      integer      not null default 0,
  -- Met welke aanmelding deze persoon binnenkomt; leeg bij de kinderen.
  gebruiker_id  uuid         references app_users (id) on delete set null,
  created_at    timestamptz  not null default now(),
  updated_at    timestamptz  not null default now()
);

create unique index if not exists gezin_personen_naam on gezin_personen (lower(naam));
create unique index if not exists gezin_personen_gebruiker on gezin_personen (gebruiker_id) where gebruiker_id is not null;

create table if not exists gezin_taken (
  id          uuid         primary key default gen_random_uuid(),
  naam        text         not null check (char_length(naam) between 1 and 80),
  domein      text         not null check (char_length(domein) between 1 and 60),
  volgorde    integer      not null default 0,
  -- Wat een goed resultaat is, in onze eigen woorden. Vrij in te vullen.
  af_is       text         check (af_is is null or char_length(af_is) <= 500),
  actief      boolean      not null default true,
  created_at  timestamptz  not null default now(),
  updated_at  timestamptz  not null default now()
);

create unique index if not exists gezin_taken_naam on gezin_taken (lower(naam));

create table if not exists gezin_dragers (
  id              uuid         primary key default gen_random_uuid(),
  taak_id         uuid         not null references gezin_taken (id) on delete cascade,
  fase            smallint     not null check (fase between 1 and 5),
  soort           text         not null check (soort in ('persoon', 'samen', 'nvt')),
  persoon_id      uuid         references gezin_personen (id) on delete restrict,
  -- Beide dagen tellen mee. Zonder einddatum geldt de rij tot ze opgevolgd wordt.
  geldig_van      date         not null,
  geldig_tot      date,
  gewijzigd_door  text,
  created_at      timestamptz  not null default now(),
  updated_at      timestamptz  not null default now(),

  constraint gezin_dragers_persoon_check check ((soort = 'persoon') = (persoon_id is not null)),
  constraint gezin_dragers_periode_check check (geldig_tot is null or geldig_tot >= geldig_van)
);

-- Per taak en fase hoogstens één rij zonder einddatum: de laatste.
create unique index if not exists gezin_dragers_open on gezin_dragers (taak_id, fase) where geldig_tot is null;
create index if not exists gezin_dragers_taak on gezin_dragers (taak_id, fase, geldig_van);

do $$
declare
  target text;
begin
  foreach target in array array['gezin_personen', 'gezin_taken', 'gezin_dragers']
  loop
    execute format('drop trigger if exists %I_set_updated_at on %I', target, target);
    execute format(
      'create trigger %I_set_updated_at before update on %I
         for each row execute function set_updated_at()',
      target, target
    );
    execute format('alter table %I enable row level security', target);
  end loop;
end;
$$;

-- Een drager wijzigen vanaf een dag, in één beweging: de laatste rij afsluiten
-- op de dag ervoor en een nieuwe maken. Valt de dag samen met het begin van de
-- laatste rij, dan is het een verbetering van die rij zelf. Een dag vóór dat
-- begin wordt geweigerd: dan staat er al een latere wijziging.
--
-- Geeft terug wat er gebeurde: 'nieuw', 'opgevolgd', 'verbeterd' of 'ongewijzigd'.
create or replace function gezin_wijzig_drager(
  p_taak uuid, p_fase smallint, p_soort text, p_persoon uuid, p_vanaf date, p_door text
) returns text
language plpgsql
set search_path = public
as $$
declare
  laatste gezin_dragers%rowtype;
begin
  -- Twee wijzigingen aan dezelfde fase tegelijk: de tweede wacht op de eerste.
  perform pg_advisory_xact_lock(hashtext(p_taak::text || ':' || p_fase::text));

  select * into laatste from gezin_dragers
   where taak_id = p_taak and fase = p_fase and geldig_tot is null;

  if not found then
    insert into gezin_dragers (taak_id, fase, soort, persoon_id, geldig_van, gewijzigd_door)
      values (p_taak, p_fase, p_soort, p_persoon, p_vanaf, p_door);
    return 'nieuw';
  end if;

  if laatste.soort = p_soort and laatste.persoon_id is not distinct from p_persoon then
    return 'ongewijzigd';
  end if;

  if p_vanaf < laatste.geldig_van then
    raise exception 'Er staat al een wijziging vanaf %', to_char(laatste.geldig_van, 'DD/MM/YYYY')
      using errcode = 'P0001', hint = 'te_vroeg';
  end if;

  if p_vanaf = laatste.geldig_van then
    update gezin_dragers
       set soort = p_soort, persoon_id = p_persoon, gewijzigd_door = p_door
     where id = laatste.id;
    return 'verbeterd';
  end if;

  update gezin_dragers set geldig_tot = p_vanaf - 1 where id = laatste.id;
  insert into gezin_dragers (taak_id, fase, soort, persoon_id, geldig_van, gewijzigd_door)
    values (p_taak, p_fase, p_soort, p_persoon, p_vanaf, p_door);
  return 'opgevolgd';
end;
$$;

-- Enkel de server roept dit aan, met de service-sleutel.
revoke all on function gezin_wijzig_drager(uuid, smallint, text, uuid, date, text) from public;
do $$
declare
  rol text;
begin
  foreach rol in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = rol) then
      execute format('revoke all on function gezin_wijzig_drager(uuid, smallint, text, uuid, date, text) from %I', rol);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function gezin_wijzig_drager(uuid, smallint, text, uuid, date, text) to service_role;
  end if;
end;
$$;

-- De personen, eenmalig: enkel in een lege tabel.
insert into gezin_personen (naam, soort, kleur, volgorde)
select naam, soort, kleur, volgorde
  from (values
    ('Sandra', 'volwassene', 'sandra', 1),
    ('Jan',    'volwassene', 'jan',    2),
    ('Finn',   'kind',       null,     3),
    ('Noé',    'kind',       null,     4)
  ) as nieuw (naam, soort, kleur, volgorde)
 where not exists (select 1 from gezin_personen);

-- Blad 1 van de Excel, eenmalig: enkel als er nog geen taken zijn. Per fase:
-- A = Sandra, B = Jan, S = samen, N = niet van toepassing.
do $$
declare
  rij record;
  taak uuid;
  sandra uuid;
  jan uuid;
  fase integer;
  code text;
begin
  if exists (select 1 from gezin_taken) then
    return;
  end if;
  select id into sandra from gezin_personen where lower(naam) = 'sandra';
  select id into jan from gezin_personen where lower(naam) = 'jan';
  if sandra is null or jan is null then
    raise exception 'Sandra en Jan ontbreken in gezin_personen';
  end if;

  for rij in
    select * from (values
      (1,  'Huishouden & maaltijden',       'Weekmenu & maaltijden',                        'AAAAS'),
      (2,  'Huishouden & maaltijden',       'Boodschappen & voorraad',                      'AAAAS'),
      (3,  'Huishouden & maaltijden',       'Schoonmaak & opruimen',                        'ANAAS'),
      (4,  'Huishouden & maaltijden',       'Was (sorteren, wassen, vouwen)',               'BNBBS'),
      (5,  'Huishouden & maaltijden',       'Onderhoud huis & tuin',                        'BBBBB'),
      (6,  'Huishouden & maaltijden',       'Kapotte spullen repareren/vervangen',          'BBBBB'),
      (7,  'Zorg, gezin & huisdieren',      'School / opvang (communicatie & brieven)',     'AAAAS'),
      (8,  'Zorg, gezin & huisdieren',      'Kleding & schoenen (maten/seizoen)',           'AAAAA'),
      (9,  'Zorg, gezin & huisdieren',      'Hobby''s, sport & vervoer',                    'BBBBS'),
      (10, 'Zorg, gezin & huisdieren',      'Dokter, tandarts & vaccinaties',               'AAAAS'),
      (11, 'Zorg, gezin & huisdieren',      'Oppas regelen',                                'BBBBS'),
      (12, 'Zorg, gezin & huisdieren',      'Verzorging & voer huisdieren',                 'BBBBS'),
      (13, 'Administratie & financiën',     'Rekeningen betalen',                           'BSSSS'),
      (14, 'Administratie & financiën',     'Belastingen & toeslagen',                      'SSSSS'),
      (15, 'Administratie & financiën',     'Verzekeringen & energiecontracten',            'SSSSS'),
      (16, 'Administratie & financiën',     'Sparen & budgetteren',                         'SSSSS'),
      (17, 'Administratie & financiën',     'Abonnementen beheren',                         'BBBBB'),
      (18, 'Sociaal, agenda & vrije tijd',  'Gezinsagenda bijhouden',                       'AASSS'),
      (19, 'Sociaal, agenda & vrije tijd',  'Verjaardagen & cadeaus (familie/vrienden)',    'BBBBS'),
      (20, 'Sociaal, agenda & vrije tijd',  'Feestdagen & tradities voorbereiden',          'AAAAS'),
      (21, 'Sociaal, agenda & vrije tijd',  'Vakanties & weekendjes weg plannen',           'AASAS'),
      (22, 'Sociaal, agenda & vrije tijd',  'Afspraken met vrienden/familie initiëren',     'SSSSS')
    ) as blad (volgorde, domein, naam, fasen)
  loop
    insert into gezin_taken (naam, domein, volgorde) values (rij.naam, rij.domein, rij.volgorde * 10)
      returning id into taak;
    for fase in 1..5 loop
      code := substr(rij.fasen, fase, 1);
      insert into gezin_dragers (taak_id, fase, soort, persoon_id, geldig_van, gewijzigd_door)
        values (
          taak, fase,
          case code when 'S' then 'samen' when 'N' then 'nvt' else 'persoon' end,
          case code when 'A' then sandra when 'B' then jan else null end,
          date '2026-12-14', 'blad 1 van de Excel'
        );
    end loop;
  end loop;
end;
$$;

notify pgrst, 'reload schema';
