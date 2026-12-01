# `src/shared/` — Cross-Cutting Pure Utilities

Framework-free utilities (`date-time/` Jalali + IANA TZ, LexoRank `sort_key`, Zod schemas, RTL text helpers) shared across Web, Electron, and WXT.

## Allowed Imports
- Pure TypeScript / standard `Intl` APIs
- Lightweight pure-TS utilities (`zod`, pure Jalali arithmetic)

## Forbidden Imports
- `next/*`, `react`, `react-dom`, `drizzle-orm`, `pg`
- `src/domain/*`, `src/application/*`, `src/infrastructure/*`, `src/app/*`, `src/components/*`
- Moment/hijri bloat (`jalali-moment`, `moment-hijri`) or hardcoded `+3.5h` Tehran offset hacks

## Naming Conventions
- Subfolders: `date-time/`, `schemas/`, `rtl/`, `ordering/`
- Files: `kebab-case.ts` (`jalali.ts`, `timezone.ts`, `lexorank.ts`, `rtl-text.ts`)
- Schemas: `<entity>.schema.ts` exporting Zod schemas and inferred `z.infer` types
- All functions must be deterministic, timezone-explicit, and unit-tested.
