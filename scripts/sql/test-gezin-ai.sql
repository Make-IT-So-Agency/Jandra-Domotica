-- Gezin, deel 1b: de instellingen en het verbruik van de AI-dienst.
-- Loopt in een transactie die teruggedraaid wordt: er blijft niets achter.
begin;

do $$
declare
  n integer;
  r record;
begin
  select count(*) into n from gezin_ai_instellingen where dienst = 'claude' and model = 'claude-opus-5-5' and inspanning = 'medium';
  if n <> 3 then raise exception 'verwacht 3 instellingen op de standaard, kreeg %', n; end if;

  -- Een eigen keuze overleeft de migratie die opnieuw loopt.
  update gezin_ai_instellingen set model = 'claude-haiku-5-5' where werk = 'lezen';
  insert into gezin_ai_instellingen (werk, dienst, model, inspanning) values ('lezen', 'claude', 'claude-opus-5-5', 'medium')
    on conflict (werk) do nothing;
  if (select model from gezin_ai_instellingen where werk = 'lezen') <> 'claude-haiku-5-5' then
    raise exception 'de eigen keuze is overschreven';
  end if;

  begin
    insert into gezin_ai_instellingen (werk, dienst, model) values ('dromen', 'claude', 'claude-opus-5-5');
    raise exception 'een onbekende soort werk werd aanvaard';
  exception when check_violation then null;
  end;

  -- Twee dagen, in Belgische tijd: 23u30 UTC op 14/12 is al 15/12 in België.
  insert into gezin_ai_verbruik (werk, dienst, model, tokens_in, tokens_uit, kost_usd, duur_ms, gelukt, fout, created_at) values
    ('lezen', 'claude', 'claude-opus-5-5', 1000, 200, 0.008, 1000, true,  null, '2026-12-14 23:30:00+00'),
    ('lezen', 'claude', 'claude-opus-5-5', 2000, 400, 0.016, 3000, true,  null, '2026-12-15 10:00:00+00'),
    ('lezen', 'claude', 'claude-opus-5-5', 0,    0,   0,     9000, false, 'dienst: storing', '2026-12-15 11:00:00+00'),
    ('chatten', 'claude', 'claude-haiku-5-5', 100, 50, 0.000035, 500, true, null, '2026-12-13 10:00:00+00');

  select count(*) into n from gezin_ai_verbruik_per_dag('2026-12-15');
  if n <> 1 then raise exception 'verwacht 1 regel vanaf 15/12, kreeg %', n; end if;

  select * into r from gezin_ai_verbruik_per_dag('2026-12-15');
  if r.dag <> date '2026-12-15' or r.oproepen <> 3 or r.mislukt <> 1 or r.tokens_in <> 3000 or r.tokens_uit <> 600
     or r.kost_usd <> 0.024 or r.duur_ms <> 4000 then
    raise exception 'de optelling klopt niet: %', r;
  end if;

  select count(*) into n from gezin_ai_verbruik_per_dag('2026-12-01');
  if n <> 2 then raise exception 'verwacht 2 regels vanaf 1/12, kreeg %', n; end if;
end;
$$;

rollback;
