-- Termine mit Anmeldung (z. B. Frühstück). Zugriff nur serverseitig über die Service-Role; keine Policies.

create table public.event_series (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  weekday smallint not null check (weekday between 0 and 6),  -- 0 = Sonntag
  event_time time not null default '09:00',
  note text check (note is null or char_length(note) <= 300),
  deadline_hours smallint check (deadline_hours is null or deadline_hours between 0 and 168),
  active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.event_series (created_by);
alter table public.event_series enable row level security;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  series_id uuid references public.event_series(id) on delete set null,
  title text not null check (char_length(title) between 1 and 80),
  event_date date not null,
  event_time time not null default '09:00',
  note text check (note is null or char_length(note) <= 300),
  deadline_hours smallint check (deadline_hours is null or deadline_hours between 0 and 168),
  cancelled boolean not null default false,
  final_yes int,
  final_no int,
  final_portions int,
  archived_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index events_series_date on public.events (series_id, event_date) where series_id is not null;
create index on public.events (event_date);
create index on public.events (created_by);
alter table public.events enable row level security;

create table public.event_responses (
  event_id uuid not null references public.events(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('ja', 'nein')),
  portions smallint not null default 0 check (portions between 0 and 5),
  comment text check (comment is null or char_length(comment) <= 140),
  updated_at timestamptz not null default now(),
  primary key (event_id, member_id)
);
create index on public.event_responses (member_id);
alter table public.event_responses enable row level security;

create table public.event_reminders (
  event_id uuid not null references public.events(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, member_id)
);
create index on public.event_reminders (member_id);
alter table public.event_reminders enable row level security;

alter table public.profiles add column event_reminders boolean not null default true;
