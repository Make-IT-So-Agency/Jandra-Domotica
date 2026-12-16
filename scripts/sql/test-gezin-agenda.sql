-- Controle bij de migraties: de koppeling met Google Agenda. Per persoon één
-- koppeling, per kaart één afspraak, en wie ontkoppelt neemt alles mee. In een
-- transactie die teruggedraaid wordt.
begin;

do $$
declare
  persoon uuid;
  kaart uuid := gen_random_uuid();
begin
  select id into persoon from gezin_personen where soort = 'volwassene' order by volgorde limit 1;
  insert into gezin_koppelingen (persoon_id, account) values (persoon, 'iemand@voorbeeld.be');
  begin
    insert into gezin_koppelingen (persoon_id) values (persoon);
    raise exception 'één persoon had twee koppelingen';
  exception when unique_violation then null;
  end;
  begin
    update gezin_koppelingen set staat = 'kapot' where persoon_id = persoon;
    raise exception 'een onbekende staat werd bewaard';
  exception when check_violation then null;
  end;

  insert into gezin_agenda_items (persoon_id, kaart_id, event_id, afdruk) values (persoon, kaart, 'evt1', 'abc');
  begin
    insert into gezin_agenda_items (persoon_id, kaart_id, event_id, afdruk) values (persoon, kaart, 'evt2', 'def');
    raise exception 'één kaart had twee afspraken in dezelfde agenda';
  exception when unique_violation then null;
  end;

  delete from gezin_koppelingen where persoon_id = persoon;
  if exists (select 1 from gezin_agenda_items where persoon_id = persoon) then
    raise exception 'na het ontkoppelen bleven er afspraken staan';
  end if;
end;
$$;

rollback;
