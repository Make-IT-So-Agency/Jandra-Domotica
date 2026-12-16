-- Gezin, stap 4c: wat de tabellen van de nachtronde weigeren.
do $$
begin
  insert into gezin_ritmekandidaten (kaart_ids, vermoeden, reden) values (array[gen_random_uuid(), gen_random_uuid()], 'halfjaarlijks', 'twee keer per jaar');
  insert into gezin_ritmekandidaten (kaart_ids) values (array[gen_random_uuid(), gen_random_uuid()]);

  begin
    insert into gezin_ritmekandidaten (kaart_ids) values (array[gen_random_uuid()]);
    raise exception 'een groep van één kaart werd aanvaard';
  exception when check_violation then null;
  end;
  begin
    insert into gezin_ritmekandidaten (kaart_ids, vermoeden) values (array[gen_random_uuid(), gen_random_uuid()], 'dagelijks');
    raise exception 'een dagelijks vermoeden werd aanvaard';
  exception when check_violation then null;
  end;

  insert into gezin_ritmeronde (invoer, groepen) values ('abc', 2);
  begin
    insert into gezin_ritmeronde (id, invoer) values (false, 'def');
    raise exception 'een tweede rij voor de ronde werd aanvaard';
  exception when check_violation then null;
  end;
  begin
    insert into gezin_ritmeronde (invoer) values ('def');
    raise exception 'een tweede rij voor de ronde werd aanvaard';
  exception when unique_violation then null;
  end;

  delete from gezin_ritmekandidaten;
  delete from gezin_ritmeronde;
end $$;
