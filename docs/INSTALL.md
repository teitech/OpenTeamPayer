# TeamPayer im Homelab installieren

Gebraucht wird ein Server oder NAS mit Docker und Docker Compose (64 Bit, ab 2 GB RAM), eine eigene Domain oder DynDNS-Adresse und ein E-Mail-Postfach zum Versenden.

Nach außen offen ist nur der Reverse Proxy (Caddy). Datenbank und App sind ausschließlich im internen Docker-Netz erreichbar.

## 1. Adresse und Router
1. Eine Domain bzw. Subdomain auf deine öffentliche IP zeigen lassen. Bei wechselnder IP: DynDNS (z. B. MyFRITZ) und einen CNAME-Eintrag darauf.
2. Im Router die Ports **80 und 443** auf den Server weiterleiten. Port 80 braucht Let's Encrypt für das Zertifikat.
3. Wenn dein Router das kann: den Server in ein eigenes Netz (VLAN oder Gastnetz) stellen.

Sind 80/443 auf dem Gerät schon belegt (bei manchen NAS), siehe [Eigener Reverse Proxy](#eigener-reverse-proxy).

## 2. Installieren
```bash
git clone https://github.com/teitech/OpenTeamPayer.git teampayer
```
```bash
cd teampayer
```
```bash
scripts/setup.sh
```
Das legt `.env` mit zufälligen Geheimnissen an. Darin eintragen:

| Eintrag | Bedeutung |
|---|---|
| `DOMAIN` | Adresse ohne `https://` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Mailversand (Port 587 oder 465) |
| `MAIL_FROM` | Absender, z. B. `"TeamPayer <teamkasse@deine-domain.de>"` |

**`.env` zusätzlich sicher aufbewahren** (z. B. im Passwort-Manager). Ohne `APP_SECRET` funktionieren die Zwei-Faktor-Anmeldungen nach einer Wiederherstellung nicht mehr. Er darf nie geändert werden. Er ist nicht Teil der Datensicherung.

```bash
docker compose up -d --build
```
Beim ersten Start wird das Image gebaut und die Datenbank eingerichtet. Kontrolle mit `docker compose ps`.

## 3. Ersten Admin anlegen
```bash
docker compose run --rm tools node scripts/bootstrap-admin.mjs <email> <vorname> <nachname> <m|w|d>
```
Das vorläufige Passwort kommt per Mail (mit `--ausgeben` stattdessen im Terminal). Beim ersten Anmelden legst du ein eigenes Passwort fest und richtest die Zwei-Faktor-Anmeldung ein. Die Wiederherstellungscodes gut aufbewahren.

Danach unter **Einstellungen**: Module, Bundesland, Kulanztage und Footer-Text.

## 4. Datensicherung
Der Dienst `backup` sichert täglich (Uhrzeit `BACKUP_HOUR`) nach `backups/`: die letzten 14 Tage und je eine pro Monat für 6 Monate.

**Verschlüsseln (empfohlen).** Schlüsselpaar auf deinem eigenen Rechner erzeugen (`age-keygen -o teampayer-schluessel.txt`, Programm: [age](https://github.com/FiloSottile/age)). Den angezeigten öffentlichen Schlüssel (`age1…`) als `BACKUP_AGE_RECIPIENT` in `.env` eintragen, dann `docker compose up -d`. Die Schlüsseldatei bleibt bei dir, **nicht** auf dem Server. Ohne sie sind die Sicherungen nicht mehr lesbar.

Sofort sichern:
```bash
docker compose exec backup backup.sh now
```
Die Sicherungen enthalten personenbezogene Daten. Kopiere den Ordner `backups/` zusätzlich auf ein zweites Gerät.

### Wiederherstellen
```bash
scripts/restore.sh backups/daily/<datei> teampayer-schluessel.txt
```
(Ohne Verschlüsselung ohne Schlüsseldatei.) Die aktuelle Datenbank wird dabei ersetzt. Auf einem neuen Server: zuerst Schritt 2 mit der **alten** `.env`, dann die Sicherung nach `backups/daily/` kopieren und wiederherstellen. Probiere das einmal aus, bevor du es brauchst.

## 5. Aktualisieren
```bash
git pull
```
```bash
docker compose up -d --build
```
Neue Datenbank-Änderungen werden beim Start automatisch eingespielt. Vorher eine Sicherung anlegen. Auch die Basis-Images regelmäßig erneuern: `docker compose build --pull` und `docker compose pull db caddy`, danach `docker compose up -d`.

## Von einer TeamPayer-Installation auf Supabase umziehen
`scripts/import-supabase.mjs` übernimmt alle Daten samt Passwörtern. Die Ziel-Datenbank wird dabei **geleert**, die Quelle nur gelesen.

Für Probeläufe **vorher** verhindern, dass Mitglieder doppelte Mails bekommen: `SMTP_HOST=mailpit`, `SMTP_PORT=1025` in `.env` und mit `docker compose --profile caddy --profile test up -d` starten (bei eigenem Proxy ohne `--profile caddy`).

```bash
docker compose stop app cron
```
```bash
docker compose run --rm -e SOURCE_DATABASE_URL tools node scripts/import-supabase.mjs --ja-ziel-leeren
```
(`SOURCE_DATABASE_URL` vorher im Terminal setzen, nicht in eine Datei im Projekt schreiben.)
```bash
docker compose up -d
```
Danach Kassenstand, Salden und Anmeldung prüfen. Admins und Kassenwarte richten beim ersten Anmelden die Zwei-Faktor-Anmeldung ein.

## Ausgesperrt?
Neues vorläufiges Passwort:
```bash
docker compose run --rm tools node scripts/resend-temp-password.mjs <email>
```
Sind zusätzlich Handy und Wiederherstellungscodes weg und kein zweiter Admin da: `--zwei-faktor-aus` anhängen.

## Eigener Reverse Proxy
Wenn schon ein Reverse Proxy läuft (Nginx Proxy Manager, Traefik, nginx, Caddy, NAS), in `.env`:

| Eintrag | Wert |
|---|---|
| `COMPOSE_PROFILES` | leer (der mitgelieferte Caddy startet dann nicht) |
| `APP_BIND` | `127.0.0.1:3000`, wenn der Proxy direkt auf diesem Server läuft; sonst `<IP-dieses-Servers>:3000` |
| `APP_URL` | die öffentliche Adresse mit `https://` |

Danach wie gewohnt `docker compose up -d --build`. Ein Proxy, der selbst in Docker läuft, erreicht `127.0.0.1` des Servers nicht: dann die IP des Servers in `APP_BIND` eintragen.

Der Proxy muss
- HTTPS bereitstellen und auf `http://<APP_BIND>` weiterleiten,
- die Adresse des Aufrufers in `X-Forwarded-For` setzen oder anhängen (nginx und Nginx Proxy Manager tun das),
- `/api/cron` von außen sperren. In nginx bzw. im Nginx Proxy Manager unter „Advanced“:

```nginx
location /api/cron { return 404; }
```

Ist `APP_BIND` eine Netzwerk-Adresse, die App **nie** per Portfreigabe direkt ins Internet stellen: nur der Proxy gehört nach außen.

## Ausprobieren ohne Domain und Postfach
In `.env`: `DOMAIN=localhost`, `SMTP_HOST=mailpit`, `SMTP_PORT=1025`, dann `docker compose --profile caddy --profile test up -d --build`. Die App läuft unter https://localhost (der Browser warnt wegen des selbst erstellten Zertifikats), alle Mails landen unter http://localhost:8025.

## Sicherheit
- Server und Images aktuell halten.
- Optional CrowdSec oder fail2ban vor dem Reverse Proxy.
- `.env`, die Backup-Schlüsseldatei und den Ordner `backups/` nie weitergeben oder in ein Repository legen.
