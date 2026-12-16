#!/bin/sh
# Tägliche Datensicherung: die letzten BACKUP_KEEP_DAYS Tage und je Monat eine (BACKUP_KEEP_MONTHS Monate).
# Aufruf: backup.sh loop (Dienst) oder backup.sh now (sofort eine Sicherung)
set -eu
umask 077
DIR=/backups
HOUR=${BACKUP_HOUR:-3}

backup() {
  stamp=$(date +%Y-%m-%d_%H%M%S)
  if [ -n "${BACKUP_AGE_RECIPIENT:-}" ]; then
    file="$DIR/daily/teampayer-$stamp.dump.age"
  else
    file="$DIR/daily/teampayer-$stamp.dump"
    echo "WARNUNG: BACKUP_AGE_RECIPIENT ist leer, die Sicherung wird UNVERSCHLÜSSELT gespeichert."
  fi
  mkdir -p "$DIR/daily" "$DIR/monthly"
  # Erst in eine Zwischendatei, damit ein Abbruch keine halbe Sicherung hinterlässt.
  if ! pg_dump -Fc -f "$DIR/.tmp.dump"; then rm -f "$DIR/.tmp.dump"; echo "Sicherung fehlgeschlagen." >&2; return 1; fi
  if [ -n "${BACKUP_AGE_RECIPIENT:-}" ]; then
    if ! age -r "$BACKUP_AGE_RECIPIENT" -o "$file" "$DIR/.tmp.dump"; then rm -f "$DIR/.tmp.dump" "$file"; echo "Verschlüsseln fehlgeschlagen." >&2; return 1; fi
    rm -f "$DIR/.tmp.dump"
  else
    mv "$DIR/.tmp.dump" "$file"
  fi
  month=$(date +%Y-%m)
  if ! ls "$DIR/monthly/teampayer-$month"* >/dev/null 2>&1; then cp "$file" "$DIR/monthly/"; fi
  # Namen tragen das Datum, deshalb ist alphabetisch = zeitlich.
  ls -1 "$DIR/daily"/teampayer-* | sort -r | tail -n +"$(( ${BACKUP_KEEP_DAYS:-14} + 1 ))" | xargs -r rm -f
  ls -1 "$DIR/monthly"/teampayer-* | sort -r | tail -n +"$(( ${BACKUP_KEEP_MONTHS:-6} + 1 ))" | xargs -r rm -f
  echo "Sicherung erstellt: $file"
}

case "${1:-loop}" in
  now) backup ;;
  loop)
    trap 'exit 0' TERM INT
    done_day=""
    while true; do
      today=$(date +%Y-%m-%d)
      if [ "$done_day" != "$today" ] && [ "$(date +%-H)" -ge "$HOUR" ]; then
        if ls "$DIR/daily/teampayer-$today"* >/dev/null 2>&1 || backup; then done_day=$today; fi
      fi
      sleep 300 & wait $!
    done ;;
  *) echo "Aufruf: backup.sh [loop|now]" >&2; exit 2 ;;
esac
