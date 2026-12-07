# LifeOS — Product Requirements Document (PRD)

**Version:** 0.2.0 (Synchronized with `AGENTS.md`, `DESIGN.md`, and `schema-reference-v0.2.0.sql`)  
**Principle:** *Your Goals Should Drive Your Daily Actions.*

---

## 1. Product Vision & Philosophy

**LifeOS** is a **goal-driven, offline-capable, AI-native personal life management system** (`Personal-first`, architected from day one for clean multi-user expansion via `user_id` and Composite Tenant FKs).

- **Persian-First & RTL Ergonomics:** Built natively for Persian (`fa-IR`), `RTL` layout direction, and the **Jalali (شمسی)** calendar (`ش، ی، د، س، چ، پ، ج`) alongside seamless `LTR` and Gregorian/IANA timezone support.
- **Visual Identity:** The shared workspace follows the RobeFarda showcase, with calm surfaces, compact summaries, clear Persian RTL and botanical accents. The goal experience uses the Living World concepts for a landscape with parallel routes, Project flags and Milestone checkpoints, paired with a structured Roadmap view. Both use the themes, responsive shell and shared components defined in [`DESIGN.md`](../DESIGN.md).
- **PostgreSQL as Single Source of Truth:** Domain data, account sessions, sync state and AI proposals/audit logs live in PostgreSQL. The target is 44 tables across core, accounts and AI.

---

## 2. Dual Equal Interaction Modes

LifeOS never forces users into AI usage and never locks AI-created entities away from manual editing.

### A. Direct Mode (100% Full Manual Capability)
Every feature works completely offline or without AI provider credentials:
- **Strategic Hierarchy:** `LifeArea`, `Vision`, `Goal`, `Roadmap` (parallel paths under a Goal), `Milestone`, and `Project` (independent or linked to Goals/Milestones).
- **Zero-Friction Capture:** Creating an `Activity` requires only `title` (`type` defaults to `'todo'`). Creating a `Note` defaults to `note_kind = 'note'` (with `'inbox'` for quick uncategorized capture) and can be promoted (`converted_activity_id`) without deleting the original note.
- **Daily Execution:** `Today` / `My Day` (`planned_for_date`), lightweight checklist `activity_steps`, independent `scheduled_at` and `due_at`, `sort_key` drag-reordering, `TimeBlock` calendar slots, and Forest-style `TimeEntry` focus sessions (`manual`, `timer`, `focus_session`).
- **Habit & Recurrence:** Single persistent `Habit` rows with daily `habit_checkins` (Completed/Missed, Backfill, no Skipped) and versioned `habit_target_versions`; separate `recurring_activity_groups` for `task`/`todo` occurrences with Jalali/Gregorian support and `is_detached` single-occurrence overrides.

### B. AI-First Mode (Structured Proposal & Explicit Approval)
- **Context-Aware Coach Bar:** Global Command/Coach Bar passes current page entity context (`context_entity_type`, `context_entity_id`) to the AI Orchestrator.
- **Index-First Context (`<2.5k` tokens):** Sends a compact active domain snapshot and reads deeper details only via allowlisted Read Tools (`get_goal_tree`, `get_progress_breakdown`, `get_habit_stats`, etc.). The LLM never guesses progress numbers.
- **Clarify → Propose → Visual Preview → Approve → Apply:**
  1. Asks at most 1–2 concise clarifying questions when critical ambiguity exists (never ceremonial questions for optional fields).
  2. Outputs a structured `AIProposal` (`ai_proposals`) instead of mutating core tables.
  3. Renders proposed structures in the Living World or inspector preview using a dashed outline, a soft tint and the explicit label «پیشنهاد هوش مصنوعی» defined in [`DESIGN.md`](../DESIGN.md).
  4. User edits, unchecks items, approves, or rejects.
  5. Approved mutations verify `base_server_revision`, execute atomically through `src/application/` Use Cases, append `change_log.seq`, and write an `ai_audit_events` record containing a compensating `undo_plan`.
- **Prompt Injection Defense:** `notes` text and external calendar event payloads are explicitly fenced as untrusted data inside prompts.

---

## 3. Core Data Model (`36` v0.2.0 Core Tables + `6` Phase 4 AI Tables)

Authoritative schemas: [`docs/schema-reference-v0.2.0.sql`](schema-reference-v0.2.0.sql) and [`docs/ai_native_lifeos_v0_2_0.md`](ai_native_lifeos_v0_2_0.md) §6 (with Phase 4/5 SQL refinements tracked in [`docs/ARCHITECTURE.md`](ARCHITECTURE.md)).

| Domain Area | Tables (`44` Total) | Key Design Invariants |
|---|---|---|
| **Tenant & Taxonomy (3)** | `app_users`, `life_areas`, `tags` | `user_id` ownership, `UNIQUE(user_id, id)`, active-only `lower(name)` unique indexes (`WHERE deleted_at IS NULL`) |
| **Account Infrastructure (2)** | `account_sessions`, `account_attempts` | Revocable hashed session tokens and database-backed attempt limits |
| **Strategy & Structure (5)** | `visions`, `goals`, `roadmaps`, `milestones`, `projects` | `Goal → Roadmap` and `Roadmap → Milestone` structural (`1:N`); `Vision`, `Goal`, `Project` independent; `ON DELETE RESTRICT` |
| **Execution & Habits (6)** | `recurring_activity_groups`, `recurrence_rule_versions`, `activities`, `activity_steps`, `habit_target_versions`, `habit_checkins` | Immutable `Activity.type` (`task`/`todo`/`habit`); Habits stay single row (`recurring_group_id IS NULL`) with GiST non-overlapping targets; Recurrence strictly for `task`/`todo` |
| **Time & External Calendar (4)** | `time_blocks`, `time_entries`, `calendar_connections`, `external_calendar_events` | `TimeBlock` (`ends_at > starts_at`) separate from actual `TimeEntry` focus logs; MVP Google Calendar `one_way_in` + dedicated `LifeOS` outbound calendar |
| **Notes & Capture (1)** | `notes` | `note_kind IN ('note','idea','journal','inbox')`, `is_pinned`, `converted_activity_id` |
| **M:N Junctions (14)** | `goal_visions`, `goal_life_areas`, `project_goals`*, `project_milestones`*, `activity_goals`*, `activity_projects`*, `activity_milestones`*, `activity_visions`, `activity_life_areas`, `activity_tags`, `note_tags`, `note_projects`, `note_goals`, `note_life_areas` | All 14 carry `user_id`, Composite FKs `(user_id, fk) ON DELETE RESTRICT`, `deleted_at`, `updated_at`, `server_revision` (*5 weighted tables carry `weight`) |
| **Offline Sync & Audit (3)** | `sync_operations`, `change_log`, `conflict_records` | Idempotent `operation_id`, global monotonic `change_log.seq` cursor, Field-Group LWW conflict audit |
| **Phase 4 AI Brain (6)** | `ai_provider_connections`, `ai_conversations`, `ai_messages`, `ai_proposals`, `ai_memories`, `ai_audit_events` | Encrypted BYOK/OAuth secrets (`AES-256-GCM`), single-flight runs, proposal state machine, `undo_plan` |

### Key Spec Precedence Resolutions
Per [`AGENTS.md`](../AGENTS.md) §2, `schema-reference-v0.2.0.sql` + `AGENTS.md` override older `00`–`07` drafts and prose drifts in `08`:
- `change_log` uses `seq` (`bigserial PK`) and `operation_kind IN ('create','update','delete','restore','link','unlink')`.
- `notes` uses `note_kind` and `converted_activity_id` (with 4 SQL M:N tables: `note_tags`, `note_projects`, `note_goals`, `note_life_areas`).
- `activities` uses `overridden_fields jsonb`, `is_starred`, `priority (0..3)`, `habit_timezone` (no `workflow_status` column in v0.2.0 SQL).
- `time_entries` uses `entry_kind`, `target_duration_seconds`, `focus_status`, `distraction_count`.
- `habit_checkins` uses `recorded_value` (optional) and `note`.

---

## 4. MVP Scope & Anti-Overengineering Boundaries

### Approved MVP Stack
- **Fullstack & API:** Next.js (App Router) + React + TypeScript (`strict: true`, zero `any`) + Route Handlers + Zod
- **Database:** PostgreSQL 18 + Drizzle ORM
- **UI:** Tailwind CSS + `shadcn/ui` + Lucide Icons + bundled `@fontsource/vazirmatn` & `@fontsource/inter`
- **Streaming & Sync:** SSE / HTTP Streaming for AI responses; Outbox + HTTP Push/Pull over `change_log.seq` for Sync
- **AI Providers:** Official Gemini & OpenAI APIs (BYOK / official OAuth, AES-256-GCM encrypted)
- **Phase 5 Clients:** Web (`IndexedDB + Dexie`), Android (`Capacitor + SQLite`), Windows (`Electron` MIT shell via `btime-desktop` pattern + `SQLite`), Browser Extension (`MV3 Cleanroom WXT + IndexedDB` — zero code from proprietary `widgetify-extension`)

### Explicitly Forbidden in MVP
- Separate **NestJS** server, **Microservices**, **Kubernetes**, **Redis**, **BullMQ**, or Message Brokers
- **CRDTs** or **Event Sourcing**
- Heavy **WebSocket** server for global state sync (use SSE for AI + Cursor/Polling for Sync)
- **Local open-weight LLMs** or **Vector DB / Embeddings** before proven need
- Multi-tenant **SaaS Organizations / RBAC** (preserve `user_id` + Composite FKs only)

---

## 5. Six-Phase Execution Roadmap (`AGENTS.md` §7)

| Phase | Scope & Exit Criteria |
|---|---|
| **Phase 0: Foundation** | Next.js + Drizzle + PostgreSQL 18 + Zod bootstrap; 36-table v0.2.0 schema & migration; centralized `src/shared/date-time/` (Jalali + IANA TZ) with unit tests |
| **Phase 1: Core Domain & Vertical Slice** | Application Use Cases + real Direct Mode CRUD UI for `LifeArea`, `Vision`, `Goal`, `Roadmap`, `Milestone`, `Project`, `Activity`, `Note` + 14 M:N links + Lifecycle/Restore tests |
| **Phase 2: Execution & Planning** *(Next)* | `Today` (Tasks / Todos / Habits), `activity_steps`, `Habit Check-in` (auto-Missed & Backfill), `Recurrence` engine (`is_detached`, Jalali/Gregorian, overflow policy), Daily/Weekly Planner, `TimeBlock` & `TimeEntry` Forest focus timer |
| **Phase 3: Progress & Living World v1** | Pure `ProgressEngine` (`automatic` DISTINCT deduplication, `weighted_automatic` 100% validation, `hybrid` milestones, cycle detection) + Knowledge Hub v1 (`Domain Graph` + `Progress Landscape`: road, station, flag, growth tiers) |
| **Phase 4: AI Brain MVP** | 6 AI tables migration (with PG15+ `ON DELETE SET NULL (<col>)`), Gemini/OpenAI adapters, Index-first Context Builder, Single-flight queue, SSE streaming, 5 MVP skills (`capture`, `goal-coach`, `roadmap-architect`, `daily-weekly-planner`, `reviewer`) + `insight-analyst`, Proposals + Ghost Preview + Undo |
| **Phase 5: Offline Sync, Clients & Integrations** | Outbox + Push/Pull (`change_log.seq`) + Field-Group LWW on Web (`Dexie`), Android (`Capacitor`), Windows (`Electron` MIT), Browser Extension (`MV3 Cleanroom WXT`), Google Calendar OAuth 2.0 (`one_way_in` + `LifeOS` outbound) |
