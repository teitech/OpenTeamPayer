-- Kassenverlauf für das Diagramm: nur Tagessummen, ohne Personen und ohne Bemerkungen.
-- Für alle angemeldeten, aktiven Mitglieder lesbar (wie cash_balance).
create function public.cash_history()
returns table (day date, net numeric)
language sql stable security definer set search_path = public as $$
  select booking_date, sum(amount) from public.cash_book
  where public.my_role() is not null
  group by booking_date
  order by booking_date
$$;

revoke all on function public.cash_history() from public, anon;
grant execute on function public.cash_history() to authenticated;
