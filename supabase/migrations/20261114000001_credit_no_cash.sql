-- Rechnung gutschreiben ändert nur noch das Mitgliedskonto, nicht den Kassenstand.
-- Grund: Das Mitglied hat die Rechnung aus eigener Tasche bezahlt, aus der Kasse ist kein Bargeld geflossen.
-- Der Kassenstand zeigt damit immer das Bargeld in der Kasse. Bargeld verlässt die Kasse erst bei
-- Auszahlung, Vorschuss oder „sofort bar erstatten“. Bereits gebuchte Gutschriften bleiben unverändert.

create or replace function public.book_credit(p_member uuid, p_amount numeric, p_date date, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_amount <= 0 then raise exception 'Betrag muss positiv sein.'; end if;
  insert into public.member_ledger (member_id, type, amount, booking_date, note, created_by)
    values (p_member, 'gutschrift', -p_amount, p_date, p_note, p_actor) returning id into v_id;
  return v_id;
end $$;

-- Rechnung gutschreiben und sofort bar erstatten: Gutschrift, Rückzahlung auf dem Konto und eine Ausgabe der Kasse (einmal).
create or replace function public.book_credit_refund(p_member uuid, p_amount numeric, p_date date, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_actor = p_member then raise exception 'Eine Erstattung an dich selbst bucht eine andere Person (Vier-Augen-Prinzip).'; end if;
  if p_amount <= 0 then raise exception 'Betrag muss positiv sein.'; end if;
  if p_note is null or length(trim(p_note)) = 0 then raise exception 'Bitte eine Bemerkung angeben.'; end if;
  v_id := public.book_credit(p_member, p_amount, p_date, p_note, p_actor);
  insert into public.cash_book (kind, amount, booking_date, note, member_ledger_id, created_by)
    values ('ausgabe', -p_amount, p_date, p_note, v_id, p_actor);
  insert into public.member_ledger (member_id, type, amount, booking_date, note, created_by)
    values (p_member, 'belastung', p_amount, p_date, 'Bar erstattet: ' || trim(p_note), p_actor);
  return v_id;
end $$;

-- Auszahlung: nur das Guthaben des Mitglieds zählt (die frühere Kassen-Obergrenze entfällt, weil Gutschriften die Kasse nicht mehr berühren).
create or replace function public.book_payout(p_member uuid, p_amount numeric, p_date date, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_guthaben numeric; v_note text;
begin
  if p_actor = p_member then raise exception 'Eine Auszahlung an dich selbst bucht eine andere Person (Vier-Augen-Prinzip).'; end if;
  if p_amount <= 0 then raise exception 'Betrag muss positiv sein.'; end if;
  if p_note is null or length(trim(p_note)) = 0 then raise exception 'Bitte eine Bemerkung angeben.'; end if;
  perform 1 from public.profiles where id = p_member for update;
  select coalesce(-sum(amount), 0) into v_guthaben from public.member_ledger where member_id = p_member;
  if p_amount > v_guthaben then
    raise exception 'Das Guthaben des Mitglieds reicht nicht aus (vorhanden: % €).', to_char(greatest(v_guthaben, 0), 'FM999990.00');
  end if;
  v_note := 'Auszahlung: ' || trim(p_note);
  insert into public.member_ledger (member_id, type, amount, booking_date, note, created_by)
    values (p_member, 'belastung', p_amount, p_date, v_note, p_actor) returning id into v_id;
  insert into public.cash_book (kind, amount, booking_date, note, member_ledger_id, created_by)
    values ('ausgabe', -p_amount, p_date, v_note, v_id, p_actor);
  return v_id;
end $$;

-- Ausgabenliste: zeigt weiter auch Rechnungen, die nur dem Mitgliedskonto gutgeschrieben wurden (ohne Kassenbuchung), ohne Personen.
create or replace function public.expense_list()
returns table (booking_date date, amount numeric, note text)
language sql stable security definer set search_path = public as $$
  select x.booking_date, x.amount, x.note from (
    select c.booking_date, c.amount, c.note, c.created_at from public.cash_book c
    where c.kind = 'ausgabe'
      and not exists (select 1 from public.cash_book s where s.reverses_id = c.id)
      and c.reverses_id is null
    union all
    select l.booking_date, l.amount, l.note, l.created_at from public.member_ledger l
    where l.type = 'gutschrift'
      and not exists (select 1 from public.cash_book c where c.member_ledger_id = l.id)
      and not exists (select 1 from public.member_ledger s where s.reverses_id = l.id)
  ) x
  where public.my_role() is not null
  order by x.booking_date desc, x.created_at desc
$$;

revoke all on function public.book_credit, public.book_credit_refund, public.book_payout from public, anon, authenticated;
grant execute on function public.book_credit, public.book_credit_refund, public.book_payout to service_role;
revoke all on function public.expense_list() from public, anon;
grant execute on function public.expense_list() to authenticated;
