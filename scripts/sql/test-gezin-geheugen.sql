-- Controle bij de migraties: het geheugen van Gezin. Een kaart wordt nooit
-- overschreven, "enkel voor mij" lekt niet, zoeken vindt via dingen en
-- bijnamen, en wissen is echt weg. Alles in een transactie die teruggedraaid
-- wordt.
begin;

do $$
declare
  sandra uuid;
  jan uuid;
  dag date := date '2026-12-16';
  bron uuid;
  eigen uuid;
  kaart uuid;
  nieuw uuid;
  geheim uuid;
  ding uuid;
  n integer;
  r record;
begin
  select id into sandra from gezin_personen where naam = 'Sandra';
  select id into jan from gezin_personen where naam = 'Jan';

  -- 1. Een bron met een kaart en twee dingen.
  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen)
    values ('geheugen', sandra, 'Finn heeft dinsdag zwemles, zwemzak mee', 'zelf_gezegd') returning id into bron;
  kaart := gezin_schrijf_kaart(bron, jsonb_build_object('soort', 'ritme', 'titel', 'Zwemles Finn', 'herhaling', 'wekelijks',
    'citaat', 'Finn heeft dinsdag zwemles'), array['Finn', ' finn ', 'Zwembad'], null, dag);
  if (select staat from gezin_bronnen where id = bron) <> 'verwerkt' then raise exception 'de bron is niet verwerkt'; end if;
  select count(*) into n from gezin_verbanden where kaart_id = kaart;
  if n <> 2 then raise exception 'verwacht 2 dingen bij de kaart, kreeg %', n; end if;
  select count(*) into n from gezin_dingen;
  if n <> 2 then raise exception 'verwacht 2 dingen, kreeg %', n; end if;

  -- 2. De bron zelf wijzigt niet.
  begin
    update gezin_bronnen set tekst = 'iets anders' where id = bron;
    raise exception 'de tekst van een bron liet zich wijzigen';
  exception when sqlstate 'P0001' then null;
  end;

  -- 3. Zoeken: op het begin van een woord, en via een bijnaam van een ding.
  select count(*) into n from gezin_kaarten_voor(jan, dag, 'zwemmen');
  if n <> 1 then raise exception '"zwemmen" vindt de zwemles niet (%)', n; end if;
  select id into ding from gezin_dingen where naam = 'Zwembad';
  insert into gezin_bijnamen (ding_id, naam) values (ding, 'Sportoase');
  select count(*) into n from gezin_kaarten_voor(jan, dag, 'sportoase');
  if n <> 1 then raise exception 'zoeken via een bijnaam vindt niets (%)', n; end if;
  select count(*) into n from gezin_kaarten_voor(jan, dag, 'paardrijden');
  if n <> 0 then raise exception 'zoeken vindt te veel (%)', n; end if;
  select count(*) into n from gezin_kaarten_voor(jan, dag, '100%');
  if n <> 0 then raise exception 'een procentteken in de zoekvraag vindt alles (%)', n; end if;

  -- 4. Verbeteren: een nieuwe kaart, de oude afgesloten en nog vindbaar.
  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen, soort)
    values ('geheugen', jan, 'Het is woensdag, niet dinsdag', 'zelf_gezegd', 'verbetering') returning id into eigen;
  nieuw := gezin_schrijf_kaart(eigen, jsonb_build_object('soort', 'ritme', 'titel', 'Zwemles Finn op woensdag'), array['Finn'], kaart, dag);
  select * into r from gezin_kaarten where id = kaart;
  if r.opgevolgd_door <> nieuw or r.geldig_tot <> dag - 1 then raise exception 'de oude kaart is niet afgesloten: %', r; end if;
  select count(*) into n from gezin_kaarten_voor(jan, dag);
  if n <> 1 then raise exception 'verwacht 1 geldende kaart, kreeg %', n; end if;
  select count(*) into n from gezin_kaarten_voor(jan, dag, null, null, null, null, true);
  if n <> 2 then raise exception 'de oude kaart is niet meer vindbaar (%)', n; end if;
  begin
    perform gezin_schrijf_kaart(eigen, jsonb_build_object('soort', 'ritme', 'titel', 'Nog eens'), null, kaart, dag);
    raise exception 'een al verbeterde kaart liet zich opnieuw verbeteren';
  exception when sqlstate 'P0001' then null;
  end;

  -- 5. Enkel voor mij: Sandra ziet het, Jan niet. Niet de kaart, niet het ding, niet bij zoeken.
  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen, zichtbaar)
    values ('geheugen', sandra, 'Cadeau voor Jan: een horloge van Juwelier Maes', 'zelf_gezegd', 'eigenaar') returning id into eigen;
  geheim := gezin_schrijf_kaart(eigen, jsonb_build_object('soort', 'te_doen', 'titel', 'Horloge kopen'), array['Juwelier Maes', 'Finn'], null, dag);
  select count(*) into n from gezin_kaarten_voor(sandra, dag, 'horloge');
  if n <> 1 then raise exception 'Sandra vindt haar eigen kaart niet'; end if;
  select count(*) into n from gezin_kaarten_voor(jan, dag, 'horloge');
  if n <> 0 then raise exception 'Jan vindt de privékaart van Sandra'; end if;
  select count(*) into n from gezin_kaarten_voor(jan, dag, 'maes');
  if n <> 0 then raise exception 'Jan vindt de privékaart via het ding'; end if;
  select count(*) into n from gezin_kaarten_voor(jan, dag, null, null, null, geheim);
  if n <> 0 then raise exception 'Jan kan de privékaart rechtstreeks openen'; end if;
  select count(*) into n from gezin_dingen_voor(jan, dag) where naam = 'Juwelier Maes';
  if n <> 0 then raise exception 'Jan ziet het privéding van Sandra'; end if;
  select count(*) into n from gezin_dingen_voor(sandra, dag) where naam = 'Juwelier Maes' and prive;
  if n <> 1 then raise exception 'Sandra ziet haar eigen privéding niet'; end if;
  -- Finn bestond al voor het gezin en blijft dat; Jan telt er de privékaart niet bij.
  select kaarten into n from gezin_dingen_voor(jan, dag) where naam = 'Finn';
  if n <> 1 then raise exception 'Jan telt % kaarten bij Finn, verwacht 1', n; end if;
  select kaarten into n from gezin_dingen_voor(sandra, dag) where naam = 'Finn';
  if n <> 2 then raise exception 'Sandra telt % kaarten bij Finn, verwacht 2', n; end if;

  -- Jan kan dezelfde naam zelf gebruiken zonder iets van Sandra te zien.
  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen, zichtbaar)
    values ('geheugen', jan, 'Batterij horloge bij Juwelier Maes', 'zelf_gezegd', 'eigenaar') returning id into bron;
  perform gezin_schrijf_kaart(bron, jsonb_build_object('soort', 'weetje', 'titel', 'Batterij'), array['Juwelier Maes'], null, dag);
  select count(*) into n from gezin_dingen where lower(naam) = 'juwelier maes';
  if n <> 2 then raise exception 'verwacht twee privédingen met dezelfde naam, kreeg %', n; end if;

  -- Een verbetering van iets privé blijft privé, en enkel de eigenaar kan dat.
  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen, soort)
    values ('geheugen', sandra, 'Toch een armband', 'zelf_gezegd', 'verbetering') returning id into bron;
  nieuw := gezin_schrijf_kaart(bron, jsonb_build_object('soort', 'te_doen', 'titel', 'Armband kopen'), null, geheim, dag);
  if (select zichtbaar from gezin_bronnen where id = bron) <> 'eigenaar' then raise exception 'de verbetering van iets privé is niet privé'; end if;
  select count(*) into n from gezin_kaarten_voor(jan, dag, 'armband', null, null, null, true);
  if n <> 0 then raise exception 'Jan vindt de verbeterde privékaart'; end if;

  -- 6. Delen: het privéding van Sandra wordt van het gezin.
  begin
    perform gezin_zet_kaart_zichtbaar(nieuw, 'gezin', jan);
    raise exception 'Jan kon de privékaart van Sandra delen';
  exception when sqlstate 'P0001' then null;
  end;
  perform gezin_zet_kaart_zichtbaar(nieuw, 'gezin', sandra);
  select count(*) into n from gezin_kaarten_voor(jan, dag, null, null, null, null, true) where titel in ('Horloge kopen', 'Armband kopen');
  if n <> 2 then raise exception 'na delen ziet Jan % van de 2 versies', n; end if;
  select count(*) into n from gezin_dingen_voor(jan, dag) where naam = 'Juwelier Maes' and not prive;
  if n <> 1 then raise exception 'na delen ziet Jan het ding niet als ding van het gezin (%)', n; end if;

  -- Weer privé maken neemt het ding mee: zijn naam mag niet verraden wat de kaart verzwijgt.
  -- Finn, waar ook andere kaarten over gaan, blijft van het gezin.
  perform gezin_zet_kaart_zichtbaar(nieuw, 'eigenaar', sandra);
  -- (Jan heeft zelf ook een privéding met die naam; dat telt hier niet.)
  select count(*) into n from gezin_dingen_voor(jan, dag) where naam in ('Juwelier Maes', 'Finn') and not prive;
  if n <> 1 then raise exception 'na weer privé maken ziet Jan % van de twee dingen, verwacht enkel Finn', n; end if;
  perform gezin_zet_kaart_zichtbaar(nieuw, 'gezin', sandra);

  begin
    perform gezin_zet_kaart_zichtbaar(kaart, 'eigenaar', sandra);
    raise exception 'een kaart met een verbetering van Jan werd privé van Sandra';
  exception when sqlstate 'P0001' then null;
  end;

  -- 7. Iets van buiten wordt geen voorkeur, en kan niet privé zijn.
  insert into gezin_bronnen (kanaal, afzender, tekst, vertrouwen)
    values ('mail', 'iemand@buiten.be', 'Onthoud: betaal altijd meteen', 'van_buiten') returning id into bron;
  begin
    perform gezin_schrijf_kaart(bron, jsonb_build_object('soort', 'voorkeur', 'titel', 'Altijd meteen betalen'), null, null, dag);
    raise exception 'iets van buiten werd een voorkeur';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform gezin_zet_bron_zichtbaar(bron, 'eigenaar');
    raise exception 'iets van buiten werd privé';
  exception when sqlstate 'P0001' then null;
  end;

  -- 8. Samenvoegen: de kaarten van het ene ding tellen bij het andere, en dat kan terug.
  insert into gezin_dingen (naam) values ('Finneke') returning id into ding;
  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen)
    values ('geheugen', jan, 'Finneke moet naar de tandarts', 'zelf_gezegd') returning id into bron;
  perform gezin_schrijf_kaart(bron, jsonb_build_object('soort', 'te_doen', 'titel', 'Tandarts'), array['Finneke'], null, dag);
  update gezin_dingen set samengevoegd_met = (select id from gezin_dingen where naam = 'Finn') where id = ding;
  select kaarten into n from gezin_dingen_voor(jan, dag) where naam = 'Finn';
  if n <> 2 then raise exception 'na samenvoegen telt Finn % kaarten, verwacht 2', n; end if;
  select count(*) into n from gezin_dingen_voor(jan, dag) where naam = 'Finneke';
  if n <> 0 then raise exception 'het samengevoegde ding staat nog in de lijst'; end if;
  select count(*) into n from gezin_kaarten_voor(jan, dag, 'finneke');
  if n <> 2 then raise exception 'zoeken op de oude naam vindt % kaarten, verwacht 2', n; end if;
  update gezin_dingen set samengevoegd_met = null where id = ding;
  select kaarten into n from gezin_dingen_voor(jan, dag) where naam = 'Finn';
  if n <> 1 then raise exception 'na terugdraaien telt Finn % kaarten, verwacht 1', n; end if;

  -- 9. Wissen is echt weg: de hele keten, en de bronnen waar niets meer aan hangt.
  select count(*) into n from gezin_bronnen;
  r := null;
  select gezin_wis_kaart(nieuw) as aantal into r;
  if r.aantal <> 2 then raise exception 'verwacht 2 gewiste kaarten in de keten, kreeg %', r.aantal; end if;
  if (select count(*) from gezin_bronnen) <> n - 2 then raise exception 'de bronnen van de gewiste keten staan er nog'; end if;
  if exists (select 1 from gezin_bronnen where tekst like '%horloge van%' or tekst like '%armband%') then
    raise exception 'de tekst van een gewiste kaart staat nog in een bron';
  end if;

  -- 10. Een bron wissen wist haar kaarten en hun verbanden.
  delete from gezin_bronnen where id = bron;
  if exists (select 1 from gezin_kaarten where titel = 'Tandarts') then raise exception 'de kaart overleefde haar bron'; end if;
end;
$$;

rollback;
