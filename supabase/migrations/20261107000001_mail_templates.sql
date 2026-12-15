-- Mail-Vorlagen (von Admin/Kassenwart pflegbar) und Versandprotokoll.
-- Zugriff nur serverseitig über die Service-Role; keine Policies.

create table public.mail_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  subject text not null check (char_length(subject) between 1 and 150),
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index mail_templates_name_key on public.mail_templates (lower(name));
alter table public.mail_templates enable row level security;

create table public.mail_log (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id),
  template_name text not null,
  subject text not null,
  sent_by uuid references public.profiles(id),
  sent_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index on public.mail_log (member_id, created_at desc);
create index on public.mail_log (sent_by);
alter table public.mail_log enable row level security;

insert into public.mail_templates (name, subject, body) values
  ('Zahlungserinnerung',
   'TeamPayer: Zahlung fällig',
   E'{Anrede}\n\ndeine Einzahlung in die Teamkasse ist fällig. Aktuell offen auf deinem Konto: {Offener Betrag}.\nBitte zahle bar an die Kassenwartung.\n\nDanke und viele Grüße\n{Absender}');
