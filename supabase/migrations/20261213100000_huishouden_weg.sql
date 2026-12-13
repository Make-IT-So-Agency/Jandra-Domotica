-- Huishouden is geschrapt: de module, haar gegevens en de koppeling van een
-- gebruiker aan Jan of Sandra. De gebruikers zelf blijven staan, met hun rol;
-- enkel de kolom huishouden_persoon gaat weg. Herhaalbaar: alles met "if exists".

drop table if exists public.huishouden_uitleningen cascade;
drop table if exists public.huishouden_biedingen cascade;
drop table if exists public.huishouden_verdeling cascade;
drop table if exists public.huishouden_verschuivingen cascade;
drop table if exists public.huishouden_claims cascade;
drop table if exists public.huishouden_inschattingen cascade;
drop table if exists public.huishouden_tijd cascade;
drop table if exists public.huishouden_akkoorden cascade;
drop table if exists public.huishouden_rondes cascade;
drop table if exists public.huishouden_kaarten cascade;

drop index if exists public.app_users_huishouden_persoon_uniek;
alter table public.app_users drop constraint if exists app_users_huishouden_persoon_check;
alter table public.app_users drop column if exists huishouden_persoon;
