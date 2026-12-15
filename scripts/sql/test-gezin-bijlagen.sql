-- Controle bij de migraties: de foto's van Gezin. Een foto hangt enkel aan je
-- eigen bron, "enkel voor mij" geldt ook voor de foto, en na het wissen van
-- de bron blijft de rij los achter zodat de hub het bestand kan opruimen.
-- Alles in een transactie die teruggedraaid wordt.
begin;

do $$
declare
  sandra uuid;
  jan uuid;
  dag date := date '2026-12-17';
  bron uuid;
  eigen uuid;
  kaart uuid;
  foto uuid;
  wachtend uuid;
  vanjan uuid;
  n integer;
  i integer;
  veel uuid[] := '{}';
  nieuw uuid;
begin
  select id into sandra from gezin_personen where naam = 'Sandra';
  select id into jan from gezin_personen where naam = 'Jan';

  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen)
    values ('geheugen', sandra, 'Briefje van school: schoolreis op 12 mei', 'zelf_gezegd') returning id into bron;
  kaart := gezin_schrijf_kaart(bron, jsonb_build_object('soort', 'gebeurtenis', 'titel', 'Schoolreis'), null, null, dag);

  insert into gezin_bijlagen (van_persoon_id, pad, mime_type, grootte_bytes, status)
    values (sandra, 'bijlagen/a.jpg', 'image/jpeg', 400000, 'klaar') returning id into foto;
  insert into gezin_bijlagen (van_persoon_id, pad, mime_type) values (sandra, 'bijlagen/b.jpg', 'image/jpeg') returning id into wachtend;
  insert into gezin_bijlagen (van_persoon_id, pad, mime_type, status) values (jan, 'bijlagen/c.jpg', 'image/jpeg', 'klaar') returning id into vanjan;

  -- 1. Enkel wat klaar is en van jezelf, wordt gekoppeld.
  n := gezin_koppel_bijlagen(bron, array[foto, wachtend, vanjan], sandra);
  if n <> 1 then raise exception 'verwacht 1 gekoppelde foto, kreeg %', n; end if;
  if (select bron_id from gezin_bijlagen where id = wachtend) is not null then raise exception 'een foto die niet klaar is, werd gekoppeld'; end if;
  if (select bron_id from gezin_bijlagen where id = vanjan) is not null then raise exception 'de foto van een ander werd gekoppeld'; end if;

  -- 2. Niet aan de bron van een ander.
  begin
    perform gezin_koppel_bijlagen(bron, array[vanjan], jan);
    raise exception 'Jan kon een foto aan de bron van Sandra hangen';
  exception when sqlstate 'P0001' then null;
  end;

  -- 3. Een foto verhuist niet naar een andere bron.
  insert into gezin_bronnen (kanaal, van_persoon_id, tekst, vertrouwen, zichtbaar)
    values ('geheugen', sandra, 'Cadeaubon voor Jan', 'zelf_gezegd', 'eigenaar') returning id into eigen;
  n := gezin_koppel_bijlagen(eigen, array[foto], sandra);
  if n <> 0 then raise exception 'een gekoppelde foto liet zich opnieuw koppelen'; end if;

  -- 4. Hoogstens zes per bron.
  for i in 1..7 loop
    insert into gezin_bijlagen (van_persoon_id, pad, mime_type, status)
      values (sandra, 'bijlagen/veel-' || i || '.jpg', 'image/jpeg', 'klaar') returning id into nieuw;
    veel := veel || nieuw;
  end loop;
  n := gezin_koppel_bijlagen(bron, veel, sandra);
  if n <> 5 then raise exception 'verwacht 5 erbij (zes in totaal), kreeg %', n; end if;

  -- 5. De ander ziet de foto van een gedeelde bron, niet die van een privébron.
  update gezin_bijlagen set status = 'klaar' where id = wachtend;
  n := gezin_koppel_bijlagen(eigen, array[wachtend], sandra);
  if n <> 1 then raise exception 'de foto bij de privébron werd niet gekoppeld'; end if;
  select count(*) into n from gezin_bijlagen_voor(jan, array[bron, eigen]);
  if n <> 6 then raise exception 'Jan hoort 6 foto''s te zien, kreeg %', n; end if;
  select count(*) into n from gezin_bijlagen_voor(sandra, array[bron, eigen]);
  if n <> 7 then raise exception 'Sandra hoort 7 foto''s te zien, kreeg %', n; end if;

  -- 6. Wordt de bron privé, dan is de foto dat ook.
  perform gezin_zet_bron_zichtbaar(bron, 'eigenaar');
  select count(*) into n from gezin_bijlagen_voor(jan, array[bron, eigen]);
  if n <> 0 then raise exception 'Jan ziet nog % foto''s van een privébron', n; end if;

  -- 7. Na het wissen van de kaart en haar bron hangt de foto los, klaar om op te ruimen.
  perform gezin_wis_kaart(kaart);
  if exists (select 1 from gezin_bronnen where id = bron) then raise exception 'de bron overleefde het wissen'; end if;
  select count(*) into n from gezin_bijlagen where bron_id is null and gekoppeld_op is not null;
  if n <> 6 then raise exception 'verwacht 6 losse foto''s na het wissen, kreeg %', n; end if;
  select count(*) into n from gezin_bijlagen_voor(sandra, array[bron]);
  if n <> 0 then raise exception 'een foto van een gewiste bron is nog te zien'; end if;

  -- 8. Het nazicht is één rij.
  insert into gezin_bijlagen_nazicht (bijlagen) values (3)
    on conflict (id) do update set bijlagen = excluded.bijlagen;
  insert into gezin_bijlagen_nazicht (bijlagen) values (4)
    on conflict (id) do update set bijlagen = excluded.bijlagen;
  if (select count(*) from gezin_bijlagen_nazicht) <> 1 then raise exception 'het nazicht heeft meer dan één rij'; end if;
end;
$$;

rollback;
