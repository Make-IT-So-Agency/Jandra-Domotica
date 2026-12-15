-- Gezin, deel 1e: Vandaag en de signalen.
--
--   gezin_signalen        wat op Vandaag van één persoon komt: een kaart die
--                         eraan komt (iets te doen, een gebeurtenis, iets dat
--                         vervalt, iets om te bekijken), of een bericht dat de
--                         afspraak wijzigde. Eén rij per persoon; wat samen
--                         gedragen wordt, staat bij allebei.
--   gezin_reacties        elke reactie op een signaal, nooit overschreven:
--                         gedaan, later, niet nodig, kan deze week niet. Dit
--                         is de leerstof voor later.
--   gezin_pauzes          een taak of het hele gezin op pauze: zolang komen er
--                         geen nieuwe signalen en zwijgen de bestaande.
--   gezin_signalen_ronde  het resultaat van de laatste ronde die signalen
--                         klaarzette, voor onderaan de pagina Vandaag.
--
-- Wie een signaal krijgt, beslist de code (lib/gezin/signalen.ts): wie de
-- kaart draagt, anders wie fase 1 van de taak draagt, anders wie het ingaf.
-- Een signaal uit iets "enkel voor mij" gaat enkel naar de eigenaar, en bij
-- het lezen wordt dat nog eens nagekeken langs gezin_kaarten_voor.
--
-- Idempotent, Row Level Security aan zonder policies. Voegt enkel iets toe.

create table if not exists gezin_signalen (
  id               uuid         primary key default gen_random_uuid(),
  -- Leeg bij een bericht over de afspraak. Een kaart wissen wist haar signalen.
  kaart_id         uuid         references gezin_kaarten (id) on delete cascade,
  voor_persoon_id  uuid         not null references gezin_personen (id) on delete cascade,
  soort            text         not null check (soort in ('te_doen', 'gebeurtenis', 'vervalt', 'ritme', 'te_bekijken', 'afspraak')),
  -- De dag waar het over gaat, en vanaf wanneer het op Vandaag staat.
  dag              date         not null,
  tonen_vanaf      date         not null,
  -- Enkel bij een bericht over de afspraak: wat er wijzigde, in een zin.
  tekst            text         not null default '' check (char_length(tekst) <= 1000),
  -- De laatste reactie. 'later' en 'kan_niet' zijn niet het einde: het komt terug op later_tot.
  reactie          text         check (reactie in ('gedaan', 'later', 'niet_nodig', 'kan_niet')),
  later_tot        date,
  gereageerd_op    timestamptz,
  -- De dag waarop het klaargezet werd, in België: daarmee telt het plafond per dag.
  klaargezet_op    date         not null default current_date,
  created_at       timestamptz  not null default now(),

  constraint gezin_signalen_kaart_of_tekst check ((kaart_id is not null) or (soort = 'afspraak' and tekst <> ''))
);

-- Eén signaal per kaart, persoon, soort en dag: twee keer klaarzetten geeft geen dubbels.
create unique index if not exists gezin_signalen_uniek on gezin_signalen (kaart_id, voor_persoon_id, soort, dag);
create index if not exists gezin_signalen_persoon on gezin_signalen (voor_persoon_id, tonen_vanaf);

create table if not exists gezin_reacties (
  id           uuid         primary key default gen_random_uuid(),
  signaal_id   uuid         not null references gezin_signalen (id) on delete cascade,
  persoon_id   uuid         not null references gezin_personen (id) on delete cascade,
  reactie      text         not null check (reactie in ('gedaan', 'later', 'niet_nodig', 'kan_niet')),
  created_at   timestamptz  not null default now()
);

create index if not exists gezin_reacties_signaal on gezin_reacties (signaal_id);

create table if not exists gezin_pauzes (
  id          uuid         primary key default gen_random_uuid(),
  -- Leeg: het hele gezin.
  taak_id     uuid         references gezin_taken (id) on delete cascade,
  -- Beide dagen tellen mee. Zonder einde loopt de pauze tot iemand ze opheft.
  van         date         not null,
  tot         date,
  door        text,
  created_at  timestamptz  not null default now(),

  constraint gezin_pauzes_periode_check check (tot is null or tot >= van)
);

create table if not exists gezin_signalen_ronde (
  id          boolean      primary key default true check (id),
  gelopen_op  timestamptz  not null,
  nieuw       integer      not null default 0,
  -- Wat boven het plafond viel en dus wacht tot de volgende ronde.
  uitgesteld  integer      not null default 0,
  fout        text
);

do $$
declare
  tabel text;
begin
  foreach tabel in array array['gezin_signalen', 'gezin_reacties', 'gezin_pauzes', 'gezin_signalen_ronde']
  loop
    execute format('alter table %I enable row level security', tabel);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
