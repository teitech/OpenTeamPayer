-- Fälligkeits-Tag (für monatsende-sichere Berechnung) und Benachrichtigungs-Protokoll (Idempotenz des Crons)
alter table public.profiles add column due_day smallint check (due_day between 1 and 31);

create type public.notification_kind as enum ('due', 'reminder', 'staff_summary');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  kind public.notification_kind not null,
  member_id uuid references public.profiles(id),
  ledger_id uuid references public.member_ledger(id),
  sent_on date not null default current_date,
  created_at timestamptz not null default now()
);
create unique index notifications_due_once on public.notifications (ledger_id, kind) where kind = 'due';
create unique index notifications_member_day on public.notifications (member_id, kind, sent_on) where kind = 'reminder';
create unique index notifications_summary_day on public.notifications (kind, sent_on) where kind = 'staff_summary';
create index on public.notifications (member_id);
create index on public.notifications (ledger_id);

alter table public.notifications enable row level security;
-- keine Policies: nur Service-Role (Cron) greift zu
