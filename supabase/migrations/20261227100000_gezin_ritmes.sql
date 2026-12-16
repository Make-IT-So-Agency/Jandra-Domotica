-- Gezin, stap 4a: het beginritme. De hub stelt per taak voor wat terugkomt
-- (de ketel elk jaar, de kleren twee keer per jaar). De voorstellen zelf staan
-- in de code; hier staat enkel wat het gezin erover besliste, zodat een
-- voorstel waar iemand ja of nee op zei, niet terugkomt.
--
--   gezin_ritmevoorstellen   per voorstel: ja of nee, door wie, en bij ja de
--                            kaart die eruit kwam.
--
-- Een voorstel wordt pas een kaart als iemand ja zegt; tot dan weet het
-- geheugen er niets van.
--
-- Mag meermaals lopen.

create table if not exists gezin_ritmevoorstellen (
  sleutel          text         primary key check (sleutel ~ '^[a-z][a-z0-9:-]{1,79}$'),
  keuze            text         not null check (keuze in ('ja', 'nee')),
  -- Geen verwijzing: wordt de kaart later gewist, dan blijft de keuze staan.
  kaart_id         uuid,
  door_persoon_id  uuid         references gezin_personen (id) on delete set null,
  beslist_op       timestamptz  not null default now()
);

alter table gezin_ritmevoorstellen enable row level security;

notify pgrst, 'reload schema';
