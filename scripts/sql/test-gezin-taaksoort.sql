-- Gezin, stap 4d: de indeling van de taken naar hoe vaak het werk terugkomt.
do $$
declare
  aantal integer;
begin
  -- Blad 1 is volledig ingedeeld.
  select count(*) into aantal from gezin_taken where hoe_vaak is null;
  if aantal <> 0 then
    raise exception '% taken van blad 1 kregen geen indeling', aantal;
  end if;
  select count(*) into aantal from gezin_taken where hoe_vaak = 'dagelijks';
  if aantal <> 5 then
    raise exception 'verwacht 5 dagelijkse taken, vond %', aantal;
  end if;

  begin
    update gezin_taken set hoe_vaak = 'soms' where naam = 'Oppas regelen';
    raise exception 'een onbekende indeling werd aanvaard';
  exception when check_violation then null;
  end;

  -- Leegmaken mag: een taak hoeft niet ingedeeld te zijn.
  update gezin_taken set hoe_vaak = null where naam = 'Oppas regelen';
  update gezin_taken set hoe_vaak = 'af_en_toe' where naam = 'Oppas regelen';
end $$;
