-- Auszahlung an ein Mitglied: Belastung auf dem Mitgliedskonto und Ausgabe im Kassenbuch in einem Schritt.
-- Das Storno läuft über reverse_ledger und nimmt beide Buchungen gemeinsam zurück.
create function public.book_payout(p_member uuid, p_amount numeric, p_date date, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_guthaben numeric; v_note text;
begin
  if p_actor = p_member then raise exception 'Eine Auszahlung an dich selbst bucht eine andere Person (Vier-Augen-Prinzip).'; end if;
  if p_amount <= 0 then raise exception 'Betrag muss positiv sein.'; end if;
  if p_note is null or length(trim(p_note)) = 0 then raise exception 'Bitte eine Bemerkung angeben.'; end if;
  perform 1 from public.profiles where id = p_member for update; -- parallele Auszahlungen nacheinander prüfen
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

revoke all on function public.book_payout from public, anon, authenticated;
grant execute on function public.book_payout to service_role;
