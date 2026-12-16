-- Gezin, stap 4a: wat de tabel van de ritmevoorstellen weigert.
do $$
begin
  insert into gezin_ritmevoorstellen (sleutel, keuze) values ('huis:ketel', 'ja');
  insert into gezin_ritmevoorstellen (sleutel, keuze) values ('auto:keuring', 'nee');

  begin
    insert into gezin_ritmevoorstellen (sleutel, keuze) values ('huis:ketel', 'nee');
    raise exception 'een tweede keuze voor hetzelfde voorstel werd aanvaard';
  exception when unique_violation then null;
  end;
  begin
    insert into gezin_ritmevoorstellen (sleutel, keuze) values ('huis:goten', 'misschien');
    raise exception 'een onbekende keuze werd aanvaard';
  exception when check_violation then null;
  end;
  begin
    insert into gezin_ritmevoorstellen (sleutel, keuze) values ('Huis Ketel', 'ja');
    raise exception 'een sleutel met hoofdletters en spaties werd aanvaard';
  exception when check_violation then null;
  end;

  delete from gezin_ritmevoorstellen;
end $$;
