-- Controle bij de migraties: mail die binnenkomt. Eenzelfde mail staat er één
-- keer, een mail wordt door één ronde tegelijk gelezen, en wat uit een mail
-- komt is van het hele gezin en nooit een voorkeur. In een transactie die
-- teruggedraaid wordt.
begin;

do $$
declare
  mail uuid;
  bron uuid;
  nummers uuid[];
begin
  insert into gezin_mail (resend_id, van, onderwerp, staat) values ('proef-1', 'juf@school.be', 'Zwemmen', 'te_lezen') returning id into mail;
  begin
    insert into gezin_mail (resend_id, van) values ('proef-1', 'juf@school.be');
    raise exception 'dezelfde mail stond er twee keer';
  exception when unique_violation then null;
  end;
  begin
    insert into gezin_mail (resend_id, van) values ('proef-2', 'Juf@School.be');
    raise exception 'een adres met hoofdletters werd bewaard';
  exception when check_violation then null;
  end;

  if not gezin_neem_mail(mail) then
    raise exception 'een mail die klaarstaat kon niet genomen worden';
  end if;
  if gezin_neem_mail(mail) then
    raise exception 'dezelfde mail werd twee keer tegelijk genomen';
  end if;
  update gezin_mail set staat = 'wacht', gestart_op = null where id = mail;
  if gezin_neem_mail(mail) then
    raise exception 'een mail die op een keuze wacht, werd gelezen';
  end if;

  insert into gezin_afzenders (adres, staat) values ('@school.be', 'toegelaten'), ('reclame@winkel.be', 'geblokkeerd');
  begin
    insert into gezin_afzenders (adres, staat) values ('geen adres', 'toegelaten');
    raise exception 'iets dat geen adres is, werd een afzender';
  exception when check_violation then null;
  end;

  -- Een bron uit een mail van buiten: een gebeurtenis mag, een voorkeur niet, privé niet.
  insert into gezin_bronnen (kanaal, afzender, tekst, vertrouwen) values ('mail', 'juf@school.be', 'Onderwerp: Zwemmen', 'van_buiten') returning id into bron;
  begin
    perform gezin_verwerk_bron(bron, true, '[]'::jsonb, current_date);
    raise exception 'een mail werd enkel voor één';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform gezin_verwerk_bron(bron, false, '[{"kaart": {"soort": "voorkeur", "titel": "Finn zwemt graag", "zekerheid": "afgeleid", "staat": "actief"}, "dingen": []}]'::jsonb, current_date);
    raise exception 'een mail van buiten werd een voorkeur';
  exception when sqlstate 'P0001' then null;
  end;
  nummers := gezin_verwerk_bron(bron, false, '[{"kaart": {"soort": "gebeurtenis", "titel": "Zwemmen met de klas", "zekerheid": "gezegd", "staat": "actief"}, "dingen": []}]'::jsonb, current_date);
  if cardinality(nummers) <> 1 then
    raise exception 'de kaart uit de mail werd niet bewaard';
  end if;
  update gezin_mail set staat = 'verwerkt', bron_id = bron where id = mail;

  -- Wie de bron wist, houdt de mail als gelezen: ze komt niet opnieuw binnen.
  delete from gezin_kaarten where bron_id = bron;
  delete from gezin_bronnen where id = bron;
  if not exists (select 1 from gezin_mail where id = mail and staat = 'verwerkt' and bron_id is null) then
    raise exception 'de mail verdween samen met haar bron';
  end if;
end;
$$;

rollback;
