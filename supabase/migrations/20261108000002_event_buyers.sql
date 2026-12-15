-- Einkäufer/Verantwortliche je Termin (freiwillige Eintragung). Zugriff nur serverseitig; keine Policies.
create table public.event_buyers (
  event_id uuid not null references public.events(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  comment text check (comment is null or char_length(comment) <= 140),
  created_at timestamptz not null default now(),
  primary key (event_id, member_id)
);
create index on public.event_buyers (member_id);
alter table public.event_buyers enable row level security;
