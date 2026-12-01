# LifeOS — Live Engineering Status

**Last Updated:** 2026-12-01  
**Active Phase:** `Phase 0 — Foundation` (**Code & Unit Checks Complete; Live PG Execution Blocked on `.env` Credentials**)  
**Target Database Footprint:** `36` Core Tables (`v0.2.0`) → `42` Tables with Phase 4 AI Extension

---

## 1. Current Phase 0 State (Verified)

| Deliverable / Gate | Status | Verified Details |
|---|---|---|
| **Context Architecture & ADRs** | **Done** | `AGENTS.md`, `GEMINI.md`, `DESIGN.md`, `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/STATUS.md`, `docs/adr/ADR-001`..`005`, 5 micro `README.md`s (`<= 20` lines each) |
| **Root Tooling & App Shell** | **Done** | Next.js `16.4.6`, React `19.3.1`, TS `5.9.3` (`strict`, `noUncheckedIndexedAccess`), Drizzle `0.45.4`, Zod `4.6.7`, Tailwind `4.3.5`, Vitest `5.1.2`, `.gitignore` ignoring all 3 ref folders, minimal RTL `src/app/` shell |
| **Pure `domain/errors` & `shared/`** | **Done** | `src/domain/errors/index.ts`, `src/shared/date-time/` (Borkowski Jalali + `Intl` IANA TZ + RTL/grid), `src/shared/sort-key/` (base-62 LexoRank), `src/shared/utils/` (`cn`, HTTP envelopes & PG error map) |
| **36-Table Drizzle Schema & Migration** | **Done** | `src/infrastructure/db/schema/*` (`36/36` tables, `54` `restrict` FKs, `1` `set null`, `0` `cascade`, `51` `CHECK`s), `0000_init_v0_2_0.sql` (`100%` DDL match to `docs/schema-reference-v0.2.0.sql`), `migrate.ts`, `seed.ts` |
| **`pnpm check` Verification** | **Passed (Exit 0)** | `typecheck` (0 errors), `lint` (0 errors), `test` (**32/32** unit tests across 5 files; **7** live DB integration tests skipped awaiting `.env`), `build` (3/3 static pages); `0` forbidden imports & `0` `any` |
| **Live PG Migration, Seed & Integration Tests** | **Blocked (Pending `.env`)** | `psql.exe -h 127.0.0.1 -p 5432 -U postgres -w` confirmed PG `18.6` is listening (`scram-sha-256`) and returned `fe_sendauth: no password supplied`; `.env` not yet created |

---

## 2. Exact Next Step & Roadmap Milestones

- **Immediate Next Step (Phase 0 Sign-off):**
  1. Supply local PostgreSQL 18 credentials → create `.env` (`DATABASE_URL`, `TEST_DATABASE_URL`) and `lifeos` / `lifeos_test` databases.
  2. Run `pnpm db:migrate`, `pnpm db:seed`, and `pnpm test` (with `BypassSandbox: true` on Windows for `127.0.0.1:5432`) so all 7 tests in `src/infrastructure/db/__tests__/schema-constraints.integration.test.ts` execute and pass.
- **Phase 1 — Core Domain & Vertical Slice:** `domain/` entities & lifecycles, `application/` Use Cases & Unit of Work (`change_log.seq`), Drizzle repositories, `src/app/api/v1/` routes, and Direct Mode Forest RTL UI for `LifeArea`, `Vision`, `Goal`, `Roadmap`, `Milestone`, `Project`, `Activity`, `Note`, and 14 M:N links.
- **Phase 2 — Execution & Planning:** `Today` (`Tasks`/`Todos`/`Habits`), `activity_steps`, `Habit Check-in` (auto-Missed + Backfill), `Recurrence` engine (`task`/`todo`, `is_detached`), Planner, `TimeBlock`, `TimeEntry` Forest timer.
- **Phase 3 — Progress & Living World v1:** Pure `ProgressEngine` (`automatic` deduplication, `weighted_automatic` 100% validation, `hybrid` milestones, cycle detection) + `Domain Graph` & `Progress Landscape` v1.
- **Phase 4 — AI Brain MVP:** `+6` AI tables (`42` total), Gemini/OpenAI adapters, AES-256-GCM secrets, Index-first Context, Single-flight queue, SSE streaming, Proposals + Ghost Preview + Audit Undo.
- **Phase 5 — Offline Sync, Multi-Client & Integrations:** `Outbox` + `Push/Pull` (`change_log.seq`) + Field-Group LWW on Web (`Dexie`), Android (`Capacitor`), Windows (`Electron` MIT), Browser Extension (`MV3 Cleanroom WXT`), Google Calendar OAuth 2.0.

---

## 3. Open Risks & Active Guardrails

| Risk / Constraint | Severity | Mitigation / Action Required |
|---|---|---|
| **Local PostgreSQL 18 Credentials & Sandbox Loopback** | **High** | PostgreSQL `18.6` (`C:\Program Files\PostgreSQL\18`) runs locally with `scram-sha-256` (no Docker Desktop or WSL installed). Requires `.env` password credentials and `BypassSandbox: true` for CLI DB migrations/tests against `127.0.0.1:5432`. |
| **Proprietary `widgetify-extension/` License** | **High (Legal)** | [`widgetify-extension/LICENSE`](../widgetify-extension/LICENSE) prohibits commercial use, redistribution, and derivative works. **Never** copy code, CSS, fonts, or assets from `widgetify-extension/`; Phase 5 extension must be 100% cleanroom WXT. |
| **Phase 4 & Phase 5 SQL Delta Fixes** | **Medium** | Phase 4 AI SQL (`09`) uses bare `ON DELETE SET NULL` on composite FKs with `user_id NOT NULL` (`ai_proposals`, `ai_memories`, `ai_audit_events`) — fix with PG15+ `ON DELETE SET NULL (<col>)`. Phase 5 calendar tables need `WHERE deleted_at IS NULL` unique indexes and typed `starts_at`/`ends_at` on `external_calendar_events`. |
| **`DESIGN.md` Minor Token Drift** | **Low** | Harmonize minor prose hex variations (`--border-subtle` `#DCE7E0` vs `#E2ECE6`; Now Line `#E09F3E` vs `#D97706`; dark mode semantic hover/accent variables) during Phase 1 UI expansion. |
| **Windows Sandbox `pnpm` Behavior** | **Low** | Sandbox read restriction on `C:\Users\Saleh\.npmrc` emits a non-fatal `os error 5` warning; always run `pnpm install`/`add` with `BypassSandbox: true` on Windows. |
