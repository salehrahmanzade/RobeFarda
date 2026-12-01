# `src/infrastructure/` — Adapters, DB, Sync, AI & Calendar

Concrete implementations of application ports: PostgreSQL/Drizzle (`db/`), Sync (`sync/`), AI (`ai/`), Calendar (`calendar/`), Crypto (`crypto/`).

## Allowed Imports
- `src/application/*` (ports, DTOs) and `src/domain/*` (entities, `DomainError`)
- `src/shared/*` (`date-time/`, shared Zod schemas, LexoRank)
- `drizzle-orm`, `pg`, Node crypto (`node:crypto`), official AI/Google SDKs, `zod`

## Forbidden Imports
- `react`, `react-dom`, `next/navigation`, `src/components/*`, `src/app/*`
- Business rules, Progress math, or Recurrence logic (delegate to `src/domain/`)
- Unencrypted storage of API keys or OAuth tokens (must use AES-256-GCM)

## Naming Conventions
- Folders: `db/` (`schema/`, `migrations/`, `repositories/`), `sync/`, `ai/`, `calendar/`, `crypto/`
- Repositories: `drizzle-<entity>.repository.ts` and `drizzle-unit-of-work.ts`
- Adapters: `<provider>.adapter.ts` (`gemini.adapter.ts`, `google-calendar.adapter.ts`)
- AI tools must remain read/propose allowlisted and require `user_id` scoping.
