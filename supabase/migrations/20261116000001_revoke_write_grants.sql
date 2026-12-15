-- Härtung (Verteidigung in der Tiefe): Schreibrechte der API-Rollen auf Tabellenebene entziehen.
-- Bisher verhinderte allein RLS (keine Schreib-Policies) jede Änderung durch anon/authenticated.
-- Jetzt fehlen zusätzlich die Tabellenrechte; TRUNCATE wird von RLS ohnehin nicht abgedeckt.
-- Die App schreibt ausschließlich serverseitig mit service_role. Lesen bleibt für authenticated über die RLS-Policies möglich.
revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- Gilt auch für künftig angelegte Tabellen (angelegt durch postgres über Migrationen).
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke insert, update, delete, truncate, references, trigger on tables from authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
