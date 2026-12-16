-- Fix: CASE-Ausdruck lieferte text statt cash_kind (Kassenbuch-Buchungen schlugen fehl)
create or replace function public.book_cash(p_amount numeric, p_date date, p_note text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_amount = 0 then raise exception 'Betrag darf nicht 0 sein.'; end if;
  insert into public.cash_book (kind, amount, booking_date, note, created_by)
    values ((case when p_amount < 0 then 'ausgabe' else 'sonstige' end)::public.cash_kind, p_amount, p_date, p_note, p_actor)
    returning id into v_id;
  return v_id;
end $$;
