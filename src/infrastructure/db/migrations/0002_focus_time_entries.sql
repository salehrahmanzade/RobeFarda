CREATE UNIQUE INDEX "uq_time_entries_running_user" ON "time_entries" USING btree ("user_id") WHERE "time_entries"."deleted_at" IS NULL AND "time_entries"."started_at" IS NOT NULL AND "time_entries"."ended_at" IS NULL AND "time_entries"."entry_kind" IN ('timer', 'focus_session');--> statement-breakpoint
CREATE INDEX "ix_time_entries_history" ON "time_entries" USING btree ("user_id","created_at","id") WHERE "time_entries"."deleted_at" IS NULL;
--> statement-breakpoint
-- Snapshot existing habits' available target configuration. Earlier, unrecorded
-- target edits cannot be inferred from the current activity row.
WITH seeded AS (
  INSERT INTO habit_target_versions (
    id, user_id, activity_id, effective_from, measurement, target_value, unit
  )
  SELECT gen_random_uuid(), activity.user_id, activity.id,
    (activity.created_at AT TIME ZONE COALESCE(
      (SELECT name FROM pg_timezone_names WHERE name = activity.habit_timezone),
      (SELECT name FROM pg_timezone_names WHERE name = owner.timezone),
      'Asia/Tehran'
    ))::date,
    COALESCE(activity.habit_measurement, 'boolean'), activity.habit_target_value, activity.habit_target_unit
  FROM activities AS activity
  JOIN app_users AS owner ON owner.id = activity.user_id
  WHERE activity.type = 'habit' AND activity.deleted_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM habit_target_versions AS target
      WHERE target.user_id = activity.user_id AND target.activity_id = activity.id AND target.deleted_at IS NULL
    )
  RETURNING *
), locked_owners AS MATERIALIZED (
  SELECT pg_advisory_xact_lock(hashtextextended(user_id::text, 0))
  FROM (SELECT DISTINCT user_id FROM seeded ORDER BY user_id) AS users
)
INSERT INTO change_log (user_id, entity_type, entity_id, related_entity_id, operation_kind, entity_revision, payload)
SELECT user_id, 'habit_target_version', id, activity_id, 'create', server_revision,
  jsonb_build_object('id', id, 'userId', user_id, 'activityId', activity_id,
    'effectiveFrom', effective_from, 'effectiveTo', effective_to, 'measurement', measurement,
    'targetValue', target_value, 'unit', unit, 'createdAt', created_at, 'updatedAt', updated_at,
    'deletedAt', deleted_at, 'serverRevision', server_revision)
FROM seeded
CROSS JOIN (SELECT count(*) FROM locked_owners) AS locks
WHERE locks.count > 0;
