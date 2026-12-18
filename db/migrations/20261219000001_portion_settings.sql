-- Portionen bei Terminen: ein-/ausschaltbar, Bezeichnung, Vorauswahl und Höchstzahl pro Installation.
alter table public.app_settings
  add column portions_enabled boolean not null default true,
  add column portion_singular text not null default 'Brötchen' check (char_length(portion_singular) between 1 and 30),
  add column portion_plural text not null default 'Brötchen' check (char_length(portion_plural) between 1 and 30),
  add column portion_default smallint not null default 2 check (portion_default between 1 and 5),
  add column portion_max smallint not null default 5 check (portion_max between 1 and 5),
  add constraint portion_default_le_max check (portion_default <= portion_max);
