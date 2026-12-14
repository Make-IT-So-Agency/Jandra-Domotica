-- Controle bij de migraties (scripts/test-migraties.sh draait elk test-*.sql
-- bestand hier): de afspraak van Gezin telt zoals blad 1 van de Excel, en een
-- drager wijzigen bewaart de geschiedenis. Verandert niets: alles gebeurt in
-- een transactie die teruggedraaid wordt.
begin;

do $$
declare
  sandra uuid;
  jan uuid;
  taak uuid;
  a integer;
  b integer;
  samen integer;
  uitkomst text;
  aantal integer;
  tot date;
begin
  select id into sandra from gezin_personen where naam = 'Sandra';
  select id into jan from gezin_personen where naam = 'Jan';

  -- 1. Vier personen, 22 taken, 110 vakjes, twee keer draaien maakt er niet meer.
  select count(*) into aantal from gezin_personen;
  if aantal <> 4 then raise exception 'verwacht 4 personen, kreeg %', aantal; end if;
  select count(*) into aantal from gezin_taken;
  if aantal <> 22 then raise exception 'verwacht 22 taken, kreeg %', aantal; end if;
  select count(*) into aantal from gezin_dragers;
  if aantal <> 110 then raise exception 'verwacht 110 vakjes, kreeg %', aantal; end if;

  -- 2. De telling van blad 1, over fase 1 tot 4: Sandra 32, Jan 32, samen 22.
  select count(*) filter (where persoon_id = sandra),
         count(*) filter (where persoon_id = jan),
         count(*) filter (where soort = 'samen')
    into a, b, samen
    from gezin_dragers where fase between 1 and 4 and geldig_tot is null;
  if a <> 32 or b <> 32 or samen <> 22 then
    raise exception 'verwacht 32, 32 en 22, kreeg %, % en %', a, b, samen;
  end if;

  -- 3. Een drager wijzigen vanaf een latere dag sluit de oude rij af op de dag ervoor.
  select id into taak from gezin_taken where naam = 'Was (sorteren, wassen, vouwen)';
  uitkomst := gezin_wijzig_drager(taak, 4::smallint, 'persoon', sandra, date '2027-01-01', 'proef');
  if uitkomst <> 'opgevolgd' then raise exception 'verwacht opgevolgd, kreeg %', uitkomst; end if;
  select geldig_tot into tot from gezin_dragers where taak_id = taak and fase = 4 and persoon_id = jan;
  if tot <> date '2026-12-31' then raise exception 'de oude rij eindigt op %, niet op 31 december', tot; end if;
  select count(*) into aantal from gezin_dragers where taak_id = taak and fase = 4;
  if aantal <> 2 then raise exception 'verwacht 2 rijen na een wijziging, kreeg %', aantal; end if;

  -- 4. Dezelfde drager nog eens: er verandert niets.
  uitkomst := gezin_wijzig_drager(taak, 4::smallint, 'persoon', sandra, date '2027-02-01', 'proef');
  if uitkomst <> 'ongewijzigd' then raise exception 'verwacht ongewijzigd, kreeg %', uitkomst; end if;

  -- 5. Op dezelfde dag iets anders kiezen verbetert de rij, zonder een derde te maken.
  uitkomst := gezin_wijzig_drager(taak, 4::smallint, 'samen', null, date '2027-01-01', 'proef');
  if uitkomst <> 'verbeterd' then raise exception 'verwacht verbeterd, kreeg %', uitkomst; end if;
  select count(*) into aantal from gezin_dragers where taak_id = taak and fase = 4;
  if aantal <> 2 then raise exception 'verwacht nog altijd 2 rijen, kreeg %', aantal; end if;

  -- 6. Een dag vóór de laatste wijziging wordt geweigerd.
  begin
    perform gezin_wijzig_drager(taak, 4::smallint, 'persoon', jan, date '2026-12-20', 'proef');
    raise exception 'een wijziging vóór de laatste werd aanvaard';
  exception when sqlstate 'P0001' then
    if sqlerrm not like 'Er staat al een wijziging%' then raise; end if;
  end;

  -- 7. Een persoon zonder persoon_id, of samen met een persoon, kan niet.
  begin
    perform gezin_wijzig_drager(taak, 5::smallint, 'persoon', null, date '2027-03-01', 'proef');
    raise exception 'een persoon zonder naam werd aanvaard';
  exception when check_violation then null;
  end;

  -- 8. Een nieuwe taak heeft nog geen vakjes; het eerste is gewoon nieuw.
  insert into gezin_taken (naam, domein, volgorde) values ('Proeftaak', 'Proef', 999) returning id into taak;
  uitkomst := gezin_wijzig_drager(taak, 1::smallint, 'nvt', null, date '2027-01-01', 'proef');
  if uitkomst <> 'nieuw' then raise exception 'verwacht nieuw, kreeg %', uitkomst; end if;
end;
$$;

rollback;
