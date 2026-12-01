# LifeOS — Software Architecture

**Status:** Active Foundation (Phase 0)  
**Architectural Style:** Strict Layered Modular Monolith on Next.js App Router + PostgreSQL 18 / Drizzle ORM

---

## 1. Modular Monolith Layer Boundaries

```text
src/
├── app/                 # Next.js Pages, Layouts, Route Handlers (HTTP boundary only)
├── components/          # React UI (DESIGN.md Canopy & Clarity, shadcn/ui, RTL-first)
├── application/         # Use Cases, Repository/UoW Ports, DTOs (sole write path)
├── domain/              # Pure Entities, Value Objects, ProgressEngine, Recurrence, DomainError
├── infrastructure/      # Concrete Adapters: db/ (Drizzle), sync/, ai/, calendar/, crypto/
└── shared/              # Pure Cross-Cutting: date-time/ (Jalali+IANA), schemas/, rtl/, ordering/
```

### Strict Dependency Direction Rules
| Layer | Allowed Dependencies | Strictly Forbidden |
|---|---|---|
| `src/shared/` | Standard TS/`Intl`, `zod`, lightweight pure Jalali math | `next/*`, `react`, `drizzle-orm`, `pg`, `domain/`, `application/`, `infrastructure/`, `app/`, `components/` |
| `src/domain/` | `src/shared/*`, `zod` | `next/*`, `react`, `drizzle-orm`, `pg`, `fs`, network I/O, `application/`, `infrastructure/`, `app/`, `components/` |
| `src/application/` | `src/domain/*`, `src/shared/*`, `zod` | `next/*`, `react`, `drizzle-orm`, `pg`, concrete `infrastructure/*` imports (use `*.port.ts`), `app/`, `components/` |
| `src/infrastructure/` | `src/application/*`, `src/domain/*`, `src/shared/*`, `drizzle-orm`, `pg`, Node crypto/SDKs | `react`, `next/navigation`, `components/`, `app/`, duplicating business/Progress math |
| `src/components/` | `react`, `src/shared/*`, UI primitives (`lucide-react`, `@radix-ui/*`) | `domain/` calculations, `application/`, `infrastructure/*`, `drizzle-orm`, physical RTL classes (`ml-*`/`mr-*`), `widgetify-extension/` |
| `src/app/` | `components/`, `application/`, `infrastructure/` (composition root), `shared/` | Business rules, Progress/Recurrence logic, raw SQL inside Route Handlers or React Server Components |

---

## 2. Unit of Work, `change_log.seq` & `server_revision` Transaction Pattern

Every state mutation — whether triggered by **Direct Mode UI**, **approved AI Proposal**, or **Offline Sync Push** — MUST execute through a `src/application/` Use Case wrapped in `UnitOfWork.withTransaction`:

1. **Tenant & Lifecycle Verification:** Assert `user_id` ownership and check target entity state (`deleted_at IS NULL` for active writes; explicit restore flow for tombstoned rows).
2. **Optimistic Concurrency Control (`server_revision`):**
   - Server owns `server_revision` (initial `1`), `updated_at`, and `change_log.seq` — clients never assign revisions or authoritative timestamps.
   - Updates/soft-deletes/restores atomically increment `server_revision = server_revision + 1` and verify `base_server_revision` when supplied.
3. **Global Monotonic Pull Cursor (`change_log.seq`):**
   - Inside the **exact same database transaction**, append a row to `change_log`:
     - `seq` (`bigserial PK` — note: canonical column is `seq`, not `cursor_seq` from early prose in `08`)
     - `user_id`, `entity_type`, `entity_id`, optional `related_entity_id` (for M:N `link`/`unlink`)
     - `operation_kind IN ('create', 'update', 'delete', 'restore', 'link', 'unlink')`
     - `entity_revision` (new `server_revision`), `payload` (JSON delta), `operation_id` (nullable FK to `sync_operations`)
4. **Sync Push Idempotency & Conflict Policy (Phase 5):**
   - Check `sync_operations(operation_id)` first; if already processed, return the stored ACK without re-applying.
   - Merge independent **Field Groups** (`Content`, `Scheduling`, `Completion`, `Relations`, `Habit Config`, `Lifecycle`, `Recurrence Override`). On conflicting edits against the same Field Group from a stale `base_server_revision`, resolve via server-ordered LWW (`server_revision`, never trusting raw `client_modified_at`) and persist an audit trail in `conflict_records`.
   - M:N changes synchronize as discrete `link` / `unlink` operations on junction rows (`deleted_at`, `server_revision`) — never whole-array replacement.
5. **Transactional Restore:**
   - Verify `user_id` ownership, check Partial Unique Indexes (`uq_life_area_active_name`, `uq_tag_active_name`), return `NAME_CONFLICT` (`409`) on active-name collision, clear `deleted_at` without auto-restoring soft-deleted parents, validate relations, increment `server_revision`, and emit `change_log` (`operation_kind = 'restore'`).

---

## 3. `DomainError` → HTTP API Contract

`src/domain/` throws typed `DomainError` subclasses containing `{ code, message, details? }`. Route Handlers in `src/app/api/**` map them deterministically to JSON responses (`{ error: { code, message, details? } }`):

| `DomainError.code` | HTTP Status | Trigger Examples |
|---|---|---|
| `VALIDATION_ERROR` | `400` | Invalid JSON or Zod HTTP request payload |
| `IMMUTABLE_TYPE_VIOLATION`, `INVALID_WEIGHT_SUM`, `INVALID_TIME_RANGE`, `CYCLE_DETECTED`, `INVALID_LIFECYCLE_TRANSITION` | `422` | Changing `Activity.type`, weights `!= 100%`, `ends_at <= starts_at`, DAG progress loop |
| `UNAUTHORIZED` | `401` | Missing or invalid App Auth session/context |
| `FORBIDDEN`, `TENANT_MISMATCH` | `403` | Cross-tenant entity/relation reference |
| `NOT_FOUND` | `404` | Missing entity or soft-deleted target outside restore endpoint |
| `REVISION_CONFLICT`, `NAME_CONFLICT`, `HABIT_TARGET_OVERLAP`, `DUPLICATE_OCCURRENCE`, `DUPLICATE_CHECKIN`, `AI_RUN_IN_PROGRESS` | `409` | Stale `server_revision`, active `LifeArea`/`Tag` name collision, GiST date overlap, duplicate `occurrence_key` / `habit_checkins`, concurrent single-flight AI run |
| `RATE_LIMITED` | `429` | Upstream or user quota limit reached |
| `PROVIDER_UNAVAILABLE` | `502` | Gemini / OpenAI / Google Calendar upstream failure |
| Unhandled internal error | `500` | Generic safe message (never expose stack traces or encrypted tokens/keys) |

---

## 4. Centralized `src/shared/date-time/` (Jalali + IANA Timezone)

- **Storage Contract:** Instants are persisted in PostgreSQL as `timestamptz` alongside explicit IANA `timezone` strings (`'Asia/Tehran'`, etc.). Calendar-day concepts (`activities.planned_for_date`, `habit_checkins.occurrence_date`, `habit_target_versions.effective_from/to`) use PostgreSQL `date`.
- **Four Independent Temporal Concepts:** `scheduled_at` (when planned to work), `due_at` (deadline), `planned_for_date` (`My Day`), and `time_blocks` (`starts_at`/`ends_at`) never overwrite one another; `is_all_day` protects full-day items across DST and timezone shifts.
- **Single Conversion Authority:** All Jalali ↔ Gregorian conversion, Saturday-first (`ش، ی، د، س، چ، پ، ج`) week indexing, local day-boundary cutoff for `Habit` auto-Missed detection (missing check-in only after local day ends; future days are never Missed), and `month_day_overflow_policy` (`'skip' | 'clamp_last_day'`) live **exclusively** in `src/shared/date-time/`.
- **Forbidden Pattern:** Never import `jalali-moment` / `moment-hijri` bloat or copy `btime-desktop`'s `.utc().add(3.5, 'hours')` hardcoded Tehran offset hack.

---

## 5. Auth, OAuth & BYOK Separation + AES-256-GCM

LifeOS isolates three independent credential flows (`Settings → Connections`):
1. **LifeOS App Auth:** In Phase 0/1, an `AuthContext` application port resolves the active local/personal `app_users.id` (preserving strict `user_id` tenant scoping across all queries and FKs without expanding `app_users` prematurely; `app_users` currently omits `password_hash` / refresh-token tables). Later phases plug JWT/Session or `openid email profile` behind the same `AuthContext` port.
2. **Google Calendar OAuth 2.0:** Separate OAuth flow (`calendar.readonly` in initial sync, `calendar.events` only for dedicated `LifeOS` calendar); encrypted tokens saved in `calendar_connections.encrypted_credentials`.
3. **AI Provider BYOK / Official OAuth:** Separate records in `ai_provider_connections` (`gemini_api`, `openai_api`, etc.); API keys encrypted server-side via **`AES-256-GCM`** using a master key outside PostgreSQL (`env` / KMS), returning only masked `secret_hint` (`...a8F2`) to UI. Browser cookies, user passwords, or unofficial session scraping are strictly prohibited.

---

## 6. Realtime Transport: SSE for AI + Polling/Cursor for Sync

Per [`AGENTS.md`](../AGENTS.md) §2 & §3, heavy WebSockets are **banned in MVP** (superseding WebSocket mentions in `docs/ai_native_lifeos_v0_2_0.md` §4):
- **AI & Living World Stream:** Next.js Route Handlers stream `LivingWorldEvent` JSON frames over **Server-Sent Events (`text/event-stream`)** (`ai.run.started`, `ai.entity.read`, `ai.proposal.preview`, `domain.change.committed`, `ai.run.finished`) from the single-flight per-user AI orchestrator.
- **Offline Sync Transport:** Standard HTTP `POST /api/sync/push` and `GET /api/sync/pull?since=<seq>` triggered on foreground focus, interval polling, or `domain.change.committed` SSE notifications.

---

## 7. Known SQL Schema Refinements (Phase 4 & Phase 5 Notes)

Before generating Phase 4 and Phase 5 Drizzle migrations, workers **must** apply these audited PostgreSQL fixes to the reference SQL drafts:

1. **CRITICAL Phase 4 Fix — Composite FK `ON DELETE SET NULL (<col>)` (`docs/ai_native_lifeos_v0_2_0.md` §6):**
   - `ai_proposals` (`FOREIGN KEY (user_id, conversation_id)`), `ai_memories` (`FOREIGN KEY (user_id, source_conversation_id)`), and `ai_audit_events` (`FOREIGN KEY (user_id, proposal_id)`) declare `user_id uuid NOT NULL` with bare `ON DELETE SET NULL`.
   - In PostgreSQL, bare `ON DELETE SET NULL` attempts to nullify **all** columns of a composite FK (including `user_id`), causing a `NOT NULL` error on parent delete.
   - **Required Migration Fix:** Use PostgreSQL 15+ column-scoped syntax (verified supported on local PostgreSQL 18.6):
     - `ON DELETE SET NULL (conversation_id)` on `ai_proposals`
     - `ON DELETE SET NULL (source_conversation_id)` on `ai_memories`
     - `ON DELETE SET NULL (proposal_id)` on `ai_audit_events`
   - Also in Phase 4: add `server_revision` / `deleted_at` sync parity where needed, add partial unique index `UNIQUE (user_id) WHERE is_default = true AND deleted_at IS NULL` on `ai_provider_connections`, and lead `ix_ai_messages_conv` with `user_id` (`(user_id, conversation_id, created_at ASC)`).
2. **Phase 5 Calendar Schema Refinements (`docs/schema-reference-v0.2.0.sql` lines 429–469):**
   - Replace non-partial `UNIQUE (user_id, provider, external_account_id)` on `calendar_connections` and `UNIQUE (connection_id, external_event_id)` on `external_calendar_events` with **Partial Unique Indexes** `WHERE deleted_at IS NULL` so soft-deleted calendar accounts/events can reconnect cleanly.
   - Promote `starts_at timestamptz`, `ends_at timestamptz`, `is_all_day boolean`, `summary text` onto `external_calendar_events` (matching `docs/lifeos_v0_2_0.md` §4) plus `server_revision` so SQL busy-slot range queries run indexed without JSONB extraction.
3. **Domain-Layer Constraints Beyond Raw SQL `CHECK`s (All Phases):**
   - Enforce `100%` weight sum validation per scope for `weighted_automatic` (`goals`, `roadmaps`, `projects`).
   - Enforce `activities.type === recurring_activity_groups.activity_type` when generating/linking recurring occurrences.
   - Default `milestones.manual_weight` to `50` in Zod/Domain when `completion_mode === 'hybrid'` and omitted (since `v0.2.0.sql` enforces `NOT NULL` without `DEFAULT 50`).

---

## 8. Multi-Client Reuse (`src/shared/` & `src/components/` → Electron & WXT)

To support Phase 5 **Windows Desktop (Electron MIT)** and **Browser Extension (MV3 Cleanroom WXT)** without duplicating core logic or design tokens:
- `src/shared/` contains zero Next.js, React, or PostgreSQL code — Web, Electron renderer, WXT extension popup/newtab/background, and Android Capacitor import the exact same Jalali/timezone utilities, Zod validators, LexoRank helpers, and sync payload types.
- `src/components/` depends only on React, Tailwind CSS + `DESIGN.md` CSS custom properties, Radix/`shadcn/ui`, Lucide icons, and `src/shared/*` — avoiding `next/navigation` or `next/link` inside shared UI components (pass navigation callbacks or thin Next-only wrappers in `src/app/`).
- **IP & License Hygiene:** Electron shell patterns come from MIT `btime-desktop/` (excluding its `+3.5h` date hack); WXT extension code is written 100% **cleanroom** with zero code, CSS, fonts, or assets copied from proprietary `widgetify-extension/`.
