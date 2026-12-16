-- Sicherheit: Zwei-Faktor-Anmeldung (TOTP), Wiederherstellungscodes, Anmelde-Zwischenschritt, Protokoll.

-- TOTP-Geheimnis verschlüsselt (AES-256-GCM, Schlüssel aus APP_SECRET); pending = Einrichtung begonnen, noch nicht bestätigt.
alter table public.app_users
  add column totp_secret_enc text,
  add column totp_pending_enc text,
  add column totp_enabled_at timestamptz,
  add column totp_last_step bigint;

create table public.recovery_codes (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.app_users(id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.recovery_codes (user_id);

-- Zwischenschritt nach richtigem Passwort, bis der zweite Faktor eingegeben ist (5 Minuten, wenige Versuche).
create table public.login_challenges (
  id text primary key,                 -- SHA-256 des Cookie-Tokens
  user_id uuid not null references public.app_users(id) on delete cascade,
  attempts int not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Zwei-Faktor-Pflicht für Admin und Kassenwart (abschaltbar in den Einstellungen).
alter table public.app_settings add column require_staff_2fa boolean not null default true;

-- Protokoll wichtiger Aktionen (nur anhängen).
create table public.audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid,                       -- bewusst ohne Fremdschlüssel: Einträge bleiben, auch wenn ein Konto gelöscht wird
  action text not null,
  target_id uuid,
  details jsonb,
  ip text
);
create index on public.audit_log (created_at desc);
create function public.forbid_audit_change() returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'Das Protokoll ist unveränderlich.';
end $$;
create trigger audit_log_immutable before update or delete on public.audit_log
  for each row execute function public.forbid_audit_change();

alter table public.recovery_codes enable row level security;
alter table public.login_challenges enable row level security;
alter table public.audit_log enable row level security;
revoke all on public.recovery_codes, public.login_challenges, public.audit_log from anon, authenticated;
