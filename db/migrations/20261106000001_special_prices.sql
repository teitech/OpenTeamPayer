-- Optionale Sonderpreise je Zahlungsmodell und Intervall.
-- NULL = nicht gesetzt: Betrag = Monatsbeitrag × Monate (wie bisher).
alter table public.payment_models
  add column price_quarterly numeric(10,2) check (price_quarterly is null or price_quarterly >= 0),
  add column price_half_yearly numeric(10,2) check (price_half_yearly is null or price_half_yearly >= 0),
  add column price_yearly numeric(10,2) check (price_yearly is null or price_yearly >= 0);
