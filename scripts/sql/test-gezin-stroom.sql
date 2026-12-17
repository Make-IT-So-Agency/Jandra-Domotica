-- Gezin, de stroom: een stuk gezinsgesprek privé maken.
do $$
declare
  jan uuid;
  sandra uuid;
  bron uuid;
  gedeeld uuid;
  kaart uuid;
begin
  insert into gezin_personen (naam, soort) values ('Stroom-Jan', 'volwassene') returning id into jan;
  insert into gezin_personen (naam, soort) values ('Stroom-Sandra', 'volwassene') returning id into sandra;

  -- Een stuk gesprek van Jan alleen, waar de hub een kaart uit maakte.
  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen, zichtbaar, soort, staat)
    values ('gezinschat', jan, 'Stroom-Jan: cadeau', 'zelf_gezegd', 'gezin', 'invoer', 'verwerkt') returning id into bron;
  insert into gezin_kaarten (bron_id, soort, titel, geldig_van) values (bron, 'weetje', 'Stroom: cadeau', current_date) returning id into kaart;
  insert into gezin_gezinschat (rol, persoon_id, tekst, staat, bron_id) values ('gebruiker', jan, 'cadeau', 'klaar', bron);
  insert into gezin_gezinschat (rol, soort, tekst, gegevens, bron_id) values ('hub', 'antwoord', '', jsonb_build_object('kaarten', jsonb_build_array(jsonb_build_object('id', kaart, 'wat', 'nieuw'))), bron);

  -- Zolang het in de gezinschat staat, kan de bron niet privé.
  begin
    update gezin_bronnen set zichtbaar = 'eigenaar' where id = bron;
    raise exception 'een bron werd privé terwijl ze nog in de gezinschat stond';
  exception when sqlstate 'P0001' then null;
  end;

  -- Iemand anders kan het niet privé maken.
  begin
    perform gezin_maak_gezinschat_prive(bron, sandra);
    raise exception 'iemand anders kon het privé maken';
  exception when sqlstate 'P0001' then null;
  end;

  perform gezin_maak_gezinschat_prive(bron, jan);
  if (select zichtbaar from gezin_bronnen where id = bron) <> 'eigenaar' then raise exception 'de bron is niet privé'; end if;
  if exists (select 1 from gezin_gezinschat where bron_id = bron) then raise exception 'er staat nog iets in de gezinschat'; end if;
  if (select count(*) from gezin_gesprek where bron_id = bron and persoon_id = jan) <> 2 then raise exception 'het stuk staat niet in het eigen gesprek'; end if;
  if exists (select 1 from gezin_kaarten_voor(sandra, current_date, null, null, null, kaart, true, 1)) then raise exception 'de ander ziet de kaart nog'; end if;
  if not exists (select 1 from gezin_kaarten_voor(jan, current_date, null, null, null, kaart, true, 1)) then raise exception 'de eigenaar ziet de kaart niet meer'; end if;

  -- Een regel in de gezinschat kan nooit aan een privé-bron hangen.
  begin
    insert into gezin_gezinschat (rol, persoon_id, tekst, staat, bron_id) values ('gebruiker', jan, 'terug', 'klaar', bron);
    raise exception 'een regel in de gezinschat hing aan een privé-bron';
  exception when sqlstate 'P0001' then null;
  end;

  -- Een stuk dat de hub las met een bericht van de ander erbij: dat kan niet in één keer privé.
  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen, zichtbaar, soort, staat)
    values ('gezinschat', jan, 'Stroom-Sandra: vraag / Stroom-Jan: ja', 'zelf_gezegd', 'gezin', 'invoer', 'verwerkt') returning id into gedeeld;
  insert into gezin_gezinschat (rol, persoon_id, tekst, staat, bron_id) values ('gebruiker', sandra, 'vraag', 'klaar', gedeeld), ('gebruiker', jan, 'ja', 'klaar', gedeeld);
  begin
    perform gezin_maak_gezinschat_prive(gedeeld, jan);
    raise exception 'een stuk met een bericht van de ander werd privé';
  exception when sqlstate 'P0001' then null;
  end;
  if (select count(*) from gezin_gezinschat where bron_id = gedeeld) <> 2 then raise exception 'een geweigerde poging haalde toch iets weg'; end if;

  delete from gezin_gezinschat where bron_id = gedeeld;
  delete from gezin_bronnen where id in (bron, gedeeld);
  delete from gezin_personen where id in (jan, sandra);
end $$;
