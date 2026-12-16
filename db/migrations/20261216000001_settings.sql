-- Einstellungen pro Installation: schaltbare Module und Footer-Text.
alter table public.app_settings
  add column feature_events boolean not null default true,
  add column feature_ranking boolean not null default true,
  add column feature_messages boolean not null default true,
  add column feature_payout boolean not null default true,
  add column footer_text text not null default 'Open Source unter MIT-Lizenz • https://github.com/teitech/OpenTeamPayer'
    check (length(footer_text) <= 1000),
  -- Punkte gibt es für Einkäufe zu Terminen: Ranking geht nur mit Terminen.
  add constraint ranking_needs_events check (feature_events or not feature_ranking);
