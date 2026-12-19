# OpenTeamPayer im Homelab installieren

Gebraucht wird ein Server (z. B. eine VM unter Proxmox) oder NAS mit Docker und Docker Compose (64 Bit, ab 2 GB RAM), ein **Reverse Proxy mit HTTPS** (Caddy, Nginx Proxy Manager, Traefik, NAS-Proxy), eine eigene Domain oder DynDNS-Adresse und ein E-Mail-Postfach zum Versenden.

Datenbank und Hilfsdienste sind nur im internen Docker-Netz erreichbar, die App nur für deinen Proxy.

## 1. Reverse Proxy
Die Adresse (Domain bzw. DynDNS) zeigt auf deinen Proxy, der das Zertifikat besorgt und an die App weiterleitet. Er muss
- HTTPS bereitstellen und an die App weiterleiten (`http://<IP-des-Servers>:<Port>`, der Port steht in `APP_BIND`, siehe Abschnitt 2),
- die Adresse des Aufrufers in `X-Forwarded-For` setzen oder anhängen (Caddy und nginx tun das),
- `/api/cron` von außen sperren.

**Caddy:**
```
teamkasse.deine-domain.de {
	respond /api/cron* 404
	reverse_proxy <IP-des-App-Servers>:3000
}
```
**nginx / Nginx Proxy Manager** (dort unter „Advanced“):
```nginx
location /api/cron { return 404; }
```

## 2. Installieren
Die fertigen Images liegen öffentlich in der GitHub-Registry (`ghcr.io`, 64-Bit Intel/AMD), eine Anmeldung ist nicht nötig.

### Variante A: Dockhand, Portainer oder ähnlich
1. Neuen Stack anlegen und den Inhalt von `compose.yml` einfügen.
2. Den Inhalt von `.env.docker.example` als Umgebungsvariablen einfügen und ausfüllen (Tabelle unten). Die drei Geheimnisse je mit `openssl rand -hex 32` erzeugen.
3. Stack erstellen und starten.

### Variante B: Terminal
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
| `APP_URL` | öffentliche Adresse mit `https://` |
| `APP_BIND` | Wo die App für deinen Proxy lauscht, siehe die Auswahl unten |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Mailversand (Port 587 oder 465) |
| `MAIL_FROM` | Absender, z. B. `"OpenTeamPayer <teamkasse@deine-domain.de>"` |

**`APP_BIND` richtig wählen:**

| Dein Proxy läuft … | Eintrag in `APP_BIND` |
|---|---|
| auf demselben Server, direkt (nicht in Docker) | `127.0.0.1:3000` (Standard, nur dieser Server erreicht die App) |
| auf einem anderen Rechner im Heimnetz, oder selbst in Docker | `0.0.0.0:3000` (die App lauscht auf allen Adressen des Servers) |

Den Port kannst du ändern (z. B. `0.0.0.0:3020`, wenn 3000 schon belegt ist). Dein Proxy leitet dann auf `<IP-des-Servers>:3020` weiter. Ein Proxy, der selbst in Docker läuft, erreicht `127.0.0.1` des Servers nicht, deshalb gilt für ihn die zweite Zeile.

Mit `0.0.0.0` ist die App im ganzen Heimnetz auf diesem Port erreichbar, auch ohne den Proxy. Das ist in Ordnung, solange der Server nicht direkt aus dem Internet erreichbar ist: Nach außen (Portfreigabe im Router) gehört nur der Proxy mit HTTPS, **nie** der App-Port. Docker umgeht außerdem eine Firewall wie `ufw`, verlass dich also nicht darauf.

Warum nicht einfach die Server-IP (`192.168.x.y:3000`)? Startet der Server neu, kann Docker vor dem Netzwerk fertig sein. Dann scheitert das Binden an die IP („cannot assign requested address“), die App bleibt nach dem Neustart aus, und Docker versucht es nicht noch einmal. Alle anderen Dienste laufen, nur die Seite zeigt „502“. Mit `0.0.0.0` passiert das nicht. Wer trotzdem eine feste IP will, lässt Docker erst nach dem Netzwerk starten: `sudo systemctl edit docker`, dort unter `[Unit]` die Zeilen `After=network-online.target` und `Wants=network-online.target` eintragen.

Bleibt die App nach einem Neustart aus: in Dockhand oder mit `docker compose up -d` einmal starten und mit `sudo journalctl -u docker | grep 'cannot assign'` prüfen.

**`.env` zusätzlich sicher aufbewahren** (z. B. im Passwort-Manager). Ohne `APP_SECRET` funktionieren die Zwei-Faktor-Anmeldungen nach einer Wiederherstellung nicht mehr. Er darf nie geändert werden. Er ist nicht Teil der Datensicherung.

```bash
docker compose up -d
```
Beim ersten Start werden die Images geladen und die Datenbank eingerichtet. Wer selbst bauen will: `docker compose -f compose.yml -f compose.build.yml up -d --build`. Kontrolle mit `docker compose ps`.

## 3. Ersten Admin anlegen
In Dockhand oder Portainer: Terminal des Containers `cron` öffnen und `node scripts/bootstrap-admin.mjs <email> <vorname> <nachname> <m|w|d>` ausführen. Im Terminal:
```bash
docker compose run --rm tools node scripts/bootstrap-admin.mjs <email> <vorname> <nachname> <m|w|d>
```
Das vorläufige Passwort kommt per Mail (mit `--ausgeben` stattdessen im Terminal). Beim ersten Anmelden legst du ein eigenes Passwort fest und richtest die Zwei-Faktor-Anmeldung ein. Die Wiederherstellungscodes gut aufbewahren.

Danach unter **Einstellungen**: Module, Bundesland, Kulanztage und Footer-Text.

## 4. Datensicherung
Wird der ganze Server ohnehin täglich gesichert (z. B. durch Proxmox), brauchst du nichts weiter. Dann stellt man immer die ganze VM bzw. den Container wieder her; `.env` bzw. die Stack-Variablen müssen mitgesichert oder separat aufbewahrt sein.

Sonst schaltest du die eigene Sicherung dazu: in `.env` die Zeile `COMPOSE_FILE=compose.yml:compose.backup.yml` setzen und `docker compose up -d` ausführen (in Dockhand oder Portainer den Block `backup` samt `x-hardening` aus `compose.backup.yml` in den Stack kopieren). Der Dienst sichert täglich (Uhrzeit `BACKUP_HOUR`) nach `backups/` (anderer Ordner: `BACKUP_DIR`): die letzten 14 Tage und je eine pro Monat für 6 Monate.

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
(Ohne Verschlüsselung ohne Schlüsseldatei. Bei Variante A dafür `scripts/restore.sh` aus dem Repo in den Stack-Ordner neben `compose.yml` und `.env` legen.) Die aktuelle Datenbank wird dabei ersetzt. Auf einem neuen Server: zuerst Schritt 2 mit der **alten** `.env`, dann die Sicherung nach `backups/daily/` kopieren und wiederherstellen. Probiere das einmal aus, bevor du es brauchst.

## 5. Aktualisieren
```bash
docker compose pull
```
```bash
docker compose up -d
```
In Dockhand oder Portainer: Stack mit „neu laden (pull)“ starten. Bei Variante B vorher `git pull`, falls sich `compose.yml` geändert hat. Neue Datenbank-Änderungen werden beim Start automatisch eingespielt. Vorher eine Sicherung anlegen. Auch die Basis-Images regelmäßig erneuern: `docker compose pull`, danach `docker compose up -d`.

## Von einer bisherigen TeamPayer-Version (Supabase) umziehen
`scripts/import-supabase.mjs` übernimmt alle Daten samt Passwörtern. Die Ziel-Datenbank wird dabei **geleert**, die Quelle nur gelesen.

Für Probeläufe **vorher** verhindern, dass Mitglieder doppelte Mails bekommen: `SMTP_HOST=mailpit`, `SMTP_PORT=1025` in `.env` und mit `docker compose --profile test up -d` starten.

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

## Ausprobieren ohne Domain und Postfach
In `.env`: `APP_URL=http://localhost:3000`, `SMTP_HOST=mailpit`, `SMTP_PORT=1025`, dann `docker compose --profile test up -d`. Die App läuft unter http://localhost:3000, alle Mails landen unter http://localhost:8025.

## Sicherheit
- Server und Images aktuell halten.
- Optional CrowdSec oder fail2ban am Reverse Proxy.
- `.env`, die Backup-Schlüsseldatei und den Ordner `backups/` nie weitergeben oder in ein Repository legen.
