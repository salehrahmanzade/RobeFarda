# `src/domain/` — Pure Core Domain

Pure TypeScript business entities, value objects, lifecycle rules, recurrence evaluator, `ProgressEngine`, and `DomainError`.

## Allowed Imports
- `src/shared/*` (pure date-time, LexoRank, base types/schemas)
- `zod` (for pure domain boundary schemas)
- Standard TypeScript / JS built-ins (`Math`, `Map`, `Set`)

## Forbidden Imports
- `next/*`, `react`, `react-dom`
- `drizzle-orm`, `pg`, database drivers, HTTP/fetch, `fs`, `process.env`
- `src/application/*`, `src/infrastructure/*`, `src/app/*`, `src/components/*`

## Naming Conventions
- Files: `kebab-case.ts` (`progress-engine.ts`, `activity-lifecycle.ts`, `domain-error.ts`)
- Tests: co-located `*.test.ts` (e.g., `progress-engine.test.ts`)
- Types/Classes: `PascalCase` (`Goal`, `ProgressMode`, `DomainError`)
- Pure functions: `camelCase` (`calculateGoalProgress`, `evaluateHabitDayStatus`)
