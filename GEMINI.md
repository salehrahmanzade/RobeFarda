# GEMINI.md — LifeOS AI Coding Agent Entrypoint

> **Mandatory Pre-Read Protocol:** Before creating, editing, or deleting any file or running any schema/architecture command in `c:\Users\Saleh\Desktop\RobeFarda`, you **MUST** read:
> 1. [`AGENTS.md`](AGENTS.md) — Authoritative Constitution, Tech Stack, Domain Invariants & 6-Phase Roadmap
> 2. [`DESIGN.md`](DESIGN.md) — *Canopy & Clarity* Visual Language, Forest Botanical Tokens & Mandatory RTL Rules
> 3. [`docs/STATUS.md`](docs/STATUS.md) — Live Phase Progress, Verified Environment State & Open Risks

For deeper context, consult [`docs/PRD.md`](docs/PRD.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/adr/`](docs/adr/), and the micro `README.md` inside each `src/*` directory.

---

## The Twelve Iron Laws of LifeOS

1. **PostgreSQL + Drizzle is the Single Source of Truth:** Follow [`docs/schema-reference-v0.2.0.sql`](docs/schema-reference-v0.2.0.sql) (36 core tables) + [`docs/ai_native_lifeos_v0_2_0.md`](docs/ai_native_lifeos_v0_2_0.md) §6 (6 Phase 4 AI tables). Never replace relational truth with Markdown vaults, Git commits, or model memory.
2. **Pure `domain/` & `application/` Boundaries:** `src/domain/`, `src/application/`, and `src/shared/` must have **zero** imports from `next/*` or `react`. Never place business, Progress, or Recurrence logic inside React components or Route Handlers.
3. **Every Mutation Traverses `application/` + `change_log` Atomically:** Direct UI actions, approved AI proposals, and Sync pushes must run through `src/application/` Use Cases inside a single DB transaction that increments `server_revision` and inserts into `change_log` (`seq`).
4. **Strict Multi-Tenant Ownership & No Cascade Deletes:** Enforce `user_id`, `UNIQUE(user_id, id)`, and Composite FKs `(user_id, fk_id) ON DELETE RESTRICT` across core and all 14 M:N tables. `ON DELETE CASCADE` to `Activity` is forbidden; normal deletes set `deleted_at`.
5. **Unified Habit vs. Recurring Task/Todo Model:** `Activity.type` (`'task' | 'todo' | 'habit'`) is immutable. Habits are **one persistent row** in `activities` (`recurring_group_id IS NULL`) using `habit_checkins` and GiST non-overlapping `habit_target_versions`. `recurring_activity_groups` is strictly for `task`/`todo` with deterministic `occurrence_key` (no `rule_version`) and `is_detached`.
6. **Three Independent Lifecycle Axes:** `completion_state`/`status`, `archived_at`, and `deleted_at` are strictly separate. `Progress = 100` never auto-completes `status`. `Cancelled`, `Soft Deleted`, and `Open + Archived` leave active Progress; `Completed + Archived` stays counted.
7. **Deterministic Progress Engine (Zero Double Counting):** `automatic` uses flat `SELECT DISTINCT activity_id` across the reachable DAG; `weighted_automatic` validates 100% weight sum per scope; `hybrid` milestones combine `manual_weight` and automatic progress.
8. **Centralized Timezone & Jalali Layer (`src/shared/date-time/`):** Store all instants as `timestamptz` + IANA `timezone` (`scheduled_at`, `due_at`, `planned_for_date`, and `time_blocks` remain independent). Never scatter Jalali conversions or copy `btime-desktop`'s hardcoded `+3.5h` offset hack.
9. **AI Proposes, User Authorizes; Direct Mode Always Works:** 100% of LifeOS must work without AI. AI has zero direct SQL access—only allowlisted tools, `ai_proposals` visual Ghost Previews (`✨ پیشنهاد AI`), explicit user approval, and `ai_audit_events` (`undo_plan`).
10. **Strict Auth Separation & AES-256-GCM Secrets:** App Auth, Google Calendar OAuth 2.0, and AI Provider BYOK/OAuth are separate flows. Never store browser cookies, passwords, or unofficial sessions; encrypt API keys/tokens with AES-256-GCM outside PostgreSQL and never leak secrets in logs or prompts.
11. **RTL Botanical UI & Strict TypeScript:** Follow [`DESIGN.md`](DESIGN.md) (`ms-*`/`me-*`/`start-0`/`end-0`, `Vazirmatn` + `Inter`, `tabular-nums`, Jalali-first UI). Enforce `strict: true`, zero `any`, zero placeholder handlers, and pass `pnpm typecheck`, `pnpm lint`, and `pnpm test` before handoff.
12. **Cleanroom IP & Anti-Overengineering Guardrails:**
    - **PROHIBITED:** Never copy **any** code, CSS, fonts, icons, or assets from [`widgetify-extension/`](widgetify-extension/LICENSE) (**proprietary / non-commercial license**). Build Phase 5 browser extension 100% cleanroom with WXT.
    - **ALLOWED WITH ATTRIBUTION:** Adapt MIT architectural patterns from [`synapse-os/`](synapse-os/LICENSE) and Electron shell patterns from [`btime-desktop/`](btime-desktop/LICENSE).
    - **NO OVERENGINEERING:** No separate NestJS server, Microservices, Kubernetes, Redis, BullMQ, CRDTs, Event Sourcing, heavy WebSockets (use SSE for AI + Cursor/Polling for Sync), Local open-weight LLMs, Vector DBs, or SaaS Org/RBAC in MVP.
