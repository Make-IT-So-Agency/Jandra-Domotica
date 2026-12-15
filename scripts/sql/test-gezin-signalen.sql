-- Controle bij de migraties: de signalen van Gezin. Twee keer klaarzetten
-- geeft geen dubbels, een bericht over de afspraak heeft geen kaart nodig, en
-- een kaart wissen wist haar signalen en hun reacties.
-- Alles in een transactie die teruggedraaid wordt.
begin;

do $$
declare
  sandra uuid;
  jan uuid;
  vandaag date := date '2026-12-19';
  bron uuid;
  kaart uuid;
  signaal uuid;
  n integer;
begin
  select id into sandra from gezin_personen where naam = 'Sandra';
  select id into jan from gezin_personen where naam = 'Jan';

  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen)
    values ('geheugen', sandra, 'Zwemzak klaarzetten', 'zelf_gezegd') returning id into bron;
  kaart := gezin_schrijf_kaart(bron, jsonb_build_object('soort', 'te_doen', 'titel', 'Zwemzak klaarzetten', 'wanneer', '2026-12-21'), null, null, vandaag);

  insert into gezin_signalen (kaart_id, voor_persoon_id, soort, dag, tonen_vanaf) values (kaart, sandra, 'te_doen', '2026-12-21', '2026-12-20') returning id into signaal;
  insert into gezin_signalen (kaart_id, voor_persoon_id, soort, dag, tonen_vanaf) values (kaart, sandra, 'te_doen', '2026-12-21', '2026-12-20')
    on conflict (kaart_id, voor_persoon_id, soort, dag) do nothing;
  insert into gezin_signalen (kaart_id, voor_persoon_id, soort, dag, tonen_vanaf) values (kaart, jan, 'te_doen', '2026-12-21', '2026-12-20');
  select count(*) into n from gezin_signalen where kaart_id = kaart;
  if n <> 2 then raise exception 'verwacht 2 signalen (één per persoon), kreeg %', n; end if;

  -- Zonder kaart kan enkel een bericht over de afspraak, en dat heeft tekst nodig.
  begin
    insert into gezin_signalen (voor_persoon_id, soort, dag, tonen_vanaf) values (jan, 'te_doen', vandaag, vandaag);
    raise exception 'een signaal zonder kaart en zonder tekst werd bewaard';
  exception when check_violation then null;
  end;
  insert into gezin_signalen (voor_persoon_id, soort, dag, tonen_vanaf, tekst) values (jan, 'afspraak', vandaag, vandaag, 'Sandra wijzigde de afspraak.');

  insert into gezin_reacties (signaal_id, persoon_id, reactie) values (signaal, sandra, 'later'), (signaal, sandra, 'gedaan');

  perform gezin_wis_kaart(kaart);
  if exists (select 1 from gezin_signalen where kaart_id = kaart) then raise exception 'na het wissen van de kaart staan haar signalen er nog'; end if;
  if exists (select 1 from gezin_reacties where signaal_id = signaal) then raise exception 'na het wissen van de kaart staan de reacties er nog'; end if;
  if not exists (select 1 from gezin_signalen where soort = 'afspraak' and voor_persoon_id = jan) then raise exception 'het bericht over de afspraak verdween mee'; end if;

  begin
    insert into gezin_pauzes (van, tot) values ('2026-12-20', '2026-12-19');
    raise exception 'een pauze die eindigt voor ze begint, werd bewaard';
  exception when check_violation then null;
  end;
end;
$$;

rollback;
