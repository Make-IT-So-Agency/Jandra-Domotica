-- Gezin, de stroom: een eigen bericht uit het gezinsgesprek kan achteraf
-- alsnog "enkel voor mij" worden.
--
-- Tot nu verbood de databank dat volledig: wat in de gezinschat gezegd was,
-- bleef van het gezin. De regel wordt nauwkeuriger: een stuk gesprek kan niet
-- privé zijn zolang het nog in de gezinschat staat. Wie het privé maakt,
-- verhuist het eerst naar het eigen gesprek met de hub; dat gebeurt in één
-- beweging, zodat er nooit iets half verhuisd achterblijft.

alter table gezin_bronnen drop constraint if exists gezin_bronnen_gezinschat_check;

create or replace function gezin_bron_gezinschat_prive()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.kanaal = 'gezinschat' and new.zichtbaar = 'eigenaar'
     and exists (select 1 from gezin_gezinschat g where g.bron_id = new.id) then
    raise exception 'Wat nog in de gezinschat staat, kan niet enkel voor jou zijn.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists gezin_bronnen_gezinschat_prive on gezin_bronnen;
create trigger gezin_bronnen_gezinschat_prive
  before insert or update of zichtbaar on gezin_bronnen
  for each row execute function gezin_bron_gezinschat_prive();

-- Omgekeerd: een regel in de gezinschat hangt nooit aan een privé-bron.
create or replace function gezin_gezinschat_niet_prive()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.bron_id is not null
     and exists (select 1 from gezin_bronnen b where b.id = new.bron_id and b.zichtbaar = 'eigenaar') then
    raise exception 'Wat enkel voor één is, komt niet in de gezinschat.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists gezin_gezinschat_niet_prive on gezin_gezinschat;
create trigger gezin_gezinschat_niet_prive
  before insert or update of bron_id on gezin_gezinschat
  for each row execute function gezin_gezinschat_niet_prive();

-- Maakt een stuk gezinsgesprek waar de hub iets uit onthield privé voor wie
-- het schreef: de berichten en het ontvangstbewijs verhuizen naar het eigen
-- gesprek, en de kaarten en hun bron worden "enkel voor mij".
--
-- Kan enkel als alles wat de hub toen las van deze ene persoon was. Mislukt
-- een stap, dan blijft alles zoals het stond.
create or replace function gezin_maak_gezinschat_prive(p_bron uuid, p_persoon uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  bron gezin_bronnen%rowtype;
  kaart record;
begin
  select * into bron from gezin_bronnen where id = p_bron for update;
  if not found or bron.kanaal <> 'gezinschat' then
    raise exception 'Dat stuk gesprek bestaat niet meer.' using errcode = 'P0001';
  end if;
  if bron.van_persoon_id is distinct from p_persoon then
    raise exception 'Dit komt niet enkel van jou: enkel wie het ingaf, kiest wie het ziet.' using errcode = 'P0001';
  end if;
  if exists (select 1 from gezin_gezinschat g where g.bron_id = p_bron and g.rol = 'gebruiker' and g.persoon_id is distinct from p_persoon) then
    raise exception 'De hub las dit samen met een bericht van iemand anders.' using errcode = 'P0001';
  end if;
  if exists (select 1 from gezin_gezinschat g where g.bron_id = p_bron and g.staat = 'bezig') then
    raise exception 'De hub leest dit net. Probeer het over een minuut opnieuw.' using errcode = 'P0001';
  end if;

  -- Naar het eigen gesprek, op dezelfde plaats in de tijd.
  insert into gezin_gesprek (persoon_id, rol, bron_id, created_at)
    select p_persoon, 'gebruiker', p_bron, min(g.created_at)
      from gezin_gezinschat g where g.bron_id = p_bron and g.rol = 'gebruiker'
      having count(*) > 0;
  insert into gezin_gesprek (persoon_id, rol, bron_id, tekst, gegevens, created_at)
    select p_persoon, 'hub', p_bron, left(g.tekst, 8000), g.gegevens, g.created_at
      from gezin_gezinschat g where g.bron_id = p_bron and g.rol = 'hub';
  delete from gezin_gezinschat where bron_id = p_bron;

  -- De kaarten met heel hun keten van versies, en dan de bron zelf.
  for kaart in select k.id from gezin_kaarten k where k.bron_id = p_bron loop
    perform gezin_zet_kaart_zichtbaar(kaart.id, 'eigenaar', p_persoon);
  end loop;
  perform gezin_zet_bron_zichtbaar(p_bron, 'eigenaar');
end;
$$;


-- Enkel de server roept deze functies aan, met de service-role sleutel.
do $$
declare
  functie text;
  rol text;
begin
  foreach functie in array array[
    'gezin_bron_gezinschat_prive()',
    'gezin_gezinschat_niet_prive()',
    'gezin_maak_gezinschat_prive(uuid, uuid)'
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
end $$;

notify pgrst, 'reload schema';
