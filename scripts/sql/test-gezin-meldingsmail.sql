-- Gezin, stap 5b: de derde stand van een afzender, en wat een site mag zijn.
do $$
declare
  taak uuid;
begin
  select id into taak from gezin_taken order by volgorde limit 1;
  insert into gezin_afzenders (adres, staat, site, taak_id) values ('@gimme.test', 'melding', 'app.gimme.test', taak);
  insert into gezin_afzenders (adres, staat) values ('noreply@club.test', 'melding');

  begin
    insert into gezin_afzenders (adres, staat) values ('@fout.test', 'misschien');
    raise exception 'een onbekende stand werd aanvaard';
  exception when check_violation then null;
  end;
  begin
    insert into gezin_afzenders (adres, staat, site) values ('@fout.test', 'melding', 'https://gimme.test/pad');
    raise exception 'een volledig adres werd aanvaard als site';
  exception when check_violation then null;
  end;
  begin
    insert into gezin_afzenders (adres, staat, site) values ('@fout.test', 'melding', 'Gimme Test');
    raise exception 'vrije tekst werd aanvaard als site';
  exception when check_violation then null;
  end;

  delete from gezin_afzenders where adres in ('@gimme.test', 'noreply@club.test');
end $$;
