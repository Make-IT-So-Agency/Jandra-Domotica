-- Controle bij de migraties: de kluis van Gezin bewaart enkel iets dat
-- versleuteld is, en per naam één geheim. In een transactie die teruggedraaid wordt.
begin;

do $$
begin
  insert into gezin_kluis (naam, waarde, zichtbaar) values ('ai:claude', 'v1:aaaa:bbbb:cccc', '…abcd');
  begin
    insert into gezin_kluis (naam, waarde) values ('ai:claude', 'v1:dddd:eeee:ffff');
    raise exception 'dezelfde naam stond twee keer in de kluis';
  exception when unique_violation then null;
  end;
  begin
    insert into gezin_kluis (naam, waarde) values ('vapid', 'sk-een-leesbare-sleutel');
    raise exception 'een onversleutelde sleutel werd bewaard';
  exception when check_violation then null;
  end;
  begin
    insert into gezin_kluis (naam, waarde) values ('Rare Naam', 'v1:aaaa:bbbb:cccc');
    raise exception 'een rare naam werd bewaard';
  exception when check_violation then null;
  end;
end;
$$;

rollback;
