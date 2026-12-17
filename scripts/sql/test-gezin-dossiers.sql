-- Gezin, stap 4e: wat de tabel van de dossiers weigert.
do $$
declare
  jan uuid;
  onderwerp uuid := gen_random_uuid();
begin
  select id into jan from gezin_personen where lower(naam) = 'jan';
  insert into gezin_dossiers (soort, onderwerp_id, voor_persoon_id, tekst, invoer) values ('ding', onderwerp, jan, 'Finn zwemt op dinsdag.', 'abc');

  begin
    insert into gezin_dossiers (soort, onderwerp_id, voor_persoon_id, tekst, invoer) values ('ding', onderwerp, jan, 'Nog een.', 'def');
    raise exception 'een tweede dossier voor hetzelfde onderwerp en dezelfde persoon werd aanvaard';
  exception when unique_violation then null;
  end;
  begin
    insert into gezin_dossiers (soort, onderwerp_id, voor_persoon_id, tekst, invoer) values ('kaart', gen_random_uuid(), jan, 'x', 'abc');
    raise exception 'een onbekende soort werd aanvaard';
  exception when check_violation then null;
  end;
  begin
    insert into gezin_dossiers (soort, onderwerp_id, voor_persoon_id, tekst, invoer) values ('taak', gen_random_uuid(), jan, '', 'abc');
    raise exception 'een leeg dossier werd aanvaard';
  exception when check_violation then null;
  end;

  delete from gezin_dossiers;
end $$;
