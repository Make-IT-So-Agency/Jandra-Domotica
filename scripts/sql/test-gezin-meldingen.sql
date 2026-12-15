-- Controle bij de migraties: de meldingen van Gezin. Een toestel staat er maar
-- één keer, een ochtendmelding vertrekt maar één keer per dag, en een test
-- mag zo vaak je wil. Alles in een transactie die teruggedraaid wordt.
begin;

do $$
declare
  jan uuid;
begin
  select id into jan from gezin_personen where naam = 'Jan';

  insert into gezin_toestellen (persoon_id, eindpunt, p256dh, auth) values (jan, 'https://voorbeeld.test/toestel-1', 'p', 'a');
  begin
    insert into gezin_toestellen (persoon_id, eindpunt, p256dh, auth) values (jan, 'https://voorbeeld.test/toestel-1', 'p', 'a');
    raise exception 'hetzelfde toestel werd twee keer bewaard';
  exception when unique_violation then null;
  end;
  begin
    insert into gezin_toestellen (persoon_id, eindpunt, p256dh, auth) values (jan, 'http://onveilig.test/toestel', 'p', 'a');
    raise exception 'een eindpunt zonder https werd bewaard';
  exception when check_violation then null;
  end;

  insert into gezin_meldingen (persoon_id, soort, dag) values (jan, 'ochtend', '2026-12-20');
  begin
    insert into gezin_meldingen (persoon_id, soort, dag) values (jan, 'ochtend', '2026-12-20');
    raise exception 'de ochtendmelding werd twee keer aangemaakt voor dezelfde dag';
  exception when unique_violation then null;
  end;
  insert into gezin_meldingen (persoon_id, soort, dag) values (jan, 'avond', '2026-12-20');
  insert into gezin_meldingen (persoon_id, soort, dag) values (jan, 'test', '2026-12-20'), (jan, 'test', '2026-12-20');
end;
$$;

rollback;
