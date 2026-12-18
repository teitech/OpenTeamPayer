<p align="center">
  <img src="public/openteampayer-logo-text.svg" alt="OpenTeamPayer – Die Teamkasse. Einfach digital." width="520">
</p>

# OpenTeamPayer

Selbst gehostete Teamkasse (Kaffeekasse) für Abteilungen, Vereine und Gruppen: Mitgliedskonten, bar bestätigte Zahlungen, Kassenbuch, Fälligkeits- und Verzugs-Mails, Frühstücks-Termine und ein Einkäufer-Ranking. Oberfläche auf Deutsch.

> **Status: in Entwicklung.** Version 3 läuft auf reinem PostgreSQL mit eigener Anmeldung, Zwei-Faktor-Anmeldung, schaltbaren Modulen und Docker-Compose-Installation.

## Funktionen
- Mitgliedskonten mit Soll/Haben, Zahlungsmodelle und Fälligkeiten (monatlich bis jährlich)
- Kassenbuch: der Kassenstand ist immer das echte Bargeld
- Rollen Admin, Kassenwart und Mitglied, Vier-Augen-Prinzip bei Buchungen
- Buchungen sind unveränderlich, Korrekturen nur per Storno
- Erinnerungs- und Verzugsmails, Ansprache nach Geschlecht (m/w/d)
- Termine mit Zu-/Absage, Einkäufer und Ranking
- Integrierte Anleitung mit Suche
- Zwei-Faktor-Anmeldung, Geräteliste, Protokoll, Module ein- und ausschaltbar, Feiertage je Bundesland

## So sieht es aus
Alle Bilder zeigen erfundene Demo-Daten.

| Übersicht | Mitglieder |
|---|---|
| ![Übersicht](docs/screenshots/uebersicht.png) | ![Mitglieder](docs/screenshots/mitglieder.png) |
| **Kasse** | **Termine** |
| ![Kasse](docs/screenshots/kasse.png) | ![Termine](docs/screenshots/termine.png) |
| **Ranking** | **Anleitung** |
| ![Ranking](docs/screenshots/ranking.png) | ![Anleitung](docs/screenshots/anleitung.png) |

## Installation mit Docker (Homelab)
Siehe **[docs/INSTALL.md](docs/INSTALL.md)**.

## Lokal entwickeln
1. Node.js 22 installieren, `npm install`
2. PostgreSQL 17 starten, z. B. `docker run -d --name otp-db -e POSTGRES_USER=teampayer -e POSTGRES_PASSWORD=<passwort> -p 127.0.0.1:5432:5432 postgres:17`
3. `.env.example` nach `.env.local` kopieren und ausfüllen (`DATABASE_URL`, `CRON_SECRET`, SMTP)
4. Datenbank einrichten: `node --env-file=.env.local scripts/migrate.mjs`
5. Mails lokal abfangen: `mailpit --smtp 127.0.0.1:2525 --listen 127.0.0.1:8025`
6. Ersten Admin anlegen: `node --env-file=.env.local scripts/bootstrap-admin.mjs <email> <vorname> <nachname> <m|w|d>`
7. `npm run dev` → http://localhost:3000
8. Tests: `npx vitest run`, Rechte- und Buchungsprüfung bei laufender App: `node --env-file=.env.local scripts/e2e-check.mjs`

Umstieg von einer bisherigen TeamPayer-Version auf Supabase: `scripts/import-supabase.mjs` übernimmt alle Daten samt Passwörtern (siehe Kommentar im Skript).

## Lizenz
MIT, siehe [LICENSE](LICENSE).
