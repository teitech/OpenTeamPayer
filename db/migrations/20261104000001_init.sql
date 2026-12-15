-- TeamPayer: Grundschema (Konten-Ledger, Kassenbuch, Rollen, RLS)
-- Vorzeichen im Mitgliedskonto: positiv = Forderung an das Mitglied (offen), negativ = Zahlung/Gutschrift.

create type public.user_role as enum ('admin', 'kassenwart', 'mitglied');
create type public.gender as enum ('m', 'w', 'd');
create type public.schedule as enum ('pausiert', 'sporadisch', 'monatlich', 'vierteljaehrlich', 'halbjaehrlich', 'jaehrlich');
create type public.ledger_type as enum ('forderung', 'zahlung', 'gutschrift', 'belastung', 'storno');
create type public.cash_kind as enum ('einzahlung', 'ausgabe', 'sonstige');

create table public.app_settings (
  id boolean primary key default true check (id),
  grace_days int not null default 7 check (grace_days >= 0)
);
insert into public.app_settings default values;

create table public.payment_models (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  monthly_amount numeric(10,2) not null default 0 check (monthly_amount >= 0),
  is_guest boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  first_name text not null,
  last_name text not null,
  email text not null,
  gender public.gender not null,
  role public.user_role not null default 'mitglied',
  payment_model_id uuid not null references public.payment_models(id),
  schedule public.schedule not null default 'pausiert',
  next_due_date date,
  must_change_password boolean not null default true,
  temp_password_expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.profiles (role);
create index on public.profiles (payment_model_id);

-- Mitgliedskonto (append-only)
create table public.member_ledger (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id),
  type public.ledger_type not null,
  amount numeric(10,2) not null check (amount <> 0),
  booking_date date not null default current_date,
  due_date date,
  note text,
  confirmed_by uuid references public.profiles(id),
  confirmed_at timestamptz,
  reverses_id uuid references public.member_ledger(id),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (type <> 'storno' or (reverses_id is not null and note is not null and length(trim(note)) > 0)),
  check (type <> 'zahlung' or (confirmed_by is not null and confirmed_at is not null))
);
create index on public.member_ledger (member_id, booking_date);
create index on public.member_ledger (confirmed_by);
create index on public.member_ledger (created_by);
create unique index member_ledger_one_storno on public.member_ledger (reverses_id) where type = 'storno';
-- Idempotenz für den täglichen Cron: pro Mitglied und Fälligkeitstag nur eine automatische Forderung
create unique index member_ledger_one_due on public.member_ledger (member_id, due_date) where type = 'forderung';

-- Kassenbuch (append-only); positiv = Einnahme, negativ = Ausgabe
create table public.cash_book (
  id uuid primary key default gen_random_uuid(),
  kind public.cash_kind not null,
  amount numeric(10,2) not null check (amount <> 0),
  booking_date date not null default current_date,
  note text not null check (length(trim(note)) > 0),
  member_ledger_id uuid references public.member_ledger(id),
  reverses_id uuid references public.cash_book(id),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.cash_book (booking_date);
create index on public.cash_book (member_ledger_id);
create index on public.cash_book (reverses_id);
create index on public.cash_book (created_by);

-- Unveränderlichkeit
create function public.forbid_change() returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'Buchungen sind unveränderlich – bitte stornieren.';
end $$;
create trigger member_ledger_immutable before update or delete on public.member_ledger
  for each row execute function public.forbid_change();
create trigger cash_book_immutable before update or delete on public.cash_book
  for each row execute function public.forbid_change();

-- Hilfsfunktionen für Rechte
create function public.my_role() returns public.user_role
  language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;
create function public.is_staff() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin', 'kassenwart'), false)
$$;

-- Mindestens ein aktiver Admin muss bleiben
create function public.keep_one_admin() returns trigger language plpgsql set search_path = public as $$
begin
  if (old.role = 'admin' and old.active) and
     (tg_op = 'DELETE' or new.role <> 'admin' or not new.active) and
     not exists (select 1 from public.profiles where role = 'admin' and active and id <> old.id) then
    raise exception 'Es muss mindestens ein aktiver Admin existieren.';
  end if;
  return coalesce(new, old);
end $$;
create trigger profiles_keep_admin before update or delete on public.profiles
  for each row execute function public.keep_one_admin();

-- RLS
alter table public.app_settings enable row level security;
alter table public.payment_models enable row level security;
alter table public.profiles enable row level security;
alter table public.member_ledger enable row level security;
alter table public.cash_book enable row level security;

create policy settings_read on public.app_settings for select to authenticated using (true);
create policy models_read on public.payment_models for select to authenticated using (true);
create policy profiles_self_or_staff on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_staff());
create policy ledger_self_or_staff on public.member_ledger for select to authenticated
  using (member_id = (select auth.uid()) or public.is_staff());
create policy cash_staff on public.cash_book for select to authenticated using (public.is_staff());
-- Schreibzugriffe laufen ausschließlich serverseitig (Service-Role) bzw. über die RPCs unten.

-- Sichtbarkeit für alle Mitglieder: Liste ohne Beträge, nur Verzug-Flag
create function public.team_list()
returns table (id uuid, first_name text, last_name text, email text, role public.user_role, gender public.gender, in_verzug boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.first_name, p.last_name, p.email, p.role, p.gender,
    coalesce((
      select sum(l.amount) from public.member_ledger l where l.member_id = p.id
    ), 0) > coalesce((
      select sum(f.amount) from public.member_ledger f
      where f.member_id = p.id and f.type = 'forderung'
        and f.due_date >= current_date - (select grace_days from public.app_settings)
        and not exists (select 1 from public.member_ledger s where s.reverses_id = f.id)
    ), 0) as in_verzug
  from public.profiles p
  where p.active and public.my_role() is not null
  order by p.last_name, p.first_name
$$;

-- Gesamtsaldo (Kassenbuch) für alle angemeldeten Mitglieder
create function public.cash_balance() returns numeric
  language sql stable security definer set search_path = public as $$
  select case when public.my_role() is null then null
    else coalesce((select sum(amount) from public.cash_book), 0) end
$$;

-- Ausgabenliste ohne Personen
create function public.expense_list()
returns table (booking_date date, amount numeric, note text)
language sql stable security definer set search_path = public as $$
  select booking_date, amount, note from public.cash_book
  where kind = 'ausgabe' and public.my_role() is not null
    and not exists (select 1 from public.cash_book s where s.reverses_id = cash_book.id)
    and reverses_id is null
  order by booking_date desc, created_at desc
$$;

revoke all on function public.team_list(), public.cash_balance(), public.expense_list() from public, anon;
grant execute on function public.team_list(), public.cash_balance(), public.expense_list() to authenticated;
revoke all on function public.my_role(), public.is_staff() from public, anon;
grant execute on function public.my_role(), public.is_staff() to authenticated;

-- Atomare Buchungen (nur Service-Role ruft diese auf; Rechtsprüfung inkl. Vier-Augen in der App und hier)
create function public.confirm_payment(p_member uuid, p_amount numeric, p_date date, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_actor = p_member then raise exception 'Eigene Zahlungen darf man nicht selbst bestätigen.'; end if;
  if p_amount <= 0 then raise exception 'Betrag muss positiv sein.'; end if;
  insert into public.member_ledger (member_id, type, amount, booking_date, note, confirmed_by, confirmed_at, created_by)
    values (p_member, 'zahlung', -p_amount, p_date, p_note, p_actor, now(), p_actor) returning id into v_id;
  insert into public.cash_book (kind, amount, booking_date, note, member_ledger_id, created_by)
    values ('einzahlung', p_amount, p_date, coalesce(nullif(trim(p_note), ''), 'Zahlungseingang'), v_id, p_actor);
  return v_id;
end $$;

create function public.book_credit(p_member uuid, p_amount numeric, p_date date, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_amount <= 0 then raise exception 'Betrag muss positiv sein.'; end if;
  insert into public.member_ledger (member_id, type, amount, booking_date, note, created_by)
    values (p_member, 'gutschrift', -p_amount, p_date, p_note, p_actor) returning id into v_id;
  insert into public.cash_book (kind, amount, booking_date, note, member_ledger_id, created_by)
    values ('ausgabe', -p_amount, p_date, p_note, v_id, p_actor);
  return v_id;
end $$;

create function public.book_charge(p_member uuid, p_amount numeric, p_date date, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_amount <= 0 then raise exception 'Betrag muss positiv sein.'; end if;
  insert into public.member_ledger (member_id, type, amount, booking_date, note, created_by)
    values (p_member, 'belastung', p_amount, p_date, p_note, p_actor) returning id into v_id;
  return v_id;
end $$;

create function public.reverse_ledger(p_id uuid, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare o public.member_ledger; v_id uuid; c public.cash_book;
begin
  select * into o from public.member_ledger where id = p_id;
  if not found or o.type = 'storno' then raise exception 'Buchung nicht stornierbar.'; end if;
  insert into public.member_ledger (member_id, type, amount, booking_date, note, reverses_id, created_by)
    values (o.member_id, 'storno', -o.amount, current_date, p_note, o.id, p_actor) returning id into v_id;
  for c in select * from public.cash_book where member_ledger_id = o.id loop
    insert into public.cash_book (kind, amount, booking_date, note, reverses_id, created_by)
      values (c.kind, -c.amount, current_date, 'Storno: ' || p_note, c.id, p_actor);
  end loop;
  return v_id;
end $$;

create function public.book_cash(p_amount numeric, p_date date, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into public.cash_book (kind, amount, booking_date, note, created_by)
    values (case when p_amount < 0 then 'ausgabe' else 'sonstige' end, p_amount, p_date, p_note, p_actor)
    returning id into v_id;
  return v_id;
end $$;

revoke all on function public.confirm_payment, public.book_credit, public.book_charge, public.reverse_ledger, public.book_cash from public, anon, authenticated;
grant execute on function public.confirm_payment, public.book_credit, public.book_charge, public.reverse_ledger, public.book_cash to service_role;

-- Seed: Zahlungsmodelle
insert into public.payment_models (name, monthly_amount, is_guest) values
  ('Meister', 25, false), ('Azubi', 20, false), ('Praktikant', 10, false), ('Gast', 0, true);
