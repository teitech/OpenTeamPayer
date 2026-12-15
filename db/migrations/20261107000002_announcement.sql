-- Eine aktive Bekanntmachung für alle Mitglieder (Singleton-Zeile). Lesen: alle angemeldeten Nutzer; Schreiben nur serverseitig (Service-Role).
create table public.announcement (
  id boolean primary key default true check (id),
  title text check (title is null or char_length(title) <= 100),
  body text not null check (char_length(body) between 1 and 2000),
  expires_on date,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);
create index on public.announcement (updated_by);
alter table public.announcement enable row level security;
create policy announcement_read on public.announcement for select to authenticated using (true);
