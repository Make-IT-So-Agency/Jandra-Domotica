-- Gezin, deel 1c: het geheugen.
--
-- Vier soorten dingen, in gewone woorden:
--   bron     wat er binnenkwam, ruw en onveranderlijk: wie, wanneer, de tekst;
--   kaart    één ding dat de hub daaruit onthoudt: een gebeurtenis, iets te
--            doen, een weetje, een voorkeur of een ritme. Elke kaart verwijst
--            naar haar bron en naar het stuk eruit waarop ze steunt (citaat);
--   ding     iemand of iets waar kaarten over gaan: Finn, de school, de auto.
--            Een ding heeft bijnamen ("Juf Ans" en "Ans Peeters" zijn één ding);
--   verband  een kaart gaat over een ding, of een ding hoort bij een ding
--            ("juf van Finn", met begin en einde).
--
-- Twee regels die overal gelden:
--   1. Een kaart wordt nooit overschreven. Verbeteren maakt een nieuwe kaart
--      en sluit de oude af (geldig_tot, opgevolgd_door). De verbetering is
--      zelf ook een bron.
--   2. "Enkel voor mij" hangt aan de bron (zichtbaar = 'eigenaar'); de kaarten
--      erven dat. Lezen gaat altijd langs gezin_kaarten_voor en
--      gezin_dingen_voor, die de kijker meekrijgen: wat van de ander privé is,
--      komt er niet uit.
--
-- Idempotent, Row Level Security aan zonder policies. Voegt enkel iets toe.

create table if not exists gezin_bronnen (
  id              uuid         primary key default gen_random_uuid(),
  -- Langs waar het binnenkwam. 'geheugen' is met de hand, op de pagina Geheugen.
  kanaal          text         not null check (kanaal in ('geheugen', 'chat', 'mail', 'agenda')),
  -- Wie het ingaf; leeg bij iets van buiten.
  van_persoon_id  uuid         references gezin_personen (id) on delete restrict,
  -- De afzender van buiten, zoals hij zich noemde.
  afzender        text         check (afzender is null or char_length(afzender) <= 200),
  tekst           text         not null default '' check (char_length(tekst) <= 20000),
  -- Wat van buiten komt, kan nooit een voorkeur of een opdracht worden.
  vertrouwen      text         not null check (vertrouwen in ('zelf_gezegd', 'doorgestuurd', 'van_buiten')),
  zichtbaar       text         not null default 'gezin' check (zichtbaar in ('gezin', 'eigenaar')),
  soort           text         not null default 'invoer' check (soort in ('invoer', 'verbetering')),
  staat           text         not null default 'te_verwerken' check (staat in ('te_verwerken', 'verwerkt', 'mislukt')),
  created_at      timestamptz  not null default now(),
  updated_at      timestamptz  not null default now(),

  -- Privé kan enkel iets zijn dat van iemand is.
  constraint gezin_bronnen_eigenaar_check check (zichtbaar = 'gezin' or van_persoon_id is not null),
  constraint gezin_bronnen_zelf_check check (vertrouwen = 'van_buiten' or van_persoon_id is not null)
);

create index if not exists gezin_bronnen_staat on gezin_bronnen (staat) where staat <> 'verwerkt';

-- Een bron is ruw en onveranderlijk: enkel haar staat en wie ze ziet, mogen wijzigen.
create or replace function gezin_bron_onveranderlijk()
returns trigger
language plpgsql
as $$
begin
  if new.tekst is distinct from old.tekst
     or new.kanaal is distinct from old.kanaal
     or new.van_persoon_id is distinct from old.van_persoon_id
     or new.afzender is distinct from old.afzender
     or new.vertrouwen is distinct from old.vertrouwen
     or new.soort is distinct from old.soort then
    raise exception 'Een bron wijzigt niet: enkel haar staat en wie ze ziet.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create table if not exists gezin_dingen (
  id                uuid         primary key default gen_random_uuid(),
  naam              text         not null check (char_length(naam) between 1 and 80),
  -- Vrij: kind, school, auto, dokter…
  soort             text         check (soort is null or char_length(soort) <= 40),
  kenmerken         jsonb        not null default '{}'::jsonb,
  -- Twee dingen die er één blijken: dit ding gaat op in het andere. Leegmaken draait het terug.
  samengevoegd_met  uuid         references gezin_dingen (id) on delete set null,
  -- Gevuld zolang het ding enkel uit iets "enkel voor mij" komt: dan ziet enkel die persoon het.
  eigenaar_id       uuid         references gezin_personen (id) on delete restrict,
  created_at        timestamptz  not null default now(),
  updated_at        timestamptz  not null default now(),

  constraint gezin_dingen_niet_met_zichzelf check (samengevoegd_met is null or samengevoegd_met <> id)
);

-- Eén ding per naam voor het gezin, en één per naam per persoon voor wat privé is.
create unique index if not exists gezin_dingen_naam on gezin_dingen (lower(naam)) where eigenaar_id is null;
create unique index if not exists gezin_dingen_naam_eigenaar on gezin_dingen (eigenaar_id, lower(naam)) where eigenaar_id is not null;
create index if not exists gezin_dingen_samengevoegd on gezin_dingen (samengevoegd_met) where samengevoegd_met is not null;

create table if not exists gezin_bijnamen (
  id          uuid         primary key default gen_random_uuid(),
  ding_id     uuid         not null references gezin_dingen (id) on delete cascade,
  naam        text         not null check (char_length(naam) between 1 and 80),
  created_at  timestamptz  not null default now()
);

create unique index if not exists gezin_bijnamen_naam on gezin_bijnamen (ding_id, lower(naam));
create index if not exists gezin_bijnamen_zoek on gezin_bijnamen (lower(naam));

create table if not exists gezin_kaarten (
  id                 uuid         primary key default gen_random_uuid(),
  -- Een bron wissen wist haar kaarten.
  bron_id            uuid         not null references gezin_bronnen (id) on delete cascade,
  soort              text         not null check (soort in ('gebeurtenis', 'te_doen', 'weetje', 'voorkeur', 'ritme')),
  titel              text         not null check (char_length(titel) between 1 and 200),
  tekst              text         not null default '' check (char_length(tekst) <= 4000),
  kenmerken          jsonb        not null default '{}'::jsonb,
  -- Bij welke taak van de afspraak dit hoort, en wie het draagt.
  taak_id            uuid         references gezin_taken (id) on delete set null,
  draagt_soort       text         check (draagt_soort in ('persoon', 'samen')),
  draagt_persoon_id  uuid         references gezin_personen (id) on delete restrict,
  wanneer            date,
  tijdstip           time,
  herhaling          text         check (herhaling in ('dagelijks', 'wekelijks', 'tweewekelijks', 'maandelijks', 'jaarlijks')),
  -- Drie woorden, geen percentage: dat zou de AI verzinnen.
  zekerheid          text         not null default 'gezegd' check (zekerheid in ('gezegd', 'afgeleid', 'gegokt')),
  -- Een ritme is 'voorgesteld' tot iemand ja zegt; 'te_bekijken' is wat de hub niet kon lezen.
  staat              text         not null default 'actief' check (staat in ('actief', 'voorgesteld', 'te_bekijken')),
  -- Beide dagen tellen mee. Voorbij is niet weg: het blijft vindbaar.
  geldig_van         date         not null,
  geldig_tot         date,
  opgevolgd_door     uuid         references gezin_kaarten (id) on delete set null,
  -- Paspoort, keuring, verzekering: de dag waarop het verloopt.
  vervalt_op         date,
  -- Het stuk uit de bron waarop de kaart steunt.
  citaat             text         check (citaat is null or char_length(citaat) <= 1000),
  created_at         timestamptz  not null default now(),
  updated_at         timestamptz  not null default now(),

  constraint gezin_kaarten_draagt_check check ((draagt_soort = 'persoon') = (draagt_persoon_id is not null)),
  constraint gezin_kaarten_periode_check check (geldig_tot is null or geldig_tot >= geldig_van - 1)
);

create index if not exists gezin_kaarten_bron on gezin_kaarten (bron_id);
create index if not exists gezin_kaarten_wanneer on gezin_kaarten (wanneer) where wanneer is not null;
create index if not exists gezin_kaarten_opgevolgd on gezin_kaarten (opgevolgd_door) where opgevolgd_door is not null;

create table if not exists gezin_verbanden (
  id            uuid         primary key default gen_random_uuid(),
  -- Precies één van de twee: een kaart gaat over een ding, of een ding hoort bij een ding.
  kaart_id      uuid         references gezin_kaarten (id) on delete cascade,
  van_ding_id   uuid         references gezin_dingen (id) on delete cascade,
  naar_ding_id  uuid         not null references gezin_dingen (id) on delete cascade,
  -- In gewone woorden: "gaat over", "juf van", "dokter van".
  soort         text         not null default 'gaat over' check (char_length(soort) between 1 and 60),
  -- Voor rollen die wisselen: "de juf van Finn" dit schooljaar.
  geldig_van    date,
  geldig_tot    date,
  created_at    timestamptz  not null default now(),

  constraint gezin_verbanden_een_kant check ((kaart_id is null) <> (van_ding_id is null)),
  constraint gezin_verbanden_niet_met_zichzelf check (van_ding_id is null or van_ding_id <> naar_ding_id),
  constraint gezin_verbanden_periode_check check (geldig_van is null or geldig_tot is null or geldig_tot >= geldig_van)
);

create unique index if not exists gezin_verbanden_kaart on gezin_verbanden (kaart_id, naar_ding_id) where kaart_id is not null;
create index if not exists gezin_verbanden_van on gezin_verbanden (van_ding_id) where van_ding_id is not null;
create index if not exists gezin_verbanden_naar on gezin_verbanden (naar_ding_id);

do $$
declare
  tabel text;
begin
  foreach tabel in array array['gezin_bronnen', 'gezin_dingen', 'gezin_kaarten']
  loop
    execute format('drop trigger if exists %I on %I', tabel || '_set_updated_at', tabel);
    execute format(
      'create trigger %I before update on %I for each row execute function set_updated_at()',
      tabel || '_set_updated_at', tabel
    );
  end loop;
  foreach tabel in array array['gezin_bronnen', 'gezin_dingen', 'gezin_bijnamen', 'gezin_kaarten', 'gezin_verbanden']
  loop
    execute format('alter table %I enable row level security', tabel);
  end loop;

  drop trigger if exists gezin_bronnen_onveranderlijk on gezin_bronnen;
  create trigger gezin_bronnen_onveranderlijk before update on gezin_bronnen
    for each row execute function gezin_bron_onveranderlijk();
end;
$$;

-- Zoekt het ding bij een naam, zoals de schrijver van een bron het mag zien:
-- eerst wat van het gezin is (op naam, dan op bijnaam), dan wat van hemzelf
-- privé is. Een samengevoegd ding geeft het ding waarin het opging.
create or replace function gezin_zoek_ding(p_naam text, p_eigenaar uuid)
returns uuid
language sql
stable
set search_path = public
as $$
  select coalesce(d.samengevoegd_met, d.id)
  from gezin_dingen d
  left join gezin_bijnamen b on b.ding_id = d.id and lower(b.naam) = lower(btrim(p_naam))
  where (lower(d.naam) = lower(btrim(p_naam)) or b.id is not null)
    and (d.eigenaar_id is null or d.eigenaar_id = p_eigenaar)
  order by (d.eigenaar_id is null) desc, (lower(d.naam) = lower(btrim(p_naam))) desc, d.created_at
  limit 1;
$$;

-- Schrijft één kaart bij een bron, met de dingen waar ze over gaat, in één
-- beweging. Met p_vervangt is het een verbetering: de oude kaart wordt
-- afgesloten en wijst naar de nieuwe. Een ding dat nog niet bestaat, wordt
-- gemaakt; komt de bron uit "enkel voor mij", dan is ook dat ding privé.
create or replace function gezin_schrijf_kaart(
  p_bron uuid,
  p_kaart jsonb,
  p_dingen text[],
  p_vervangt uuid,
  p_vandaag date
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  bron gezin_bronnen%rowtype;
  oud gezin_kaarten%rowtype;
  oude_bron gezin_bronnen%rowtype;
  nieuw uuid;
  naam text;
  ding uuid;
  eigenaar uuid;
begin
  select * into bron from gezin_bronnen where id = p_bron for update;
  if not found then
    raise exception 'Die bron bestaat niet meer.' using errcode = 'P0001';
  end if;

  if p_vervangt is not null then
    select * into oud from gezin_kaarten where id = p_vervangt for update;
    if not found then
      raise exception 'Die kaart bestaat niet meer.' using errcode = 'P0001';
    end if;
    if oud.opgevolgd_door is not null then
      raise exception 'Die kaart is al verbeterd. Verbeter de nieuwste versie.' using errcode = 'P0001';
    end if;
    -- Een verbetering van iets privé blijft privé, van dezelfde persoon.
    select * into oude_bron from gezin_bronnen where id = oud.bron_id;
    if oude_bron.zichtbaar = 'eigenaar' then
      if bron.van_persoon_id is distinct from oude_bron.van_persoon_id then
        raise exception 'Enkel wie dit ingaf, kan het verbeteren.' using errcode = 'P0001';
      end if;
    end if;
    -- Een verbetering is zichtbaar voor wie de kaart zelf zag: privé blijft privé, gedeeld blijft gedeeld.
    update gezin_bronnen set zichtbaar = oude_bron.zichtbaar where id = p_bron and zichtbaar <> oude_bron.zichtbaar;
    bron.zichtbaar := oude_bron.zichtbaar;
  end if;

  -- Wat van buiten komt, wordt nooit een voorkeur.
  if bron.vertrouwen = 'van_buiten' and p_kaart->>'soort' = 'voorkeur' then
    raise exception 'Iets van buiten kan geen voorkeur worden.' using errcode = 'P0001';
  end if;

  insert into gezin_kaarten (
    bron_id, soort, titel, tekst, kenmerken, taak_id, draagt_soort, draagt_persoon_id,
    wanneer, tijdstip, herhaling, zekerheid, staat, geldig_van, vervalt_op, citaat
  ) values (
    p_bron,
    p_kaart->>'soort',
    btrim(p_kaart->>'titel'),
    coalesce(p_kaart->>'tekst', ''),
    coalesce(p_kaart->'kenmerken', '{}'::jsonb),
    nullif(p_kaart->>'taak_id', '')::uuid,
    nullif(p_kaart->>'draagt_soort', ''),
    nullif(p_kaart->>'draagt_persoon_id', '')::uuid,
    nullif(p_kaart->>'wanneer', '')::date,
    nullif(p_kaart->>'tijdstip', '')::time,
    nullif(p_kaart->>'herhaling', ''),
    coalesce(nullif(p_kaart->>'zekerheid', ''), 'gezegd'),
    coalesce(nullif(p_kaart->>'staat', ''), 'actief'),
    p_vandaag,
    nullif(p_kaart->>'vervalt_op', '')::date,
    nullif(p_kaart->>'citaat', '')
  )
  returning id into nieuw;

  if p_vervangt is not null then
    update gezin_kaarten
      set geldig_tot = greatest(p_vandaag - 1, geldig_van - 1), opgevolgd_door = nieuw
      where id = p_vervangt;
  end if;

  eigenaar := case when bron.zichtbaar = 'eigenaar' then bron.van_persoon_id end;

  for naam in
    select distinct on (lower(btrim(n))) btrim(n) from unnest(coalesce(p_dingen, '{}')) n where btrim(n) <> ''
  loop
    ding := gezin_zoek_ding(naam, bron.van_persoon_id);
    if ding is null then
      insert into gezin_dingen (naam, eigenaar_id) values (left(naam, 80), eigenaar) returning id into ding;
    elsif eigenaar is null then
      -- Een ding dat privé was, hoort vanaf nu bij iets van het gezin: het is niet langer privé.
      update gezin_dingen set eigenaar_id = null where id = ding and eigenaar_id is not null;
    end if;
    insert into gezin_verbanden (kaart_id, naar_ding_id) values (nieuw, ding)
      on conflict (kaart_id, naar_ding_id) where kaart_id is not null do nothing;
  end loop;

  update gezin_bronnen set staat = 'verwerkt' where id = p_bron and staat <> 'verwerkt';
  return nieuw;
end;
$$;

-- Zet een bron op "enkel voor mij" of weer op "voor het gezin". Bij delen
-- gaan de privé-dingen van haar kaarten mee: bestaat het ding al voor het
-- gezin, dan verhuizen de verbanden daarheen. Bij privé maken gaat een ding
-- mee als er niets anders aan hangt.
create or replace function gezin_zet_bron_zichtbaar(p_bron uuid, p_zichtbaar text)
returns void
language plpgsql
set search_path = public
as $$
declare
  bron gezin_bronnen%rowtype;
  rij record;
  bestaand uuid;
begin
  select * into bron from gezin_bronnen where id = p_bron for update;
  if not found then
    raise exception 'Die bron bestaat niet meer.' using errcode = 'P0001';
  end if;
  if p_zichtbaar = 'eigenaar' and bron.van_persoon_id is null then
    raise exception 'Iets van buiten kan niet enkel voor jou zijn.' using errcode = 'P0001';
  end if;
  update gezin_bronnen set zichtbaar = p_zichtbaar where id = p_bron;

  if p_zichtbaar = 'eigenaar' then
    -- Een ding waar enkel nog privé-kaarten van deze persoon over gaan, wordt mee privé:
    -- anders verraadt zijn naam wat de kaart verzwijgt.
    update gezin_dingen d set eigenaar_id = bron.van_persoon_id
      where d.eigenaar_id is null
        and d.samengevoegd_met is null
        and exists (
          select 1 from gezin_verbanden v join gezin_kaarten k on k.id = v.kaart_id
          where v.naar_ding_id = d.id and k.bron_id = p_bron
        )
        and not exists (
          select 1 from gezin_verbanden v
          join gezin_kaarten k on k.id = v.kaart_id
          join gezin_bronnen b on b.id = k.bron_id
          where v.naar_ding_id = d.id and not (b.zichtbaar = 'eigenaar' and b.van_persoon_id = bron.van_persoon_id)
        )
        and not exists (select 1 from gezin_verbanden v where v.van_ding_id = d.id or (v.naar_ding_id = d.id and v.kaart_id is null))
        and not exists (select 1 from gezin_dingen o where o.samengevoegd_met = d.id)
        and not exists (select 1 from gezin_bijnamen n where n.ding_id = d.id)
        and not exists (
          select 1 from gezin_dingen e where e.eigenaar_id = bron.van_persoon_id and lower(e.naam) = lower(d.naam)
        );
  end if;

  if p_zichtbaar = 'gezin' then
    for rij in
      select distinct d.id, d.naam
      from gezin_kaarten k
      join gezin_verbanden v on v.kaart_id = k.id
      join gezin_dingen d on d.id = v.naar_ding_id
      where k.bron_id = p_bron and d.eigenaar_id is not null
    loop
      select id into bestaand from gezin_dingen where eigenaar_id is null and lower(naam) = lower(rij.naam);
      if bestaand is null then
        update gezin_dingen set eigenaar_id = null where id = rij.id;
      else
        -- De verbanden van de kaarten van deze bron verhuizen naar het ding van het gezin.
        delete from gezin_verbanden v
          using gezin_kaarten k
          where v.kaart_id = k.id and k.bron_id = p_bron and v.naar_ding_id = rij.id
            and exists (select 1 from gezin_verbanden w where w.kaart_id = v.kaart_id and w.naar_ding_id = bestaand);
        update gezin_verbanden v set naar_ding_id = bestaand
          from gezin_kaarten k
          where v.kaart_id = k.id and k.bron_id = p_bron and v.naar_ding_id = rij.id;
        -- Hangt er niets meer aan het privé-ding, dan is het weg.
        delete from gezin_dingen d
          where d.id = rij.id
            and not exists (select 1 from gezin_verbanden v where v.naar_ding_id = d.id or v.van_ding_id = d.id);
      end if;
    end loop;
  end if;
end;
$$;

-- Zet een kaart op "enkel voor mij" of deelt ze weer, met al haar versies. De
-- aanduiding hangt aan de bron: komen er uit dezelfde bron nog kaarten, dan
-- gaan die mee. Privé maken kan enkel wie alles zelf ingaf; delen kan enkel
-- de eigenaar.
create or replace function gezin_zet_kaart_zichtbaar(p_kaart uuid, p_zichtbaar text, p_door uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  bronnen uuid[];
  bron uuid;
begin
  with recursive terug as (
    select k.id, k.bron_id, k.opgevolgd_door from gezin_kaarten k where k.id = p_kaart
    union
    select k.id, k.bron_id, k.opgevolgd_door from gezin_kaarten k join terug on k.opgevolgd_door = terug.id
  ),
  vooruit as (
    select k.id, k.bron_id, k.opgevolgd_door from gezin_kaarten k where k.id = p_kaart
    union
    select k.id, k.bron_id, k.opgevolgd_door from gezin_kaarten k join vooruit on vooruit.opgevolgd_door = k.id
  )
  select array_agg(distinct bron_id) into bronnen
  from (select bron_id from terug union select bron_id from vooruit) keten;

  if bronnen is null then
    raise exception 'Die kaart bestaat niet meer.' using errcode = 'P0001';
  end if;
  if exists (select 1 from gezin_bronnen b where b.id = any (bronnen) and b.van_persoon_id is distinct from p_door) then
    raise exception 'Dit komt niet enkel van jou: enkel wie het ingaf, kiest wie het ziet.' using errcode = 'P0001';
  end if;

  foreach bron in array bronnen
  loop
    perform gezin_zet_bron_zichtbaar(bron, p_zichtbaar);
  end loop;
end;
$$;

-- Wist een kaart echt: ook haar vorige versies, en elke bron waar daarna geen
-- kaart meer aan hangt (de tekst van die bron zegt immers hetzelfde).
create or replace function gezin_wis_kaart(p_kaart uuid)
returns integer
language plpgsql
set search_path = public
as $$
declare
  kaarten uuid[];
  bronnen uuid[];
  aantal integer;
begin
  with recursive keten as (
    select k.id, k.bron_id from gezin_kaarten k where k.id = p_kaart
    union
    select k.id, k.bron_id from gezin_kaarten k join keten on k.opgevolgd_door = keten.id
  )
  select array_agg(id), array_agg(distinct bron_id) into kaarten, bronnen from keten;

  if kaarten is null then
    return 0;
  end if;

  delete from gezin_kaarten where id = any (kaarten);
  get diagnostics aantal = row_count;
  delete from gezin_bronnen b
    where b.id = any (bronnen) and not exists (select 1 from gezin_kaarten k where k.bron_id = b.id);
  return aantal;
end;
$$;

-- Van een zoekvraag naar zoekpatronen, één per woord dat ertoe doet. Een woord
-- wordt ingekort tot zijn begin ("zwemmen" wordt "zwem"), zodat het ook
-- "zwemles" en "zwemt" vindt. Lidwoorden en voorzetsels vallen weg.
create or replace function gezin_zoekpatronen(p_zoek text)
returns text[]
language sql
stable
set search_path = public
as $$
  select coalesce(array_agg(distinct patroon), '{}')
  from (
    select
      '\m' || case
        when char_length(woord) < 5 then woord
        else regexp_replace(regexp_replace(woord, '(en|e|s|t)$', ''), '([b-df-hj-np-tv-z])\1$', '\1')
      end as patroon
    from regexp_split_to_table(lower(coalesce(p_zoek, '')), '[^[:alnum:]]+') as woord
    where woord <> '' and to_tsvector('dutch', woord) <> ''::tsvector
  ) woorden;
$$;

-- De kaarten die deze kijker mag zien. Zonder p_ook_voorbij enkel wat nu
-- geldt: niet opgevolgd, niet afgesloten, en geen gebeurtenis van gisteren.
-- Zoeken kijkt in de kaart zelf (elk woord van de vraag moet erin beginnen:
-- "zwemmen" vindt "zwemles") en in de namen en bijnamen van de dingen waar ze
-- over gaat.
create or replace function gezin_kaarten_voor(
  p_kijker uuid,
  p_vandaag date,
  p_zoek text default null,
  p_soort text default null,
  p_ding uuid default null,
  p_kaart uuid default null,
  p_ook_voorbij boolean default false,
  p_max integer default 200
)
returns setof gezin_kaarten
language sql
stable
set search_path = public
as $$
  with vraag as (
    select nullif(btrim(coalesce(p_zoek, '')), '') as tekst, gezin_zoekpatronen(p_zoek) as patronen
  ),
  -- De dingen (of waar ze in opgingen) waarvan de naam of een bijnaam past, en die de kijker mag zien.
  dingtreffers as (
    select distinct coalesce(d.samengevoegd_met, d.id) as id
    from gezin_dingen d
    cross join vraag
    left join gezin_bijnamen b on b.ding_id = d.id
    where vraag.tekst is not null
      and (d.eigenaar_id is null or d.eigenaar_id = p_kijker)
      and cardinality(vraag.patronen) > 0
      and not exists (
        select 1 from unnest(vraag.patronen) patroon
        where not (d.naam || ' ' || coalesce(b.naam, '')) ~* patroon
      )
  )
  select k.*
  from gezin_kaarten k
  join gezin_bronnen b on b.id = k.bron_id
  cross join vraag
  where (b.zichtbaar = 'gezin' or b.van_persoon_id = p_kijker)
    and (p_kaart is null or k.id = p_kaart)
    and (p_soort is null or k.soort = p_soort)
    and (
      p_ook_voorbij
      or p_kaart is not null
      or (
        k.opgevolgd_door is null
        and (k.geldig_tot is null or k.geldig_tot >= p_vandaag)
        and not (k.soort = 'gebeurtenis' and k.wanneer is not null and k.wanneer < p_vandaag)
      )
    )
    and (
      p_ding is null
      or exists (
        select 1
        from gezin_verbanden v
        join gezin_dingen d on d.id = v.naar_ding_id
        where v.kaart_id = k.id and coalesce(d.samengevoegd_met, d.id) = p_ding
      )
    )
    and (
      vraag.tekst is null
      or (
        cardinality(vraag.patronen) > 0
        and not exists (
          select 1 from unnest(vraag.patronen) patroon
          where not (k.titel || ' ' || k.tekst) ~* patroon
        )
      )
      or exists (
        select 1
        from gezin_verbanden v
        join gezin_dingen d on d.id = v.naar_ding_id
        where v.kaart_id = k.id and coalesce(d.samengevoegd_met, d.id) in (select id from dingtreffers)
      )
    )
  order by (k.wanneer is null), k.wanneer, k.created_at desc
  limit greatest(1, least(coalesce(p_max, 200), 1000));
$$;

-- De dingen die deze kijker mag zien, met hun bijnamen en het aantal kaarten
-- dat nu geldt en dat hij mag zien. Een ding dat in een ander opging, komt
-- enkel mee als je het bij naam vraagt (p_ding).
create or replace function gezin_dingen_voor(
  p_kijker uuid,
  p_vandaag date,
  p_zoek text default null,
  p_ding uuid default null
)
returns table (
  id                uuid,
  naam              text,
  soort             text,
  samengevoegd_met  uuid,
  prive             boolean,
  bijnamen          text[],
  opgegaan          text[],
  kaarten           integer
)
language sql
stable
set search_path = public
as $$
  select
    d.id,
    d.naam,
    d.soort,
    d.samengevoegd_met,
    d.eigenaar_id is not null,
    coalesce((select array_agg(b.naam order by lower(b.naam)) from gezin_bijnamen b where b.ding_id = d.id), '{}'),
    coalesce((select array_agg(o.naam order by lower(o.naam)) from gezin_dingen o where o.samengevoegd_met = d.id), '{}'),
    (select count(*)::integer from gezin_kaarten_voor(p_kijker, p_vandaag, null, null, d.id, null, false, 1000))
  from gezin_dingen d
  where (d.eigenaar_id is null or d.eigenaar_id = p_kijker)
    and (case when p_ding is not null then d.id = p_ding else d.samengevoegd_met is null end)
    and (
      nullif(btrim(coalesce(p_zoek, '')), '') is null
      or d.naam ilike '%' || replace(replace(replace(btrim(p_zoek), '\', '\\'), '%', '\%'), '_', '\_') || '%'
      or exists (
        select 1 from gezin_bijnamen b
        where b.ding_id = d.id
          and b.naam ilike '%' || replace(replace(replace(btrim(p_zoek), '\', '\\'), '%', '\%'), '_', '\_') || '%'
      )
      or exists (
        select 1 from gezin_dingen o
        where o.samengevoegd_met = d.id
          and o.naam ilike '%' || replace(replace(replace(btrim(p_zoek), '\', '\\'), '%', '\%'), '_', '\_') || '%'
      )
    )
  order by lower(d.naam);
$$;

-- Enkel de server roept deze functies aan, met de service-sleutel.
do $$
declare
  functie text;
  rol text;
begin
  foreach functie in array array[
    'gezin_zoek_ding(text, uuid)',
    'gezin_zoekpatronen(text)',
    'gezin_schrijf_kaart(uuid, jsonb, text[], uuid, date)',
    'gezin_zet_bron_zichtbaar(uuid, text)',
    'gezin_zet_kaart_zichtbaar(uuid, text, uuid)',
    'gezin_wis_kaart(uuid)',
    'gezin_kaarten_voor(uuid, date, text, text, uuid, uuid, boolean, integer)',
    'gezin_dingen_voor(uuid, date, text, uuid)'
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
