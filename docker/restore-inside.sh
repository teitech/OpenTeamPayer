#!/bin/sh
# Läuft im Backup-Container (Aufruf über scripts/restore.sh): leert die Datenbank und spielt die Sicherung ein.
set -eu
umask 077
file=$1
dump=/tmp/restore.dump
trap 'rm -f "$dump"' EXIT
case "$file" in
  *.age)
    # Schlüssel kommt über die Standardeingabe.
    age -d -i - -o "$dump" "$file" || { echo "Entschlüsseln fehlgeschlagen: richtige Schlüsseldatei angegeben?" >&2; exit 2; } ;;
  *) cp "$file" "$dump" ;;
esac
pg_restore -l "$dump" >/dev/null # bricht ab, bevor etwas gelöscht wird, wenn die Datei unbrauchbar ist

# Rollen gehören nicht in die Sicherung (sie gelten für den ganzen Server).
psql -q -v ON_ERROR_STOP=1 -d postgres <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
SQL
dropdb --force "$PGDATABASE" --maintenance-db=postgres
createdb "$PGDATABASE" --maintenance-db=postgres
pg_restore --exit-on-error --single-transaction -d "$PGDATABASE" "$dump"
echo "Wiederherstellung abgeschlossen."
