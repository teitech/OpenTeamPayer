#!/bin/sh
# Spielt eine Sicherung zurück. ACHTUNG: Die aktuelle Datenbank wird dabei ersetzt.
# Aufruf (im Projektordner): scripts/restore.sh backups/daily/<datei> [age-Schlüsseldatei]
set -eu
[ $# -ge 1 ] || { echo "Aufruf: scripts/restore.sh backups/daily/<datei> [schluessel.txt]" >&2; exit 2; }
file=$1
[ -f "$file" ] || { echo "Datei nicht gefunden: $file" >&2; exit 2; }
case "$file" in backups/*) ;; *) echo "Die Datei muss unter backups/ liegen." >&2; exit 2 ;; esac
key=/dev/null
if [ $# -ge 2 ]; then
  [ -r "$2" ] || { echo "Schlüsseldatei nicht lesbar: $2" >&2; exit 2; }
  key=$2
fi
printf 'Die aktuelle Datenbank wird durch %s ersetzt. Weiter? (ja/nein) ' "$file"
read -r answer
[ "$answer" = "ja" ] || { echo "Abgebrochen."; exit 1; }

export COMPOSE_FILE=compose.yml:compose.backup.yml
docker compose stop app cron backup
# Auch wenn etwas schiefgeht, laufen die Dienste danach wieder.
trap 'docker compose up -d' EXIT
# Der Schlüssel wird nur durchgereicht, nie in den Container kopiert oder eingehängt.
docker compose run --rm -T backup restore-inside.sh "/$file" < "$key"
