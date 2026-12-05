# LifeOS — Live Engineering Status

**Last Updated:** 2026-12-05
**Active Phase:** `Phase 2 (Slice 1: Habit Check-in) — Complete & Verified` → **Next:** `Phase 2 (Slice 2: Recurrence Engine)`
**Target Database Footprint:** `36` core tables + `2` account tables → `44` with Phase 4 AI Extension

## Architecture and account hardening

- Migration `0001_accounts` adds credential hashes, sessions and auth attempt counters. Web registration, sign-in, sign-out and profile editing use the account API. The test user header has no authority outside test mode. Existing personal records keep their owner ID and are adopted locally via `auth:adopt-personal`.
- Goals and Projects batch their relation reads. Goal creation with its initial links rolls back as one unit. Progress lists index each snapshot once. Today fetches day and open subsets and loads inactive records on demand. Workspace date uses the profile timezone.
- Sorted lists accept `cursor` plus `cursorId` for stable pagination across equal ranks. Existing change-log writers serialize cursor allocation by user until commit. Sync bootstrap, retention and field-group reconciliation still require Phase 5 work.
- Open work includes `habit_target_versions` (`EXCLUDE USING gist` UI/use cases), query plans on longitudinal data, scoping Progress snapshots by root, dedicated native credentials and production account recovery and email verification. See [ADR-006](adr/ADR-006-account-boundary-and-client-growth.md).

---

## 1. Phase 0 — Foundation State (100% Signed Off)

| Deliverable / Gate | Status | Verified Details |
|---|---|---|
| **Context Architecture & ADRs** | **Done** | `AGENTS.md`, `GEMINI.md`, `DESIGN.md`, `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/STATUS.md`, `docs/adr/ADR-001`..`005`, 5 micro `README.md`s (`<= 20` lines each) |
| **Root Tooling & App Shell** | **Done** | Next.js `16.4.6`, React `19.3.1`, TS `5.9.3` (`strict`, `noUncheckedIndexedAccess`), Drizzle `0.45.4`, Zod `4.6.7`, Tailwind `4.3.5`, Vitest `5.1.2`, `.gitignore` ignoring all 3 ref folders, minimal RTL `src/app/` shell |
| **Pure `domain/errors` & `shared/`** | **Done** | `src/domain/errors/index.ts`, `src/shared/date-time/` (Borkowski Jalali + `Intl` IANA TZ + RTL/grid), `src/shared/sort-key/` (base-62 LexoRank), `src/shared/utils/` (`cn`, HTTP envelopes & PG error map) |
| **36-Table Drizzle Schema & Migration** | **Done** | `src/infrastructure/db/schema/*` (`36/36` tables, `54` `restrict` FKs, `1` `set null`, `0` `cascade`, `51` `CHECK`s), `0000_init_v0_2_0.sql` (`100%` DDL match to `docs/schema-reference-v0.2.0.sql`), `migrate.ts`, `seed.ts` |
| **Live PG 18.6 Migration & Idempotent Seed** | **Done (Verified)** | PostgreSQL `18.6` (`UTF8`) databases `lifeos` & `lifeos_test` migrated with `0000_init_v0_2_0` (`36` public tables, `pgcrypto` `1.4`, `btree_gist` `1.8`, `1` migration row); `pnpm db:seed` idempotent across 2 runs; `lifeos` re-verified intact (`1` seeded personal user `00000000-0000-4000-8000-000000000001`, `5` active system `life_areas`, `5` `change_log` rows) |

---

## 2. Phase 1A — Core Domain, Application & API v1 (Complete & Verified)

| Deliverable / Gate | Status | Verified Details |
|---|---|---|
| **Shared Zod Contracts** | **Done** | `src/shared/contracts/` — strict request/response & entity DTO schemas for all Phase 1 entities, activities, activity steps, notes, and 14 M:N relations |
| **Pure Domain Entities & Policies** | **Done** | `src/domain/entities/` + `src/domain/policies/` (`lifecycle.ts`, `activity-type.ts`, `progress.ts` `ProgressEngine v1` with `automatic` deduplication, `weighted_automatic`, `hybrid` milestones, cycle detection) |
| **Application Layer (`UnitOfWork` & Use Cases)** | **Done** | `src/application/` (`UnitOfWork`, 13 `RepositoryRegistry` ports, all Phase 1 CRUD, archive/unarchive, soft-delete/restore, `ConvertActivityType`, and 14 M:N link/unlink use cases; zero framework/DB imports) |
| **Infrastructure Repositories & Auth** | **Done** | `src/infrastructure/repositories/` (`DrizzleUnitOfWork`, 14 M:N tombstone upserts, atomic `server_revision` + `change_log.seq` writes) & `src/infrastructure/auth/` (personal single-user context resolver) |
| **HTTP API v1 (`src/app/api/v1/`)** | **Done** | `52` dynamic route files (`health` + `51` Phase 1A routes covering `life-areas`, `tags`, `visions`, `goals`, `roadmaps`, `milestones`, `projects`, `activities`, `notes`, `relations`) with Zod validation & zero direct DB imports |
| **Full Verification Gates (`typecheck`, `lint`, `test`, `build`)** | **Passed (Exit 0)** | `pnpm typecheck` (`0` errors), `pnpm lint` (`0` errors), `pnpm test` (**`14/14` test files, `98/98` tests passed, `0` skipped** — `76` unit + `22` live PG integration tests), `pnpm build` (`52` `/api/v1/*` dynamic routes + static pages), `0` forbidden imports, `0` `any` |

---

## 3. Phase 1B — Forest Design System & Vertical Slice UI (Complete & Verified)

| Deliverable / Gate | Status | Verified Details |
|---|---|---|
| **`DESIGN.md` Tokens & RTL Foundation** | **Done** | `src/app/globals.css` & `src/app/layout.tsx` — Light (*Morning Mist & Canopy*) + Dark (*Midnight Woods*) semantic tokens, AA pastel pill variables, `dir="rtl"`, `@fontsource/vazirmatn` (400–700) + `@fontsource/inter`, `.tabular-nums`, pre-hydration `lifeos-theme` script, `/` redirecting to `/today` |
| **Logical UI Primitives & 3-Pane Shell** | **Done** | `src/components/ui/` (Radix + Forest primitives), `src/components/layout/` (`WorkspaceShell`, `useInspector()`, `JalaliDatePill` with Gregorian hover tooltip, `68px` right nav rail, `360px` left contextual Inspector Drawer), `src/components/lib/api-client.ts` |
| **API-Backed Direct Mode Screens** | **Done** | Zero-mock screens for `/today` (Hero summary, quick capture, grouped Tasks/Todos/Habits, `activity_steps` checklist & `convertType` in Inspector), `/goals` (simple-first Goals, Visions dialog, parallel Roadmaps & Milestones, live deduplicated Progress), `/projects` (independent Projects, multi-Goal/Milestone & Activity links), `/notes` (Keep/Notion quick capture + `ConvertNoteToActivity`), and `/settings` (theme toggle, `/api/v1/health`, LifeAreas & Tags CRUD + `NAME_CONFLICT` restore handling) |
| **Phase 1B Verification & Live Probe** | **Passed (Exit 0)** | `pnpm typecheck` (`0` errors), `pnpm lint` (`0` errors), `pnpm test` (**`14/14` files, `98/98` tests passed, `0` skipped**), `pnpm build` (`8/8` static pages + `52` dynamic `/api/v1/*` routes), `0` physical directional CSS classes, `0` `any`/`@ts-ignore`, live `next start` probe returned HTTP `200` (`rtl=True`) on `/today`, `/goals`, `/projects`, `/notes`, `/settings` & `/api/v1/{health,life-areas,goals,projects,activities,notes}` |

---

## 4. Phase 2 — Vertical Slice 1: Habit Check-in (Complete & Verified)

| Deliverable / Gate | Status | Verified Details |
|---|---|---|
| **DB Inspection & Legacy Policy** | **Done** | Verified `lifeos` had `0` pre-existing `habit` rows (`habits_in_lifeos: []`, `checkins: 0`). Enforced persistent-Habit invariant (`activities.completion_state = 'completed'` rejected for `habit` with `422 INVALID_LIFECYCLE_TRANSITION`; `ProgressEngine` reads `habitProgressByActivityId` strictly from `habit_checkins`, defaulting legacy rows without check-ins to `0`) |
| **Domain, Contracts & Use Cases** | **Done** | `src/domain/policies/habit-checkin.ts` (`habit_timezone` day boundaries, `completed \| missed \| pending \| future \| unscheduled`, shared `isHabitScheduledOnDate`/`isHabitExpectedOnDate` rule across history/streaks/30-day rolling `periodProgress` ignoring off-days and pre-creation dates, Backfill `occurrence_date <= todayIso` vs server `recorded_at`, `numeric(12,3)` validation, and identity and revision checks returning `409 REVISION_CONFLICT` for stale edits after deletion or replacement), `src/shared/contracts/activities.ts` (90-day history response limit and exact `numeric(12,3)` validation), `src/application/use-cases/activities/habit-checkins.ts` (`recordHabitCheckin`, `listHabitCheckins`, `deleteHabitCheckin`, `restoreHabitCheckin`, batch `listHabitsOverview`) |
| **Drizzle Repo, ProgressReader & API** | **Done** | `drizzle-habit-checkins.repository.ts`, `drizzle-progress-reader.repository.ts` (`habitProgressByActivityId` computed from `habit_checkins` with `habitScheduleRule` + `createdAt`), `src/shared/api/client.ts`, and `4` `/api/v1` routes (`/api/v1/activities/[id]/checkins`, `/checkins/[checkinId]`, `/checkins/[checkinId]/restore`, `/api/v1/habits/overview`) |
| **Direct Mode Habit UI** | **Done** | `src/components/features/today/habit-checkin-panel.tsx`, `habit-backfill-form.ts`, `today-helpers.ts` (`resolveHabitTodayMutationTarget` + focus/visibility/rollover refresh preventing stale cross-midnight mutations or yesterday deletion across `today-workspace.tsx`, `today-activity-card.tsx`, `goal-inspector.tsx`, `project-inspector.tsx`), unified strip + `<Input type="date" />` Backfill state synchronization, daily/weekly `habitScheduleRule` selector, and `habitTimezone` selector |
| **Verification (`typecheck`, `lint`, `test`, `build`)** | **Passed (Exit 0)** | `pnpm typecheck` (`0` errors), `pnpm lint` (`0` errors), `pnpm test` (**`20/20` files, `135/135` tests passed, `0` skipped** — including unit, timezone/Backfill UI helper, Drizzle PG integration, and API Route Handler integration tests), `pnpm build` (exit `0`), `0` physical CSS / `any` |

---

Today actions send the expected local date. The server rejects delayed writes or deletes that cross the habit's midnight. Historical edits use an explicit date and the observed check-in ID and revision. Check-in history responses cover at most 90 calendar days, and the Backfill form can load an older date directly. Lifetime streaks still read active historical check-ins internally.

## 5. Exact Next Step & Roadmap Milestones

- **Phase 2 Slice 1 (Habit Check-in):** **100% Complete & Verified** — Next slice is **Recurrence Engine** (do not merge with Planner/TimeBlock/Focus Timer).
- **Immediate Next Step (`Phase 2 — Slice 2: Recurrence Engine`):**
  1. Implement `recurring_activity_groups` + `recurrence_rule_versions` (`task`/`todo` only, Jalali & Gregorian calendars, `clamp_last_day` vs `skip`, deterministic `occurrence_key` without `rule_version`, `is_detached` + `overridden_fields` for `Only this occurrence` / `This and following` / `Stop Group`).
- **Remaining Phase 2 Slices:** Daily/Weekly Planner & `TimeBlock` timeline; `TimeEntry` & Forest Focus Timer; `habit_target_versions` management UI.
- **Phase 3 — Progress & Living World v1:** Progress Landscape & Domain Graph v1 (road, stations, milestone flags, green growth visualization backed by `ProgressEngine`).
- **Phase 4 — AI Brain MVP:** `+6` AI tables (`44` including account tables), Gemini/OpenAI adapters, AES-256-GCM secrets, Index-first Context, Single-flight queue, SSE streaming, Proposals + Ghost Preview + Audit Undo.
- **Phase 5 — Offline Sync, Multi-Client & Integrations:** `Outbox` + `Push/Pull` (`change_log.seq`) + Field-Group LWW on Web (`Dexie`), Android (`Capacitor`), Windows (`Electron` MIT), Browser Extension (`MV3 Cleanroom WXT`), Google Calendar OAuth 2.0.

---

## 4. Open Risks & Active Guardrails

| Risk / Constraint | Severity | Mitigation / Action Required |
|---|---|---|
| **Windows Sandbox Loopback & Turbopack Junction Behavior** | **Medium** | On Windows, run live PG integration tests (`127.0.0.1:5432`) and `pnpm build` (Turbopack `.next` junction creation) with `BypassSandbox: true`; keep `.env` untracked and never log secrets. |
| **Proprietary `widgetify-extension/` License** | **High (Legal)** | [`widgetify-extension/LICENSE`](../widgetify-extension/LICENSE) prohibits commercial use, redistribution, and derivative works. **Never** copy code, CSS, fonts, or assets from `widgetify-extension/`; Phase 5 extension must be 100% cleanroom WXT. |
| **Phase 4 & Phase 5 SQL Delta Fixes** | **Medium** | Phase 4 AI SQL (`09`) uses bare `ON DELETE SET NULL` on composite FKs with `user_id NOT NULL` (`ai_proposals`, `ai_memories`, `ai_audit_events`) — fix with PG15+ `ON DELETE SET NULL (<col>)`. Phase 5 calendar tables need `WHERE deleted_at IS NULL` unique indexes and typed `starts_at`/`ends_at` on `external_calendar_events`. |
| **`DESIGN.md` Token Polish for Phase 1B** | **Low** | Harmonize minor prose hex variations (`--border-subtle` `#DCE7E0` vs `#E2ECE6`; Now Line `#E09F3E` vs `#D97706`; dark mode semantic hover/accent variables) during Phase 1B Forest UI implementation. |
| **Windows Sandbox `pnpm` Behavior** | **Low** | Sandbox read restriction on `C:\Users\Saleh\.npmrc` emits a non-fatal `os error 5` warning; always run `pnpm install`/`add` with `BypassSandbox: true` on Windows. |
