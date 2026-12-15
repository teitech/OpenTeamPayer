-- Kaffeetassen-Ranking: Punkte fürs Einkaufen (nach Bestätigung), Belohnungstext je Jahr, festgehaltene Gewinner.
-- Zugriff nur serverseitig über die Service-Role; keine Policies.

create table public.shopping_points (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  season int not null,
  points smallint not null check (points between -50 and 50 and points <> 0),
  kind text not null check (kind in ('einkauf', 'korrektur')),
  event_id uuid,
  event_title text,
  event_date date,
  note text check (note is null or char_length(note) <= 200),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index shopping_points_once on public.shopping_points (event_id, member_id) where kind = 'einkauf' and event_id is not null;
create index on public.shopping_points (member_id, season);
create index on public.shopping_points (created_by);
alter table public.shopping_points enable row level security;

create table public.ranking_reward (
  season int primary key,
  reward text not null check (char_length(reward) between 1 and 300),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index on public.ranking_reward (updated_by);
alter table public.ranking_reward enable row level security;

create table public.ranking_winners (
  id uuid primary key default gen_random_uuid(),
  season int not null,
  place smallint not null,
  member_name text not null,
  points int not null,
  created_at timestamptz not null default now()
);
create index on public.ranking_winners (season);
alter table public.ranking_winners enable row level security;
