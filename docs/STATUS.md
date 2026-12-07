# LifeOS — Live Engineering Status

**Last Updated:** 2026-12-06
**Active Phase:** `Phase 3 (Progress & Living World v1) — Complete` → **Next:** `Phase 4 (AI Brain MVP)`
**Target Database Footprint:** `36` core tables + `2` account tables → `44` with Phase 4 AI Extension

## Architecture and account hardening

- Migration `0001_accounts` adds credential hashes, sessions and auth attempt counters. Web registration, sign-in, sign-out and profile editing use the account API. The test user header has no authority outside test mode. Existing personal records keep their owner ID and are adopted locally via `auth:adopt-personal`.
- Goals and Projects batch their relation reads. Goal creation with its initial links rolls back as one unit. Progress lists index each snapshot once. Today fetches day and open subsets and loads inactive records on demand. Workspace date uses the profile timezone.
- Sorted lists accept `cursor` plus `cursorId` for stable pagination across equal ranks. Existing change-log writers serialize cursor allocation by user until commit. Sync bootstrap, retention and field-group reconciliation still require Phase 5 work.
- Open work includes query plans on longitudinal data, scoping Progress snapshots by root, dedicated native credentials and production account recovery and email verification. See [ADR-006](adr/ADR-006-account-boundary-and-client-growth.md).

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

---

## 5. Phase 2 — Vertical Slice 2: Recurrence Engine (Complete)

| Deliverable / Gate | Status | Verified Details |
|---|---|---|
| **Jalali & Gregorian Date-Time / Overflow** | **Done** | `src/shared/date-time/timezone.ts` (`resolveLocalDateTimeUtc` handling DST spring-forward gaps & fall-back earlier-instant resolution across IANA timezones) & `src/shared/date-time/recurrence.ts` (`gregorian` + `jalali` calendar math, Saturday-first vs Monday-first week indexing, `skip` vs `clamp_last_day` including leap `Esfand 30` and `Feb 29`) |
| **Contracts, Domain Policies & Use Cases** | **Done** | `src/shared/contracts/recurrence.ts` (`task`/`todo`-only schemas + optional rule snapshot fields), `src/domain/entities/activities.ts`, `src/domain/policies/recurrence.ts` (`buildDeterministicOccurrenceKey` independent of `rule_version`, `resolveRuleVersionContext`/`buildRuleVersionSnapshot` isolating per-version `timezone`/`calendarSystem`/`monthDayOverflowPolicy`, descending-precedence `planGroupHorizonOccurrences` so earlier-boundary edits supersede later older versions), `src/application/use-cases/activities/activities.ts` (`is_detached` + `overridden_fields` on single edits and explicit user `softDeleteActivity`), `src/application/use-cases/activities/recurrence.ts` (`createRecurringGroup`, `listRecurringGroups`, `getRecurringGroup`, incremental + locked `generateRecurringOccurrences`, `editRecurringFollowing` supporting `09:00 -> 10:00 -> 09:00` rule-pruned restoration while preserving user deletes/detached/terminal/past rows and rejecting past boundaries with `422 INVALID_TIME_RANGE`, `cancelRecurringFollowing`, `stopRecurringGroup`, non-cascading `softDeleteRecurringGroup`/`restoreRecurringGroup` with atomic `change_log` writes) |
| **Drizzle Repos, API & Live PG Tests** | **Done** | `src/infrastructure/repositories/drizzle-recurrence.repository.ts` (`lockById` using `SELECT ... FOR UPDATE`), `drizzle-execution.repositories.ts` (`listByRecurringGroup`, `listByRecurringGroupAndKeys`, `findLastSortKey`, `isDetached`/`overriddenFields`/`generatedByRuleVersion`), `src/shared/api/client.ts` (`apiClient.recurrenceGroups`), `7` REST route files under `src/app/api/v1/recurrence-groups/`, plus live PG `recurrence.integration.test.ts` (including `09->10->09`, earlier-boundary supersede, past `422` guard, timezone/calendar snapshot isolation, and concurrent `Promise.all` generation) & `recurrence-api.integration.test.ts` |
| **Direct Mode Recurrence UI (`/today`)** | **Done** | `src/components/features/today/recurrence-helpers.ts`, `recurrence-panel.tsx` (explicit past-occurrence history guard disabling forward mutations on past items while keeping single-occurrence edits active), `today-quick-capture.tsx` («تکرارشونده» creator for `task`/`todo`), `today-activity-card.tsx` («تکراری» / «جداشده» & Jalali scheduled badge), `today-activity-inspector.tsx` («فقط همین نوبت», «این نوبت و آینده», «لغو این نوبت و آینده», «توقف گروه»), and `today-workspace.tsx` (collapsible recurring groups manager) |
| **Verification (`typecheck`, `lint`, `test`, `build`)** | **Passed** | TypeScript, ESLint, and the production build passed. Vitest passed **`173/173` tests across `25` files**, including live PostgreSQL repository and API integration tests. |

- Wall-clock occurrence keys remain unique across timezone changes during rolling generation. Rules with a count limit count each key once across versions.
- The recurrence engine marks rows it prunes so it can restore their existing IDs when a later rule brings them back. Manual deletions remain distinct.
- Recurrence transactions finish entity writes before appending change-log records to keep lock ordering consistent with ordinary activity writes. No schema migration was needed.

---

## 6. Phase 2 — Vertical Slice 3: Daily/Weekly Planner & TimeBlock

- `/planner` supports Jalali day and Saturday-first week views with the account's IANA timezone. Desktop displays the timeline and mobile displays an agenda. Generated recurring occurrences appear as individual activities.
- TimeBlock CRUD, cancellation and restoration use the existing table, scoped API requests, revision checks, and transactional `change_log` writes. A block may stand alone or link to an activity. Blocks show independently of `scheduled_at`, `due_at` and `planned_for_date`.
- Timed reservations use half-open UTC intervals. All-day reservations use civil dates in the block's stored timezone so they stay on the chosen calendar day when the owner's display timezone changes. Overlaps are displayed and allowed.
- Verified with TypeScript, ESLint, a production build, and **180 tests across 27 files**. The live PostgreSQL API suite covers authorization, concurrent edits, lifecycle, DST and recurring activity projection. No new migration was needed.

## 7. Phase 2 — Vertical Slice 4: Actual Time, Focus and Habit Targets

- `/focus` and the Today activity inspector provide manual time entry, a stopwatch and a Forest-style countdown. PostgreSQL persists one active timer per account. Reloading the page resumes the display from its stored start time. The target is a countdown checkpoint and explicit stop records actual elapsed time. Ending early records a focus session as abandoned while keeping the elapsed time in history.
- TimeEntry history supports filtering by activity, manual corrections, notes, soft delete and restore. Session mutations use revision checks and write the change log in the same transaction. Starting and stopping can be retried without creating a duplicate entry. Planner reservations and activity schedule fields are independent of TimeEntry.
- Habit target changes apply from the habit's current local date. Same-day changes revise that day's version. Changes on later dates close the prior period and open a new one. The inspector shows the target in effect on the selected date and reports monthly and yearly Jalali check-ins using the existing habit day status rules.
- Migration `0002_focus_time_entries` adds the active-timer uniqueness and history indexes and snapshots the available target configuration for existing habits without target history. Earlier target edits absent from the database cannot be reconstructed.
- Phase 2 verification covers all four slices. TypeScript, ESLint, the production build and **184 tests across 28 files** passed, including live PostgreSQL tests for account boundaries, timer concurrency, actual time vs reservations, habit target continuity and leap-year reports.

## 8. Phase 3 — Knowledge Hub and Living World v1

- Open `/knowledge` from the navigation or “نمای سرزمین” on a goal. Terrain, ordered route lists and an explorable domain graph share one authenticated projection. Graph search includes independent nodes, with life-area and status filters, branch disclosure and focus navigation.
- The summit, routes, stations and flags read the same ProgressEngine used by the rest of the app. Each route grows vegetation at the documented thresholds of 0, 40 and 85 percent. A project shared by two milestones appears at both locations. Its identity, status and contribution to automatic goal progress remain canonical.
- The inspector shows real neighbors, calculation mode, status and next open activity. Completing an open task or todo uses the existing revision-checked Activity API. The world refreshes after the write, on foreground return and on a 30-second visible-tab poll. A user-scoped change-log and habit-local-day token avoids rebuilding an unchanged world.
- PostgreSQL supplies a repeatable-read snapshot. Entity labels, edges and progress are consistent across concurrent edits. Invalid weights are surfaced on affected nodes. No schema migration is necessary. The v1 reader loads one account's graph per changed snapshot. Benchmark larger accounts before choosing a root-scoped or paginated projection.
- TypeScript, ESLint, production build and all 196 tests across 30 files passed. Authenticated PostgreSQL tests cover shared activity deduplication, invalid weights, tenant boundaries, tombstones and habit-local midnight. A production Chromium check exercised a two-route goal at widths from 375 to 1440 px, activity completion, progress propagation, graph traversal, mobile sheets, reduced motion and both themes.
- The approved design pass added the shared forest navigation, a full-height desktop terrain, a goal picker in the map heading and synchronized progress overlays. Dense routes use the road and bridge anchors, with grouped markers for additional stops. The final suite passed 198 tests across 31 files. Chromium verified the terrain at 1280 × 720, 1440 × 900 and 1917 × 866, plus mobile, goal switching, both alternate views and opening a grouped marker. The design pass required no schema migration.

<details>
<summary>Living World illustration sources</summary>

The approved desktop redesign uses `public/world/roadmap-terrain.webp` and `public/world/roadmap-cover.webp`. The terrain contains the stone roads, bridge and castle. The UI draws progress tint, luminous flags and interactive labels separately. The prompt below describes the initial Phase 3 terrain, which the approved redesign replaced.

**Terrain prompt**

Landscape only, landscape 3:2, premium illustrated 2.5D alpine valley for a Persian personal goal roadmap. Beautiful sunlit painterly miniature, atmospheric sage and teal mountain layers, distinctive illuminated rocky summit at 75% width 20% height, misty pale blue sky, sunlit green grassy open stepped meadows winding up from lower left foreground to upper right, a clear turquoise river in the lower valley, tiny wooden bridge, framing spruce forests, small wildflowers and detailed rocks. Sophisticated art direction, hillside detail strongest at edges, broad open middle for overlaying real route lines and station buttons. Stable elevated camera. No people, text, buildings with text, flags, icons, UI, panels or markers. Hopeful morning light.

**Vegetation prompt**

A botanical game-environment sprite sheet with exactly three isolated vegetation clusters arranged in three equal-width columns centered at x=16.7%, 50%, 83.3%, on a genuinely transparent background. Wide horizontal canvas. Lots of empty transparent space between objects, all fully inside their own third. LEFT: tiny seedling, two vivid green leaves with a few grass blades. CENTER: a miniature young alpine pine tree on a tuft of grass, soft foliage. RIGHT: lush pair of small leafy alpine trees beside a modest patch of white and golden meadow flowers. Three-quarter aerial view, warm sunlight from upper left, sophisticated tactile painted 2.5D alpine valley illustration. A little contact shadow at the foot of each plant only. All three cluster bases aligned at same height. No tiles, no disks, no pedestals, no frames, no symbols, no text or UI.

</details>

## 9. Exact Next Step & Roadmap Milestones

- **Immediate Next Step:** Begin the Phase 4 provider and read-only context slice with the authenticated account boundary and allowlisted tools.
- **Phase 4 — AI Brain MVP:** `+6` AI tables (`44` including account tables), Gemini/OpenAI adapters, AES-256-GCM secrets, Index-first Context, Single-flight queue, SSE streaming, Proposals + Ghost Preview + Audit Undo.
- **Phase 5 — Offline Sync, Multi-Client & Integrations:** `Outbox` + `Push/Pull` (`change_log.seq`) + Field-Group LWW on Web (`Dexie`), Android (`Capacitor`), Windows (`Electron` MIT), Browser Extension (`MV3 Cleanroom WXT`), Google Calendar OAuth 2.0.

---

## 4. Open Risks & Active Guardrails

| Risk / Constraint | Severity | Mitigation / Action Required |
|---|---|---|
| **Windows Sandbox Loopback & Turbopack Junction Behavior** | **Medium** | On Windows, run live PG integration tests (`127.0.0.1:5432`) and `pnpm build` (Turbopack `.next` junction creation) with `BypassSandbox: true`; keep `.env` untracked and never log secrets. |
| **Proprietary `widgetify-extension/` License** | **High (Legal)** | [`widgetify-extension/LICENSE`](../widgetify-extension/LICENSE) prohibits commercial use, redistribution, and derivative works. **Never** copy code, CSS, fonts, or assets from `widgetify-extension/`; Phase 5 extension must be 100% cleanroom WXT. |
| **Phase 4 & Phase 5 SQL Delta Fixes** | **Medium** | Phase 4 AI SQL (`09`) uses bare `ON DELETE SET NULL` on composite FKs with `user_id NOT NULL` (`ai_proposals`, `ai_memories`, `ai_audit_events`) — fix with PG15+ `ON DELETE SET NULL (<col>)`. Phase 5 calendar tables need `WHERE deleted_at IS NULL` unique indexes and typed `starts_at`/`ends_at` on `external_calendar_events`. |
| **Adopt revised design specification** | **Open** | [`DESIGN.md` v2.1](../DESIGN.md) records the approved visual references and the target tokens, mobile shell and component behavior. Existing CSS and screens still reflect the Phase 1 implementation. Align shared tokens and components against the Today desktop/mobile examples while building Phase 2. Validate the Living World and structured Roadmap against a populated goal with parallel routes in Phase 3. |
| **Windows Sandbox `pnpm` Behavior** | **Low** | Sandbox read restriction on `C:\Users\Saleh\.npmrc` emits a non-fatal `os error 5` warning; always run `pnpm install`/`add` with `BypassSandbox: true` on Windows. |
