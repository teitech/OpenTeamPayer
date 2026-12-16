# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

OpenTeamPayer: self-hosted, German-language web app for a team cash box (member accounts, cash-confirmed payments, cash book, due/overdue mails, events, ranking). Next.js 16 (App Router, see AGENTS.md: read `node_modules/next/dist/docs/` before writing Next code), nodemailer. Public open-source project (MIT): never commit secrets, real names, real e-mail addresses, domains or project IDs of any installation. UI and user-facing texts are German only, currency €, timezone Europe/Berlin.

**Version 3 in progress**: plain PostgreSQL with own auth and security block (TOTP 2FA, password rules, audit log, CSP) done. Still to come: Docker Compose for homelab installs.

## Commands

```bash
npm run dev                 # dev server (needs .env.local, copy from .env.example)
npm run build               # next build --webpack
npx vitest run              # unit tests (src/lib/lib.test.ts)
npx vitest run -t "Vorschuss"   # single test by name
node --env-file=.env.local scripts/migrate.mjs   # apply db/migrations (tracked in schema_migrations)
node --env-file=.env.local scripts/bootstrap-admin.mjs <email> <first> <last> <m|w|d> [--ausgeben]   # first admin
node --env-file=.env.local scripts/e2e-check.mjs   # rights/booking/cron checks against the LOCAL db, app must run
SOURCE_DATABASE_URL=… node --env-file=.env.local scripts/import-supabase.mjs --ja-ziel-leeren   # copy a 2.x Supabase db (or restored dump) incl. password hashes
mailpit --smtp 127.0.0.1:2525 --listen 127.0.0.1:8025   # local mail catcher (UI :8025)
```

Dev-server quirks: port 3000 may be taken (preview then uses 3001); if it fails with "Failed to open database" (stray duplicate files such as `LOG 2` in `.next/dev/cache`), stop the server and `rm -rf .next`. Cloud-synced folders can also create duplicates named `name 2.ext` (`git ls-files | grep ' 2\.'` must be empty).

Local db: Docker `postgres:17` (on this Mac via Colima). `e2e-check.mjs` creates `test-…@teampayer.test` accounts and removes them. Cron: `GET /api/cron/daily` with `Authorization: Bearer $CRON_SECRET` (idempotent, once daily).

## Architecture

- **Schema** lives only in `db/migrations/` (timestamped, applied in order by `scripts/migrate.mjs`). The 2.x migrations come from Supabase; `00000000000000_compat.sql` creates the `auth` schema, `auth.uid()` and the roles `anon/authenticated/service_role` on plain Postgres so they run unchanged. Never edit an applied migration, add a new one.
- **Database access** (`src/lib/db.ts`, postgres.js, `DATABASE_URL`): a small query builder with the former supabase-js shape (`from().select().eq()…`, `rpc(fn, args)`, result `{ data, error, count }`; dates as `YYYY-MM-DD`, timestamps ISO, numeric as number). `createAdminClient()` = app db role (bypasses RLS, like service_role; always check rights first). `createClient()` = acts as the logged-in person: each query runs in a transaction with `set local role authenticated` and `request.jwt.claims.sub`, so RLS, `auth.uid()`, `my_role()`, `is_staff()` work. Raw SQL: `sql()` tagged templates (always parameterized).
- **Auth** (`src/lib/session.ts`, `src/lib/accounts.ts`, `src/app/actions/auth.ts`): accounts in `app_users` (bcrypt via bcryptjs; old Supabase `$2a$` hashes stay valid), sessions in `sessions` (cookie `tp_session` holds a random token, db stores only its SHA-256; 30 days), one-time mail links in `password_resets` (`purpose` reset/email, 1 h, single use), throttling via `login_attempts` (5 failures per address / 30 per IP in 15 min). Password change requires the current password and ends other sessions; deactivation sets `banned_until = infinity`. E-mail change: link to the new address, confirmed by a POST on `/email-bestaetigen` (link previews must not consume tokens), notice to the old address.
- **Security** (`src/lib/mfa.ts`, `totp.ts`, `secretbox.ts`, `passwordpolicy.ts`, `audit.ts`, `src/app/actions/security.ts`): TOTP secrets AES-256-GCM-encrypted with `APP_SECRET` (never change it, or all 2FA breaks); login with 2FA goes through a `login_challenges` row + `tp_2fa` cookie (5 min, 5 tries) to `/login/code`, also after a password-reset link. 10 recovery codes (sha256), replay protection via `totp_last_step`. Staff without 2FA are sent to `/zwei-faktor` by `requireUser` while `app_settings.require_staff_2fa` is on. Password rules (`checkPassword`, ≥12 chars, zxcvbn score ≥3, no name/e-mail/"teampayer") run in the browser meter and on the server. `audit_log` is append-only (trigger), shown on `/protokoll` (admin); never store names/e-mails in `details` (anonymization). `src/proxy.ts` sets a nonce CSP (root layout passes the nonce to the inline theme script) and rejects cross-origin POSTs against `APP_URL`.
- **Settings and modules**: single row `app_settings`, read via `getSettings()` (`src/lib/data.ts`, pure logic in `src/lib/settings.ts`), edited on `/einstellungen` (admin). Modules `events`, `ranking` (needs events), `messages`, `payout` must be enforced in pages (`requireFeature`), server actions, nav, dashboard, cron and guide (`feature` key in `guide.ts`). The footer shows name/version plus `footer_text`.
- **Holidays**: `src/lib/holidays.ts` (statewide holidays of all 16 states, region from `app_settings.holiday_region`, default NI); dates stay in Europe/Berlin.
- **Navigation**: one definition in `src/lib/nav.ts` (`buildNav` by role and modules) feeds `Sidebar` (md and up) and `BottomNav` (phone, with „Mehr“) in `src/components/Navigation.tsx`. New pages go into `buildNav` with an icon in `NavIcons.tsx`, and need their own `h1`.
- **Access**: `src/proxy.ts` only checks that the session cookie exists (public: `/login`, `/passwort-*`, `/email-bestaetigen`, `/api/cron`); real validation is `getProfile`/`requireUser/Staff/Admin` in `src/lib/auth.ts`. Roles `admin | kassenwart | mitglied`.
- **Hardening**: `next.config.ts` sets security headers (HSTS, frame/CSP limits, no `X-Powered-By`). Role `authenticated` has SELECT only (plus RLS), no access to the auth tables; `anon` nothing. New tables need RLS enabled and, if members read them via `createClient()`, a SELECT policy.
- **Mutations = server actions** in `src/app/actions/*.ts` (`"use server"`, only async exports) using `useActionState` with `src/components/Form.tsx`. Booking logic is **not** in TS: actions call service-role-only Postgres RPCs (`confirm_payment`, `book_credit`, `book_credit_refund`, `book_charge`, `book_payout`, `book_advance`, `book_cash`, `reverse_ledger`, …) that are `security definer`, atomic, and granted only to `service_role`. New booking features = new migration + RPC + action.
- **Ledger rules** (changing them requires reading several migrations): `member_ledger` and `cash_book` are append-only (immutability triggers; no edit/delete, only `storno` via `reverse_ledger`, which also reverses linked cash rows). Positive amount = member owes; negative = credit. The Kassenstand comes only from `cash_book` (= physical cash), never from open claims. A Gutschrift (member paid an invoice out of pocket) changes only the member account; cash leaves the box only via `book_payout`, `book_advance` or `book_credit_refund`. `expense_list()` still shows cash-less Gutschriften. Payout is limited to the member's Guthaben; an advance (Vorschuss) is a `belastung` with `due_date` (max 100 €), counted as overdue only after due date + grace (`isOverdue` in `src/lib/ledger.ts` and the SQL `team_list()` must stay in sync). Four-eyes rule: staff never confirm/book their own account.
- **Pure logic** (testable, no I/O) in `src/lib/`: `ledger.ts` (balance/overdue), `schedule.ts` (due-date intervals), `money.ts`, `mailtemplate.ts`, `ranking.ts`, `events.ts`; `cron.ts` + `src/app/api/cron` generate claims and send due/overdue mails; `mail.ts` is the SMTP + greeting (gender m/w/d) layer.
- **Events (Termine)**: `src/lib/eventtime.ts` (Berlin-time handling, `lockMs`/`isLocked` from `deadline_hours` before start; null = until start), series expansion in `src/lib/events.ts`, actions in `src/app/actions/events.ts`. Staff can change a single event's deadline afterwards (`setDeadline`), also after it has passed.
- **In-app manual**: `/anleitung` renders `src/lib/guide.ts` (sections/items with keywords, `staff` sections only for Admin/Kassenwart) with client-side search (`GuideView`). **Every change to features or workflows must update `guide.ts` and `GUIDE_UPDATED` in the same release.**
- **UI**: `src/app/(app)/` holds authenticated pages (`mitglieder/[id]` is the main staff booking page). `EntryTable` (client) merges storno into the original row, filters, collapses older bookings; booking lists sit at the bottom of their pages.

## Release workflow

Feature branch → tests (throwaway users with `@example.test` addresses, remove afterwards) → user OK → merge `--no-ff` into `main` → annotated tag `vX.Y.Z` → push. Version must match in `package.json` (line 3), `package-lock.json` (lines 3 and 9) and the footer (`AppFooter` reads package.json). Never commit secrets (`.env*` is gitignored). To test booking RPCs without side effects, use a `do $$ … raise exception 'ERGEBNIS (zurueckgerollt)' $$` block. Test against a local Postgres only; real data of an installation never goes into the repo.
