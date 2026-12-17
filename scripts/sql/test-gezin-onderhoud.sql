-- Gezin, stap 4f: wat de tabellen van het onderhoud weigeren.
do $$
declare
  kaart uuid := gen_random_uuid();
begin
  insert into gezin_onderhoud (sleutel, regel, kaart_id, reden) values ('vervagen:te-doen-oud:' || kaart, 'vervagen:te-doen-oud', kaart, 'Dit staat al lang open.');

  begin
    insert into gezin_onderhoud (sleutel, regel, kaart_id, reden) values ('vervagen:te-doen-oud:' || kaart, 'vervagen:te-doen-oud', kaart, 'Nog eens.');
    raise exception 'hetzelfde voorstel werd twee keer aanvaard';
  exception when unique_violation then null;
  end;
  begin
    insert into gezin_onderhoud (sleutel, regel, kaart_id, reden, staat) values ('x:y:z', 'vervagen:te-doen-oud', kaart, 'x', 'misschien');
    raise exception 'een onbekende staat werd aanvaard';
  exception when check_violation then null;
  end;
  begin
    insert into gezin_onderhoud (sleutel, regel, kaart_id, reden) values ('a:b:c', 'Wis Alles', kaart, 'x');
    raise exception 'een regel in vrije tekst werd aanvaard';
  exception when check_violation then null;
  end;

  insert into gezin_onderhoudsregels (regel, ja, reeks) values ('dubbel:titel-dag', 3, 3);
  begin
    insert into gezin_onderhoudsregels (regel, stand) values ('dubbel:titel', 'soms');
    raise exception 'een onbekende stand werd aanvaard';
  exception when check_violation then null;
  end;
  begin
    insert into gezin_onderhoudsregels (regel, ja) values ('tempo:later', -1);
    raise exception 'een negatieve telling werd aanvaard';
  exception when check_violation then null;
  end;

  delete from gezin_onderhoud;
  delete from gezin_onderhoudsregels;
end $$;
