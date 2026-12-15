-- Controle bij de migraties: de chat van Gezin. Een bericht wordt maar door
-- één poging tegelijk genomen, alles uit één bericht wordt samen bewaard of
-- helemaal niet, "enkel voor mij" geldt voor alles uit het bericht, en wissen
-- haalt ook de regels van het gesprek weg.
-- Alles in een transactie die teruggedraaid wordt.
begin;

do $$
declare
  sandra uuid;
  jan uuid;
  dag date := date '2026-12-18';
  bron uuid;
  vraag uuid;
  prive uuid;
  nummers uuid[];
  n integer;
begin
  select id into sandra from gezin_personen where naam = 'Sandra';
  select id into jan from gezin_personen where naam = 'Jan';

  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen)
    values ('chat', sandra, 'Finn heeft dinsdag zwemmen, zwemzak mee', 'zelf_gezegd') returning id into bron;
  insert into gezin_gesprek (persoon_id, rol, bron_id) values (sandra, 'gebruiker', bron);

  -- 1. Eén poging tegelijk.
  if not gezin_neem_bron(bron) then raise exception 'een nieuw bericht liet zich niet nemen'; end if;
  if gezin_neem_bron(bron) then raise exception 'een bericht werd twee keer tegelijk genomen'; end if;
  if (select pogingen from gezin_bronnen where id = bron) <> 1 then raise exception 'de poging is niet geteld'; end if;
  update gezin_bronnen set gestart_op = now() - interval '11 minutes' where id = bron;
  if not gezin_neem_bron(bron) then raise exception 'een vastgelopen poging liet zich niet hernemen'; end if;

  -- 2. Alles of niets: één kaart die niet kan, en er staat er geen.
  begin
    perform gezin_verwerk_bron(bron, false, jsonb_build_array(
      jsonb_build_object('kaart', jsonb_build_object('soort', 'gebeurtenis', 'titel', 'Zwemmen Finn', 'wanneer', '2026-12-22'), 'dingen', jsonb_build_array('Finn')),
      jsonb_build_object('kaart', jsonb_build_object('soort', 'bestaat niet', 'titel', 'Fout'))
    ), dag);
    raise exception 'een kaart met een onbestaande soort werd bewaard';
  exception when check_violation then null;
  end;
  if exists (select 1 from gezin_kaarten where bron_id = bron) then raise exception 'na een mislukte verwerking staat er toch een kaart'; end if;
  if (select staat from gezin_bronnen where id = bron) <> 'te_verwerken' then raise exception 'na een mislukte verwerking is het bericht niet meer te verwerken'; end if;

  -- 3. Twee kaarten in één beweging, met hun dingen.
  nummers := gezin_verwerk_bron(bron, false, jsonb_build_array(
    jsonb_build_object('kaart', jsonb_build_object('soort', 'gebeurtenis', 'titel', 'Zwemmen Finn', 'wanneer', '2026-12-22', 'zekerheid', 'gezegd'), 'dingen', jsonb_build_array('Finn', 'zwemles')),
    jsonb_build_object('kaart', jsonb_build_object('soort', 'te_doen', 'titel', 'Zwemzak klaarzetten', 'wanneer', '2026-12-21', 'draagt_soort', 'persoon', 'draagt_persoon_id', sandra), 'dingen', jsonb_build_array('Finn'))
  ), dag);
  if cardinality(nummers) <> 2 then raise exception 'verwacht 2 kaarten, kreeg %', cardinality(nummers); end if;
  if (select staat from gezin_bronnen where id = bron) <> 'verwerkt' then raise exception 'het bericht staat niet op verwerkt'; end if;
  select count(*) into n from gezin_kaarten_voor(jan, dag) where bron_id = bron;
  if n <> 2 then raise exception 'Jan ziet % van de 2 gedeelde kaarten', n; end if;

  -- 4. Geen tweede keer.
  begin
    perform gezin_verwerk_bron(bron, false, '[]'::jsonb, dag);
    raise exception 'een verwerkt bericht werd opnieuw verwerkt';
  exception when sqlstate 'P0001' then null;
  end;
  if gezin_neem_bron(bron) then raise exception 'een verwerkt bericht liet zich nemen'; end if;

  -- 5. Een vraag: verwerkt zonder kaarten.
  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen)
    values ('chat', sandra, 'Wanneer heeft Finn zwemmen?', 'zelf_gezegd') returning id into vraag;
  insert into gezin_gesprek (persoon_id, rol, bron_id) values (sandra, 'gebruiker', vraag);
  nummers := gezin_verwerk_bron(vraag, false, '[]'::jsonb, dag);
  if cardinality(nummers) <> 0 then raise exception 'een vraag gaf kaarten'; end if;
  insert into gezin_gesprek (persoon_id, rol, bron_id, tekst) values (sandra, 'hub', vraag, 'Dinsdag 22 december.');

  -- 6. "Enkel voor mij" uit het bericht zelf: de kaart en haar nieuwe ding zijn privé.
  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen)
    values ('chat', sandra, 'Verrassing voor Jan: weekend Ardennen, zeg niets', 'zelf_gezegd') returning id into prive;
  insert into gezin_gesprek (persoon_id, rol, bron_id) values (sandra, 'gebruiker', prive);
  nummers := gezin_verwerk_bron(prive, true, jsonb_build_array(
    jsonb_build_object('kaart', jsonb_build_object('soort', 'gebeurtenis', 'titel', 'Weekend Ardennen', 'wanneer', '2027-02-13'), 'dingen', jsonb_build_array('Ardennen'))
  ), dag);
  if exists (select 1 from gezin_kaarten_voor(jan, dag) where id = nummers[1]) then raise exception 'Jan ziet een kaart die enkel voor Sandra is'; end if;
  if not exists (select 1 from gezin_kaarten_voor(sandra, dag) where id = nummers[1]) then raise exception 'Sandra ziet haar eigen privé-kaart niet'; end if;
  if exists (select 1 from gezin_dingen_voor(jan, dag) where naam = 'Ardennen') then raise exception 'Jan ziet het ding van een privé-kaart'; end if;

  -- 7. Kaarten wissen haalt de bron weg, en daarmee de regels van het gesprek.
  perform gezin_wis_kaart(nummers[1]);
  if exists (select 1 from gezin_gesprek where bron_id = prive) then raise exception 'na het wissen staat het bericht nog in het gesprek'; end if;

  -- 8. Het gesprek leegmaken: de vraag is helemaal weg, wat onthouden is blijft.
  n := gezin_wis_gesprek(sandra);
  if n <> 3 then raise exception 'verwacht 3 gewiste regels, kreeg %', n; end if;
  if exists (select 1 from gezin_gesprek where persoon_id = sandra) then raise exception 'het gesprek is niet leeg'; end if;
  if exists (select 1 from gezin_bronnen where id = vraag) then raise exception 'de bron van een vraag bleef staan'; end if;
  select count(*) into n from gezin_kaarten where bron_id = bron;
  if n <> 2 then raise exception 'het leegmaken van het gesprek wiste kaarten'; end if;
end;
$$;

rollback;
