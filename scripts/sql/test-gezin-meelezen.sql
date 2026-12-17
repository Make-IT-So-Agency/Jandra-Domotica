-- Gezin, stap 5a: wat de tabellen van het meelezen weigeren, en dat een bron uit staat tot iemand ze aanzet.
do $$
declare
  bron_id uuid;
begin
  insert into gezin_meeleesbronnen (bron) values ('opvang');
  if (select aan from gezin_meeleesbronnen where bron = 'opvang') then
    raise exception 'een bron staat vanzelf aan';
  end if;
  begin
    insert into gezin_meeleesbronnen (bron) values ('bank');
    raise exception 'een onbekende bron werd aanvaard';
  exception when check_violation then null;
  end;

  insert into gezin_meelezen (sleutel, afdruk) values ('opvang:2027-01-04', 'abc');
  insert into gezin_meelezen (sleutel, afdruk) values ('woning:onderhoud:12', 'abc');
  begin
    insert into gezin_meelezen (sleutel, afdruk) values ('opvang:2027-01-04', 'def');
    raise exception 'dezelfde sleutel werd twee keer aanvaard';
  exception when unique_violation then null;
  end;
  begin
    insert into gezin_meelezen (sleutel, afdruk) values ('gimme:bericht 1', 'abc');
    raise exception 'een sleutel van een onbekende bron werd aanvaard';
  exception when check_violation then null;
  end;

  -- Het kanaal 'meelezen' bestaat, en kan enkel iets van buiten zijn dat het hele gezin ziet.
  insert into gezin_bronnen (kanaal, afzender, tekst, vertrouwen) values ('meelezen', 'Opvang', 'Finn is ingeschreven.', 'van_buiten') returning id into bron_id;
  begin
    insert into gezin_bronnen (kanaal, afzender, tekst, vertrouwen, zichtbaar) values ('meelezen', 'Opvang', 'x', 'van_buiten', 'eigenaar');
    raise exception 'iets meegelezen werd privé zonder eigenaar';
  exception when check_violation then null;
  end;

  delete from gezin_bronnen where id = bron_id;
  delete from gezin_meelezen;
  delete from gezin_meeleesbronnen;
end $$;
