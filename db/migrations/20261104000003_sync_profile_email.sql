-- E-Mail-Änderung (nach Bestätigung durch den Nutzer) in das Profil übernehmen
create function public.sync_profile_email() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = new.email where id = new.id and email is distinct from new.email;
  return new;
end $$;
revoke all on function public.sync_profile_email() from public, anon, authenticated;
create trigger on_auth_user_email_change after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.sync_profile_email();
