-- Gast-Modell und Fälligkeit „sporadisch“ werden nicht mehr benötigt.
-- Gäste werden künftig als Kassenbuchung (Einnahme mit Bemerkung) erfasst.
-- Der Enum-Wert 'sporadisch' bleibt bestehen (Postgres kann Enum-Werte nicht entfernen), wird aber nicht mehr angeboten.
delete from public.payment_models m
 where m.is_guest
   and not exists (select 1 from public.profiles p where p.payment_model_id = m.id);
