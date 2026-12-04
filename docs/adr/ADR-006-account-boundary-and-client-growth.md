# ADR-006 — Accounts and multi-client boundaries

## Decision

Keep Next.js and /api/v1 in the same deployable app. Account policy lives in
`src/application/accounts.ts`, PostgreSQL and session adapters in
`src/infrastructure/auth/`, and web session and navigation in `src/app/`.
Shared HTTP client code now lives in `src/shared/api/client.ts`. Current
web feature imports continue through the existing re-export.

The browser uses a seven-day opaque HttpOnly SameSite=Lax session. Tokens
are hashed at rest. Local passwords are salted and hashed with scrypt.
Session creation and registration share a database transaction. Auth attempts
are limited in PostgreSQL by account and across the installation.
Cookie-authenticated mutations enforce the expected Origin. Profile edits
derive the owner exclusively from the current session. Domain routes
independently authenticate every request and pass the owner into
owner-scoped Use Cases. Public health is an operational endpoint.

## Upgrade a private installation

1. Run `pnpm db:migrate` to apply `0001_accounts`. The original 36-table
   reference remains the canonical baseline.
2. When serving behind a proxy, set `APP_ORIGIN` to the external HTTPS
   origin without a trailing slash and terminate TLS at the proxy.
3. If you have legacy personal data, run `pnpm auth:adopt-personal` on the
   host with temporary `LIFEOS_OWNER_EMAIL` and `LIFEOS_OWNER_PASSWORD`
   environment variables. The password must contain at least 12 characters.
   Clear those variables after setup. The command updates the seeded owner's
   existing row once and leaves its ID and data unchanged.
4. Open /login. Accounts created through signup own a new, empty workspace.

A public rollout also needs email verification, a password reset flow, monitoring
and periodic cleanup of expired session/attempt rows. Current signup records
an email as a login identifier without verifying ownership of the inbox.

## Android and Chrome extension

- Add deployable clients as `apps/android` (Capacitor) and
  `apps/extension` (cleanroom WXT) when Phase 5 begins. Keep the web app at
  the current root. Extract `src/shared/api`, its contracts and pure date
  utilities into a workspace package when the first external consumer lands.
- Both clients use the same versioned HTTPS API. Use browser-mediated
  Authorization Code with PKCE for separately revocable device credentials.
  Finalize the provider, redirect registrations, token rotation and Android
  secure storage before implementing native sign-in. The browser cookie
  flow shipped here is for the same-origin web app.
- Keep IndexedDB/SQLite and token storage behind per-client adapters.
  Scope local snapshots by account and clear or isolate them on account
  switch. The API resolves the owner from verified credentials.
- Create no client-specific domain rules. Use the shared wire DTOs, and
  keep recurrence, lifecycle, and progress policies on the server.

## Remaining data work

Change writers take a PostgreSQL transaction-level lock per user before
allocating `change_log.seq`. Keep all future writers on this path.
Operations with multiple writes may need an explicit lock order and retry
policy. Finish sync bootstrap, deletion retention, stale-cursor recovery and
event payload versioning before shipping any offline client.

List pages now batch relationship reads and reuse indexed progress snapshots.
Next, measure query count and payload size with multi-year fixtures, bound
default reads with explicit pagination in each UI, and limit progress
snapshots to relevant roots. Validate the Habit check-in model and decide how
to treat old Activity-level completions before enabling Phase 2 habit tracking.
