-- Grund für ausgefallene Termine (z. B. Feiertag, Urlaub, Kein Einkäufer)
alter table public.events add column cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 150);
