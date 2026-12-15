-- Protokoll für Nachrichten an Admin/Kassenwart (ohne Nachrichtentext). Dient dem Limit pro Stunde.
-- Zugriff nur serverseitig über die Service-Role; keine Policies.
create table public.contact_log (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  topic text not null,
  to_admin boolean not null,
  to_kassenwart boolean not null,
  created_at timestamptz not null default now()
);
create index on public.contact_log (sender_id, created_at desc);
alter table public.contact_log enable row level security;
