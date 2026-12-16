-- Bundesland für den Feiertagshinweis bei Terminen.
alter table public.app_settings
  add column holiday_region text not null default 'NI'
    check (holiday_region in ('BW','BY','BE','BB','HB','HH','HE','MV','NI','NW','RP','SL','SN','ST','SH','TH'));
