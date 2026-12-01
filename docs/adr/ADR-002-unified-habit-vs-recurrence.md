# ADR-002: Unified Habit Persistence vs. Recurring Task/Todo Occurrences

**Status:** Accepted  
**Date:** 2026-12-01  
**Context:** [`docs/lifeos_v0_2_0.md`](../lifeos_v0_2_0.md) §1.1 & §1.4, [`docs/schema-reference-v0.2.0.sql`](../schema-reference-v0.2.0.sql) lines 207–377

## Context
In v0.1.0 drafts (`01`, `05`), recurring generation treated all repeating items as spawned `Activity` rows, colliding with `habit_checkins` and `habit_target_versions` pointing to a single `activity_id`. Meanwhile, `occurrence_key` included `rule_version`, creating duplicate occurrences whenever a recurring rule was edited.

## Decision
1. **Shared `activities` Table with Immutable `type`:**
   - `activities.type IN ('task', 'todo', 'habit')` is immutable after creation. Changing type requires soft-deleting the prior record and creating a new UUID without auto-migrating links/history.
2. **Habits = Single Persistent Row + Check-ins + Non-Overlapping Target Versions:**
   - Enforced at DB level: `CHECK (type <> 'habit' OR recurring_group_id IS NULL)`.
   - Schedule rule lives on `activities.habit_schedule_rule` (`jsonb`) + `habit_timezone`.
   - Daily logs live in `habit_checkins` (`is_completed` — Completed or Missed only, **no Skipped**; `occurrence_date` separate from `recorded_at`; optional `recorded_value`; unique active `(activity_id, occurrence_date) WHERE deleted_at IS NULL`; future days never Missed; past unlogged local days evaluate as Missed).
   - Target evolution lives in `habit_target_versions` protected by PostgreSQL `EXCLUDE USING gist (user_id WITH =, activity_id WITH =, daterange(effective_from, COALESCE(effective_to, 'infinity'::date), '[)') WITH &&) WHERE (deleted_at IS NULL)`.
3. **Recurring `task`/`todo` = `recurring_activity_groups` + Independent Occurrence Rows:**
   - `recurring_activity_groups.activity_type IN ('task', 'todo')`, supporting `calendar_system IN ('gregorian', 'jalali')` and `month_day_overflow_policy IN ('skip', 'clamp_last_day')`.
   - Generated occurrences are independent `activities` rows with deterministic `occurrence_key` derived from `(recurring_group_id, nominal_local_datetime)` **without `rule_version`**.
   - Single-occurrence edits set `is_detached = true` and track modified fields in `overridden_fields jsonb`; `"This and following"` updates never overwrite detached or non-`open` rows, and cancelled occurrences are never regenerated as `open`.

## Consequences
- **Positive:** Prevents generating ~365+ redundant rows/year per habit, gives instant streak/heatmap & historical target queries, and prevents duplicate recurring tasks upon rule edits.
- **Negative:** Application layer must explicitly enforce `activities.type === recurring_activity_groups.activity_type` and maintain `habit_target_versions` date continuity.
