-- Merkt sich pro Mitglied, bis zu welcher bestätigten Zahlung das Konfetti schon gezeigt wurde.
-- Bestehende Mitglieder starten mit "jetzt": alte Zahlungen lösen nichts mehr aus.
alter table public.profiles add column last_celebrated_at timestamptz not null default now();
