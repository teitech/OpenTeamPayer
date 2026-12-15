-- Auszahlung: nur so viel aus der Kasse, wie dieses Mitglied netto in die Kasse gebracht hat
-- (Einzahlungen minus Gutschriften minus bisherige Auszahlungen, inklusive Stornos).
-- Guthaben aus Rechnungen hat die Kasse schon beim Gutschreiben belastet und darf nicht erneut gebucht werden.
create or replace function public.book_payout(p_member uuid, p_amount numeric, p_date date, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_guthaben numeric; v_kasse numeric; v_note text;
begin
  if p_actor = p_member then raise exception 'Eine Auszahlung an dich selbst bucht eine andere Person (Vier-Augen-Prinzip).'; end if;
  if p_amount <= 0 then raise exception 'Betrag muss positiv sein.'; end if;
  if p_note is null or length(trim(p_note)) = 0 then raise exception 'Bitte eine Bemerkung angeben.'; end if;
  perform 1 from public.profiles where id = p_member for update;
  select coalesce(-sum(amount), 0) into v_guthaben from public.member_ledger where member_id = p_member;
  if p_amount > v_guthaben then
    raise exception 'Das Guthaben des Mitglieds reicht nicht aus (vorhanden: % €).', to_char(greatest(v_guthaben, 0), 'FM999990.00');
  end if;
  select coalesce(sum(c.amount), 0) into v_kasse from public.cash_book c
    where c.member_ledger_id in (select id from public.member_ledger where member_id = p_member)
       or c.reverses_id in (select c2.id from public.cash_book c2
                            where c2.member_ledger_id in (select id from public.member_ledger where member_id = p_member));
  if p_amount > v_kasse then
    raise exception 'Aus der Kasse können für dieses Mitglied höchstens % € ausgezahlt werden (seine Einzahlungen abzüglich Gutschriften). Für Rechnungen beim Gutschreiben „sofort bar erstatten“ ankreuzen.', to_char(greatest(v_kasse, 0), 'FM999990.00');
  end if;
  v_note := 'Auszahlung: ' || trim(p_note);
  insert into public.member_ledger (member_id, type, amount, booking_date, note, created_by)
    values (p_member, 'belastung', p_amount, p_date, v_note, p_actor) returning id into v_id;
  insert into public.cash_book (kind, amount, booking_date, note, member_ledger_id, created_by)
    values ('ausgabe', -p_amount, p_date, v_note, v_id, p_actor);
  return v_id;
end $$;

-- Rechnung gutschreiben und sofort bar erstatten: Gutschrift (Kasse sinkt einmal) plus Rückzahlung auf dem Konto ohne weitere Kassenbuchung.
create function public.book_credit_refund(p_member uuid, p_amount numeric, p_date date, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_actor = p_member then raise exception 'Eine Erstattung an dich selbst bucht eine andere Person (Vier-Augen-Prinzip).'; end if;
  if p_amount <= 0 then raise exception 'Betrag muss positiv sein.'; end if;
  if p_note is null or length(trim(p_note)) = 0 then raise exception 'Bitte eine Bemerkung angeben.'; end if;
  v_id := public.book_credit(p_member, p_amount, p_date, p_note, p_actor);
  insert into public.member_ledger (member_id, type, amount, booking_date, note, created_by)
    values (p_member, 'belastung', p_amount, p_date, 'Bar erstattet: ' || trim(p_note), p_actor);
  return v_id;
end $$;

revoke all on function public.book_payout, public.book_credit_refund from public, anon, authenticated;
grant execute on function public.book_payout, public.book_credit_refund to service_role;
