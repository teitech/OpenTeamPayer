-- Vier-Augen-Prinzip auch bei Rechnungen: Niemand schreibt sich selbst etwas gut.
-- Bereits gebuchte Gutschriften bleiben unverändert.
create or replace function public.book_credit(p_member uuid, p_amount numeric, p_date date, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_actor = p_member then raise exception 'Eine Gutschrift für dich selbst bucht eine andere Person (Vier-Augen-Prinzip).'; end if;
  if p_amount <= 0 then raise exception 'Betrag muss positiv sein.'; end if;
  insert into public.member_ledger (member_id, type, amount, booking_date, note, created_by)
    values (p_member, 'gutschrift', -p_amount, p_date, p_note, p_actor) returning id into v_id;
  return v_id;
end $$;
