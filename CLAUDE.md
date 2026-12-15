# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

OpenTeamPayer: self-hosted, German-language web app for a team cash box (member accounts, cash-confirmed payments, cash book, due/overdue mails, events, ranking). Next.js 16 (App Router, see AGENTS.md: read `node_modules/next/dist/docs/` before writing Next code), nodemailer. Public open-source project (MIT): never commit secrets, real names, real e-mail addresses, domains or project IDs of any installation. UI and user-facing texts are German only, currency €, timezone Europe/Berlin.

**Version 3 in progress**: moving from Supabase to plain PostgreSQL with own auth (sessions, bcrypt, optional TOTP 2FA, mandatory for staff), switchable modules, Docker Compose for homelab installs. Until that lands, the code below still describes the Supabase-based 2.x architecture.

## Commands

```bash
npm run dev                 # dev server (needs .env.local, copy from .env.example)
npm run build               # next build --webpack
npx vitest run              # unit tests (src/lib/lib.test.ts)
npx vitest run -t "Vorschuss"   # single test by name
node --env-file=.env.local scripts/bootstrap-admin.mjs <email> <first> <last> <m|w|d>   # first admin
mailpit --smtp 127.0.0.1:2525 --listen 127.0.0.1:8025   # local mail catcher (UI :8025)
```

Dev-server quirks: port 3000 may be taken (preview then uses 3001); if it fails with "Failed to open database" (stray duplicate files such as `LOG 2` in `.next/dev/cache`), stop the server and `rm -rf .next`. Cloud-synced folders can also create duplicates named `name 2.ext` (`git ls-files | grep ' 2\.'` must be empty).

`scripts/e2e-check.cjs` runs rights/booking checks against the **dev** Supabase project and creates test accounts (clean up afterwards). Cron: `GET /api/cron/daily` with `Authorization: Bearer $CRON_SECRET` (idempotent, once daily).

## Architecture

- **Schema** lives only in `supabase/migrations/` (timestamped, applied in order).
- **Auth/access**: `src/proxy.ts` (Next 16 middleware replacement) redirects unauthenticated users to `/login` (public: `/login`, `/passwort-*`, `/auth`, `/api/cron`). Roles `admin | kassenwart | mitglied` via `src/lib/auth.ts` (`getProfile`, `requireStaff`). RLS is enabled on all tables; pages read via the server client or, for staff views, the service-role client (`src/lib/supabase/admin.ts`, server only).
- **Hardening**: `next.config.ts` sets security headers (HSTS, frame/CSP limits, no `X-Powered-By`). API roles have no table write grants (`anon` none at all, `authenticated` SELECT only, migration `20261116000001`); every write goes through the service-role client after `requireUser/Staff/Admin`. New tables need RLS enabled and, if members read them directly, a SELECT policy.
- **Mutations = server actions** in `src/app/actions/*.ts` (`"use server"`, only async exports) using `useActionState` with `src/components/Form.tsx`. Booking logic is **not** in TS: actions call service-role-only Postgres RPCs (`confirm_payment`, `book_credit`, `book_credit_refund`, `book_charge`, `book_payout`, `book_advance`, `book_cash`, `reverse_ledger`, …) that are `security definer`, atomic, and granted only to `service_role`. New booking features = new migration + RPC + action.
- **Ledger rules** (changing them requires reading several migrations): `member_ledger` and `cash_book` are append-only (immutability triggers; no edit/delete, only `storno` via `reverse_ledger`, which also reverses linked cash rows). Positive amount = member owes; negative = credit. The Kassenstand comes only from `cash_book` (= physical cash), never from open claims. A Gutschrift (member paid an invoice out of pocket) changes only the member account; cash leaves the box only via `book_payout`, `book_advance` or `book_credit_refund`. `expense_list()` still shows cash-less Gutschriften. Payout is limited to the member's Guthaben; an advance (Vorschuss) is a `belastung` with `due_date` (max 100 €), counted as overdue only after due date + grace (`isOverdue` in `src/lib/ledger.ts` and the SQL `team_list()` must stay in sync). Four-eyes rule: staff never confirm/book their own account.
- **Pure logic** (testable, no I/O) in `src/lib/`: `ledger.ts` (balance/overdue), `schedule.ts` (due-date intervals), `money.ts`, `mailtemplate.ts`, `ranking.ts`, `events.ts`; `cron.ts` + `src/app/api/cron` generate claims and send due/overdue mails; `mail.ts` is the SMTP + greeting (gender m/w/d) layer.
- **Events (Termine)**: `src/lib/eventtime.ts` (Berlin-time handling, `lockMs`/`isLocked` from `deadline_hours` before start; null = until start), series expansion in `src/lib/events.ts`, actions in `src/app/actions/events.ts`. Staff can change a single event's deadline afterwards (`setDeadline`), also after it has passed.
- **In-app manual**: `/anleitung` renders `src/lib/guide.ts` (sections/items with keywords, `staff` sections only for Admin/Kassenwart) with client-side search (`GuideView`). **Every change to features or workflows must update `guide.ts` and `GUIDE_UPDATED` in the same release.**
- **UI**: `src/app/(app)/` holds authenticated pages (`mitglieder/[id]` is the main staff booking page). `EntryTable` (client) merges storno into the original row, filters, collapses older bookings; booking lists sit at the bottom of their pages.

## Release workflow

Feature branch → tests (throwaway users with `@example.test` addresses, remove afterwards) → user OK → merge `--no-ff` into `main` → annotated tag `vX.Y.Z` → push. Version must match in `package.json` (line 3), `package-lock.json` (lines 3 and 9) and the footer (`AppFooter` reads package.json). Never commit secrets (`.env*` is gitignored). To test booking RPCs without side effects, use a `do $$ … raise exception 'ERGEBNIS (zurueckgerollt)' $$` block.
