-- Gezin, stap 4d: de last per soort taak. Elke taak krijgt hoe vaak het werk
-- terugkomt: elke dag, elke week, of af en toe. Daarmee toont de afspraak niet
-- enkel hoeveel vakjes elk draagt, maar ook hoe zwaar ze wegen: wat elke dag
-- terugkomt, weegt anders dan wat één keer per jaar speelt.
--
-- De indeling hieronder is een aanzet voor de taken van blad 1, één keer gezet:
-- zodra één taak ingedeeld is, blijft de migratie van de rest af. Elk past ze
-- aan op de pagina van de taak.
--
-- Mag meermaals lopen.

alter table gezin_taken add column if not exists hoe_vaak text;
alter table gezin_taken drop constraint if exists gezin_taken_hoe_vaak_check;
alter table gezin_taken add constraint gezin_taken_hoe_vaak_check check (hoe_vaak is null or hoe_vaak in ('dagelijks', 'wekelijks', 'af_en_toe'));

do $$
begin
  if exists (select 1 from gezin_taken where hoe_vaak is not null) then
    return;
  end if;
  update gezin_taken t set hoe_vaak = v.hoe_vaak
  from (values
    ('Weekmenu & maaltijden',                        'dagelijks'),
    ('Schoonmaak & opruimen',                        'dagelijks'),
    ('Was (sorteren, wassen, vouwen)',               'dagelijks'),
    ('Verzorging & voer huisdieren',                 'dagelijks'),
    ('Gezinsagenda bijhouden',                       'dagelijks'),
    ('Boodschappen & voorraad',                      'wekelijks'),
    ('School / opvang (communicatie & brieven)',     'wekelijks'),
    ('Hobby''s, sport & vervoer',                    'wekelijks'),
    ('Afspraken met vrienden/familie initiëren',     'wekelijks'),
    ('Onderhoud huis & tuin',                        'af_en_toe'),
    ('Kapotte spullen repareren/vervangen',          'af_en_toe'),
    ('Kleding & schoenen (maten/seizoen)',           'af_en_toe'),
    ('Dokter, tandarts & vaccinaties',               'af_en_toe'),
    ('Oppas regelen',                                'af_en_toe'),
    ('Rekeningen betalen',                           'af_en_toe'),
    ('Belastingen & toeslagen',                      'af_en_toe'),
    ('Verzekeringen & energiecontracten',            'af_en_toe'),
    ('Sparen & budgetteren',                         'af_en_toe'),
    ('Abonnementen beheren',                         'af_en_toe'),
    ('Verjaardagen & cadeaus (familie/vrienden)',    'af_en_toe'),
    ('Feestdagen & tradities voorbereiden',          'af_en_toe'),
    ('Vakanties & weekendjes weg plannen',           'af_en_toe')
  ) as v (naam, hoe_vaak)
  where lower(t.naam) = lower(v.naam);
end $$;

notify pgrst, 'reload schema';
