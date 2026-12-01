# `src/application/` — Use Cases & Ports

Sole authorized orchestration layer for domain mutations (Direct UI, approved AI proposals, and Sync push).

## Allowed Imports
- `src/domain/*` (entities, pure rules, `DomainError`)
- `src/shared/*` (Zod schemas, `date-time/`, LexoRank, DTO helpers)
- `zod` (use-case input/output contracts)

## Forbidden Imports
- `next/*`, `react`, `react-dom`
- `drizzle-orm`, `pg`, HTTP clients, `fs`
- `src/infrastructure/*` (depend only on `*.port.ts` interfaces, never concrete adapters)
- `src/app/*`, `src/components/*`

## Naming Conventions
- Use cases: `<verb>-<entity>.use-case.ts` (`create-activity.use-case.ts`, `restore-goal.use-case.ts`)
- Ports: `<subject>.port.ts` (`unit-of-work.port.ts`, `activity-repository.port.ts`, `auth-context.port.ts`)
- DTOs: `<subject>.dto.ts` (`activity.dto.ts`, `sync.dto.ts`)
- Every write runs inside `UnitOfWork.withTransaction` and records `change_log` + `server_revision`.
