<p align="center">
  <img src="public/teampayer-logo-text.svg" alt="TeamPayer – Die Teamkasse. Einfach digital." width="520">
</p>

# OpenTeamPayer

Selbst gehostete Teamkasse (Kaffeekasse) für Abteilungen, Vereine und Gruppen: Mitgliedskonten, bar bestätigte Zahlungen, Kassenbuch, Fälligkeits- und Verzugs-Mails, Frühstücks-Termine und ein Einkäufer-Ranking. Oberfläche auf Deutsch.

> **Status: in Entwicklung.** Version 3 stellt von Supabase auf reines PostgreSQL mit eigener Anmeldung um und bringt eine Docker-Compose-Installation fürs Homelab. Bis dahin entspricht der Code dem Stand 2.15 (Supabase).

## Funktionen
- Mitgliedskonten mit Soll/Haben, Zahlungsmodelle und Fälligkeiten (monatlich bis jährlich)
- Kassenbuch: der Kassenstand ist immer das echte Bargeld
- Rollen Admin, Kassenwart und Mitglied, Vier-Augen-Prinzip bei Buchungen
- Buchungen sind unveränderlich, Korrekturen nur per Storno
- Erinnerungs- und Verzugsmails, Ansprache nach Geschlecht (m/w/d)
- Termine mit Zu-/Absage, Einkäufer und Ranking
- Integrierte Anleitung mit Suche

## Lokal starten (Stand 2.15)
1. Node.js 22 installieren, `npm install`
2. `.env.example` nach `.env.local` kopieren und ausfüllen
3. Mails lokal abfangen: `mailpit --smtp 127.0.0.1:2525 --listen 127.0.0.1:8025`
4. Ersten Admin anlegen: `node --env-file=.env.local scripts/bootstrap-admin.mjs <email> <vorname> <nachname> <m|w|d>`
5. `npm run dev` → http://localhost:3000
6. Tests: `npx vitest run`

## Lizenz
MIT, siehe [LICENSE](LICENSE).
