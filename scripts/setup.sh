#!/bin/sh
# Legt .env mit zufälligen Geheimnissen an. Vorhandene .env wird nie überschrieben.
set -eu
cd "$(dirname "$0")/.."
[ ! -e .env ] || { echo ".env gibt es schon, nichts geändert."; exit 1; }
random() { od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; }
umask 077
sed -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(random)/" \
    -e "s/^APP_SECRET=.*/APP_SECRET=$(random)/" \
    -e "s/^CRON_SECRET=.*/CRON_SECRET=$(random)/" \
    -e "s/^BACKUP_UID=.*/BACKUP_UID=$(id -u)/" \
    -e "s/^BACKUP_GID=.*/BACKUP_GID=$(id -g)/" \
    .env.docker.example > .env
mkdir -p backups
echo ".env angelegt. Jetzt APP_URL, APP_BIND, SMTP_* und MAIL_FROM eintragen."
echo "Wichtig: .env (vor allem APP_SECRET) zusätzlich an einem sicheren Ort aufbewahren."
