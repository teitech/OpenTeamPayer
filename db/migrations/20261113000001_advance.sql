-- Vorschuss / Leihe: Auszahlung über das Guthaben hinaus (Konto im Minus, Kasse sinkt sofort).
-- Mit Rückzahlungsdatum (due_date): bis dahin plus Karenz gilt das Mitglied nicht als in Verzug.
create function public.book_advance(p_member uuid, p_amount numeric, p_date date, p_note text, p_due date, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_note text;
begin
  if p_actor = p_member then raise exception 'Ein Vorschuss an dich selbst bucht eine andere Person (Vier-Augen-Prinzip).'; end if;
  if p_amount <= 0 then raise exception 'Betrag muss positiv sein.'; end if;
  if p_amount > 100 then raise exception 'Ein Vorschuss ist auf höchstens 100 € begrenzt.'; end if;
  if p_note is null or length(trim(p_note)) = 0 then raise exception 'Bitte eine Bemerkung angeben.'; end if;
  if p_due is null or p_due < p_date then raise exception 'Bitte ein Rückzahlungsdatum angeben (nicht vor dem Auszahlungsdatum).'; end if;
  perform 1 from public.profiles where id = p_member for update;
  v_note := 'Vorschuss: ' || trim(p_note);
  insert into public.member_ledger (member_id, type, amount, booking_date, due_date, note, created_by)
    values (p_member, 'belastung', p_amount, p_date, p_due, v_note, p_actor) returning id into v_id;
  insert into public.cash_book (kind, amount, booking_date, note, member_ledger_id, created_by)
    values ('ausgabe', -p_amount, p_date, v_note, v_id, p_actor);
  return v_id;
end $$;

revoke all on function public.book_advance from public, anon, authenticated;
grant execute on function public.book_advance to service_role;

-- Verzug-Anzeige für alle: Belastungen mit Rückzahlungsdatum (Vorschuss) zählen wie Forderungen innerhalb der Karenz.
create or replace function public.team_list()
returns table (id uuid, first_name text, last_name text, email text, role public.user_role, gender public.gender, in_verzug boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.first_name, p.last_name, p.email, p.role, p.gender,
    coalesce((
      select sum(l.amount) from public.member_ledger l where l.member_id = p.id
    ), 0) > coalesce((
      select sum(f.amount) from public.member_ledger f
      where f.member_id = p.id and f.type in ('forderung', 'belastung') and f.due_date is not null
        and f.due_date >= current_date - (select grace_days from public.app_settings)
        and not exists (select 1 from public.member_ledger s where s.reverses_id = f.id)
    ), 0) as in_verzug
  from public.profiles p
  where p.active and public.my_role() is not null
  order by p.last_name, p.first_name
$$;
