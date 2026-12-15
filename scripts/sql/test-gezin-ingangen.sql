-- Controle bij de migraties: de ingangen van Gezin. Een sleutel staat er maar
-- één keer, en enkel als vingerafdruk. In een transactie die teruggedraaid wordt.
begin;

do $$
declare
  jan uuid;
  afdruk text := repeat('ab', 32);
begin
  select id into jan from gezin_personen where naam = 'Jan';
  insert into gezin_ingangen (persoon_id, naam, sleutel_hash) values (jan, 'iPhone', afdruk);
  begin
    insert into gezin_ingangen (persoon_id, naam, sleutel_hash) values (jan, 'iPad', afdruk);
    raise exception 'dezelfde sleutel werd twee keer bewaard';
  exception when unique_violation then null;
  end;
  begin
    insert into gezin_ingangen (persoon_id, naam, sleutel_hash) values (jan, 'iPad', 'een-leesbare-sleutel');
    raise exception 'iets anders dan een vingerafdruk werd bewaard';
  exception when check_violation then null;
  end;
end;
$$;

rollback;
