# ADR-003: Offline Sync via Outbox, `change_log.seq`, Tombstones & Field-Group LWW

**Status:** Accepted  
**Date:** 2026-12-01  
**Context:** [`docs/06-sync-concurrency.md`](../06-sync-concurrency.md), [`docs/lifeos_v0_2_0.md`](../lifeos_v0_2_0.md) §1.2, [`docs/schema-reference-v0.2.0.sql`](../schema-reference-v0.2.0.sql) lines 500–744

## Context
LifeOS will run across offline-capable Web (`Dexie`), Android (`Capacitor + SQLite`), Windows (`Electron + SQLite`), and Browser Extension (`MV3 + IndexedDB`) clients. Users expect "newer changes win" without losing unrelated edits, duplicating M:N links, or resurrecting deleted rows — while rejecting CRDT/Event Sourcing complexity for MVP.

## Decision
1. **Transactional `change_log` Pull Cursor (`seq`):**
   - Every committed mutation (UI, AI approval, Sync push) increments the entity's `server_revision` (for per-row Optimistic Concurrency Control) and appends a row to `change_log` (`seq bigserial PK`, `operation_kind IN ('create','update','delete','restore','link','unlink')`, `related_entity_id`) inside the **same database transaction**.
   - Clients pull deterministically using `WHERE user_id = $1 AND seq > $lastSeq` and advance their local cursor only after local DB commit.
2. **Idempotent Push (`sync_operations`) & Field-Group LWW:**
   - Clients generate UUIDv4 entity IDs and mutation `operation_id`s offline in an Outbox queue (preserving parent-before-child ordering).
   - Server checks `sync_operations(operation_id)` first for idempotency.
   - Concurrent edits to different **Field Groups** (`Content`, `Scheduling`, `Completion`, `Relations`, `Habit Config`, `Lifecycle`, `Recurrence Override`) merge cleanly; same-group conflicts resolve via server-ordered revision rules (never trusting `client_modified_at` alone due to clock skew) and preserve audit snapshots in `conflict_records`.
3. **Universal Tombstones, Discrete M:N Sync & LexoRank Ordering:**
   - Core tables, `tags`, `habit_checkins`, `time_blocks`, `time_entries`, and all 14 M:N tables carry `user_id`, Composite FKs (`ON DELETE RESTRICT`), `deleted_at`, `updated_at`, and `server_revision`.
   - M:N relations sync as discrete `link`/`unlink` operations (never whole-array replacement).
   - List ordering uses fractional-indexing strings (`sort_key varchar(64)` default `'a0'`) so reordering updates one row rather than renumbering entire lists.

## Consequences
- **Positive:** Deterministic offline sync without CRDT/Event Sourcing overhead, zero ghost deletes, and conflict-free drag-and-drop ordering.
- **Negative:** Requires strict discipline so every DB mutation passes through `src/application/` Unit of Work and writes to `change_log` (including Phase 4/5 tables once synced).
