-- Controle bij de migraties: de gezinschat en de vragen. De hub leest pas als
-- het stil is en nooit twee keer hetzelfde; wat in de gezinschat gezegd is,
-- wordt nooit "enkel voor mij"; een vraag stel je niet aan jezelf. In een
-- transactie die teruggedraaid wordt.
begin;

do $$
declare
  jan uuid;
  sandra uuid;
  bron uuid;
  aantal integer;
begin
  select id into jan from gezin_personen where naam = 'Jan';
  select id into sandra from gezin_personen where naam = 'Sandra';

  insert into gezin_gezinschat (rol, persoon_id, tekst, staat) values ('gebruiker', jan, 'Ik breng Finn dinsdag', 'nieuw');
  insert into gezin_gezinschat (rol, persoon_id, tekst, staat) values ('gebruiker', sandra, 'Goed', 'nieuw');

  -- Nog niet stil genoeg: de hub neemt niets.
  select count(*) into aantal from gezin_neem_gezinschat(180);
  if aantal <> 0 then raise exception 'de hub las terwijl het gesprek nog bezig was'; end if;

  -- Meteen: alles in één keer, en geen tweede keer.
  select count(*) into aantal from gezin_neem_gezinschat(0);
  if aantal <> 2 then raise exception 'de hub nam % berichten in plaats van 2', aantal; end if;
  select count(*) into aantal from gezin_neem_gezinschat(0);
  if aantal <> 0 then raise exception 'de hub las hetzelfde twee keer'; end if;

  -- Wat bleef hangen, komt terug.
  update gezin_gezinschat set genomen_op = now() - interval '11 minutes' where staat = 'bezig';
  select count(*) into aantal from gezin_neem_gezinschat(0);
  if aantal <> 2 then raise exception 'wat bleef hangen, kwam niet terug'; end if;

  -- Een bericht van de hub heeft geen schrijver, een bericht van iemand wel.
  begin
    insert into gezin_gezinschat (rol, persoon_id, tekst) values ('hub', jan, 'fout');
    raise exception 'de hub kreeg een schrijver';
  exception when check_violation then null;
  end;

  -- Een bron kan niet privé worden zolang er berichten uit de gezinschat aan hangen
  -- (privé maken verhuist ze eerst naar het eigen gesprek: zie test-gezin-stroom.sql).
  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen) values ('gezinschat', jan, 'Jan: Ik breng Finn dinsdag', 'zelf_gezegd') returning id into bron;
  update gezin_gezinschat set bron_id = bron where rol = 'gebruiker';
  begin
    update gezin_bronnen set zichtbaar = 'eigenaar' where id = bron;
    raise exception 'een bron uit de gezinschat werd privé';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform gezin_verwerk_bron(bron, true, '[]'::jsonb, current_date);
    raise exception 'de gezinschat werd privé verwerkt';
  exception when sqlstate 'P0001' then null;
  end;
  perform gezin_verwerk_bron(bron, false, '[]'::jsonb, current_date);

  -- Verdwijnt de bron, dan gaan de berichten mee.
  update gezin_gezinschat set bron_id = bron, staat = 'klaar' where rol = 'gebruiker';
  delete from gezin_bronnen where id = bron;
  select count(*) into aantal from gezin_gezinschat;
  if aantal <> 0 then raise exception 'berichten bleven staan na het wissen van hun bron'; end if;

  -- Een vraag stel je aan de ander.
  begin
    insert into gezin_vragen (van_persoon_id, aan_persoon_id, tekst) values (jan, jan, 'Kan ik dat?');
    raise exception 'een vraag aan jezelf werd bewaard';
  exception when check_violation then null;
  end;
  begin
    insert into gezin_vragen (van_persoon_id, aan_persoon_id, tekst, antwoord) values (jan, sandra, 'Kan jij dat?', 'ja');
    raise exception 'een antwoord zonder moment werd bewaard';
  exception when check_violation then null;
  end;
  insert into gezin_vragen (van_persoon_id, aan_persoon_id, tekst) values (jan, sandra, 'Kan jij dinsdag Finn brengen?');
end;
$$;

rollback;
