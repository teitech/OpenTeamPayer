-- Eigene Anmeldung statt Supabase Auth: Konten, Sitzungen, Passwort-Links, Anmeldeversuche.
create table public.app_users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text,
  banned_until timestamptz,
  password_changed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index app_users_email_key on public.app_users (lower(email));

-- Bestehende Konten (Supabase-Installation) übernehmen; auf einem frischen Postgres ist auth.users leer.
insert into public.app_users (id, email)
  select id, coalesce(email, id::text || '@invalid') from auth.users
  on conflict do nothing;

alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles add constraint profiles_id_fkey foreign key (id) references public.app_users(id) on delete restrict;

-- E-Mail-Änderungen schreibt die App jetzt selbst in app_users und profiles.
drop trigger if exists on_auth_user_email_change on auth.users;
drop function if exists public.sync_profile_email();

create table public.sessions (
  id text primary key,                 -- SHA-256 des Cookie-Tokens, nie das Token selbst
  user_id uuid not null references public.app_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  user_agent text,
  ip text
);
create index on public.sessions (user_id);
create index on public.sessions (expires_at);

-- Einmal-Links per Mail: Passwort zurücksetzen (purpose 'reset') und neue E-Mail bestätigen ('email').
create table public.password_resets (
  token_hash text primary key,
  user_id uuid not null references public.app_users(id) on delete cascade,
  purpose text not null default 'reset' check (purpose in ('reset', 'email')),
  new_email text,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.password_resets (user_id);

create table public.login_attempts (
  id bigint generated always as identity primary key,
  email text,
  ip text,
  success boolean not null,
  created_at timestamptz not null default now()
);
create index on public.login_attempts (email, created_at);
create index on public.login_attempts (ip, created_at);

alter table public.app_users enable row level security;
alter table public.sessions enable row level security;
alter table public.password_resets enable row level security;
alter table public.login_attempts enable row level security;

-- Rechte wie bisher auf Supabase: "authenticated" (Sicht eines Mitglieds) darf nur lesen, was RLS freigibt;
-- die Anmeldetabellen sind für diese Rolle ganz gesperrt.
grant select on all tables in schema public to authenticated;
revoke all on public.app_users, public.sessions, public.password_resets, public.login_attempts from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant select on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
