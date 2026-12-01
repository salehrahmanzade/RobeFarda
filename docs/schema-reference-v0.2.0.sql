-- ============================================================================
-- LifeOS PostgreSQL Reference Schema — v0.2.0 (Post-Amendment 08)
-- Date: 2026-11-28
-- Status: Migration-Ready Reference Schema
--
-- Key Fixes & Enhancements over v0.1.0:
--   1. Unified Habit Model: Habit is a single persistent Activity row +
--      habit_checkins + non-overlapping habit_target_versions (GiST exclusion).
--      RecurringActivityGroup is strictly for task/todo occurrences.
--   2. Complete Offline Sync & Pull: Added global monotonic `change_log`,
--      `deleted_at` + `server_revision` tombstones on all M:N tables & tags.
--   3. Progress Engine Clarity: Added `weight` on roadmaps/milestones and
--      `manual_weight` on hybrid milestones.
--   4. Recurrence Safety: Added `is_detached`, `overridden_fields`,
--      `calendar_system` (gregorian/jalali), and `month_day_overflow_policy`.
--   5. Pro UX Patterns:
--      - Microsoft To Do: `planned_for_date` (My Day), `is_starred`, `activity_steps`
--      - Google Keep / Notion: `notes` (ideas, journal, inbox) + M:N links
--      - Forest: Focus session fields on `time_entries`
--      - Google Calendar: `is_all_day`, `calendar_connections`, `external_calendar_events`
--      - Trello / Notion: `sort_key` (LexoRank / Fractional Indexing)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ============================================================================
-- 1. CORE TENANT & CLASSIFICATION
-- ============================================================================

CREATE TABLE app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE,
  display_name varchar(120),
  timezone varchar(64) NOT NULL DEFAULT 'Asia/Tehran',
  locale varchar(16) NOT NULL DEFAULT 'fa-IR',
  calendar_preference varchar(16) NOT NULL DEFAULT 'jalali'
    CHECK (calendar_preference IN ('gregorian', 'jalali')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE life_areas (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  name varchar(100) NOT NULL,
  description text,
  is_system boolean NOT NULL DEFAULT false,
  sort_key varchar(64) NOT NULL DEFAULT 'a0',
  color varchar(32),
  icon varchar(64),
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE (user_id, id)
);
CREATE UNIQUE INDEX uq_life_area_active_name
  ON life_areas(user_id, lower(name)) WHERE deleted_at IS NULL;

CREATE TABLE tags (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  name varchar(80) NOT NULL,
  color varchar(32),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE (user_id, id)
);
-- Soft-deleted tag names can be reused cleanly
CREATE UNIQUE INDEX uq_tag_active_name
  ON tags(user_id, lower(name)) WHERE deleted_at IS NULL;

-- ============================================================================
-- 2. VISION, GOALS, ROADMAPS, MILESTONES & PROJECTS
-- ============================================================================

CREATE TABLE visions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  title varchar(200) NOT NULL,
  description text,
  image_attachment_id uuid,
  external_url text,
  sort_key varchar(64) NOT NULL DEFAULT 'a0',
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE (user_id, id)
);

CREATE TABLE goals (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  title varchar(200) NOT NULL,
  description text,
  why text,
  image_attachment_id uuid,
  start_at timestamptz,
  target_at timestamptz,
  progress_mode varchar(24) NOT NULL DEFAULT 'automatic'
    CHECK (progress_mode IN ('manual', 'automatic', 'weighted_automatic')),
  manual_progress numeric(5,2)
    CHECK (manual_progress IS NULL OR manual_progress BETWEEN 0 AND 100),
  status varchar(24) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'on_hold', 'completed', 'cancelled')),
  sort_key varchar(64) NOT NULL DEFAULT 'a0',
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE (user_id, id)
);

CREATE TABLE roadmaps (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  goal_id uuid NOT NULL,
  title varchar(200) NOT NULL,
  description text,
  sort_key varchar(64) NOT NULL DEFAULT 'a0',
  weight numeric(7,4) CHECK (weight IS NULL OR weight > 0),
  progress_mode varchar(24) NOT NULL DEFAULT 'automatic'
    CHECK (progress_mode IN ('manual', 'automatic', 'weighted_automatic')),
  manual_progress numeric(5,2)
    CHECK (manual_progress IS NULL OR manual_progress BETWEEN 0 AND 100),
  status varchar(24) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'on_hold', 'completed', 'cancelled')),
  start_at timestamptz,
  target_at timestamptz,
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE (user_id, id),
  FOREIGN KEY (user_id, goal_id) REFERENCES goals(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE milestones (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  roadmap_id uuid NOT NULL,
  title varchar(200) NOT NULL,
  description text,
  sort_key varchar(64) NOT NULL DEFAULT 'a0',
  weight numeric(7,4) CHECK (weight IS NULL OR weight > 0),
  completion_mode varchar(24) NOT NULL DEFAULT 'automatic'
    CHECK (completion_mode IN ('manual', 'automatic', 'hybrid')),
  manual_progress numeric(5,2)
    CHECK (manual_progress IS NULL OR manual_progress BETWEEN 0 AND 100),
  -- For hybrid mode: manual_weight% manual + (100 - manual_weight)% automatic
  manual_weight numeric(5,2)
    CHECK (manual_weight IS NULL OR manual_weight BETWEEN 0 AND 100),
  status varchar(24) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed')),
  target_at timestamptz,
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE (user_id, id),
  FOREIGN KEY (user_id, roadmap_id) REFERENCES roadmaps(user_id, id) ON DELETE RESTRICT,
  CHECK (completion_mode <> 'hybrid' OR manual_weight IS NOT NULL)
);

CREATE TABLE projects (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  title varchar(200) NOT NULL,
  description text,
  start_at timestamptz,
  target_at timestamptz,
  progress_mode varchar(24) NOT NULL DEFAULT 'automatic'
    CHECK (progress_mode IN ('manual', 'automatic', 'weighted_automatic')),
  manual_progress numeric(5,2)
    CHECK (manual_progress IS NULL OR manual_progress BETWEEN 0 AND 100),
  status varchar(24) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'on_hold', 'completed', 'cancelled')),
  sort_key varchar(64) NOT NULL DEFAULT 'a0',
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE (user_id, id)
);

-- ============================================================================
-- 3. RECURRENCE ENGINE & ACTIVITIES (TASK / TODO / HABIT)
-- ============================================================================

CREATE TABLE recurring_activity_groups (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  title varchar(200),
  -- Habits use single persistent Activity + habit_checkins; groups are for task/todo
  activity_type varchar(16) NOT NULL CHECK (activity_type IN ('task', 'todo')),
  recurrence_rule jsonb NOT NULL,
  rule_version integer NOT NULL DEFAULT 1,
  calendar_system varchar(16) NOT NULL DEFAULT 'gregorian'
    CHECK (calendar_system IN ('gregorian', 'jalali')),
  month_day_overflow_policy varchar(16) NOT NULL DEFAULT 'skip'
    CHECK (month_day_overflow_policy IN ('skip', 'clamp_last_day')),
  timezone varchar(64) NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  generation_until timestamptz,
  state varchar(20) NOT NULL DEFAULT 'active'
    CHECK (state IN ('active', 'stopped', 'archived')),
  stopped_at timestamptz,
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE (user_id, id),
  CHECK (ends_at IS NULL OR ends_at >= starts_at)
);

CREATE TABLE recurrence_rule_versions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  recurring_group_id uuid NOT NULL,
  rule_version integer NOT NULL,
  effective_from timestamptz NOT NULL,
  rule_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (recurring_group_id, rule_version),
  FOREIGN KEY (user_id, recurring_group_id)
    REFERENCES recurring_activity_groups(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE activities (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  recurring_group_id uuid,
  -- Deterministic key: hash/format of (recurring_group_id, nominal_local_datetime)
  -- Does NOT include rule_version so edits do not duplicate occurrences.
  occurrence_key varchar(160),
  generated_by_rule_version integer,
  -- Google Calendar pattern: prevents silent overwrite on "This and following" edits
  is_detached boolean NOT NULL DEFAULT false,
  overridden_fields jsonb NOT NULL DEFAULT '[]'::jsonb,

  type varchar(16) NOT NULL CHECK (type IN ('task', 'todo', 'habit')),
  title varchar(240) NOT NULL,
  description text,

  -- Scheduling & My Day (Microsoft To Do pattern)
  scheduled_at timestamptz,
  due_at timestamptz,
  planned_for_date date,
  is_all_day boolean NOT NULL DEFAULT false,
  is_starred boolean NOT NULL DEFAULT false,
  priority smallint NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 3),
  sort_key varchar(64) NOT NULL DEFAULT 'a0',

  estimated_duration_seconds integer
    CHECK (estimated_duration_seconds IS NULL OR estimated_duration_seconds >= 0),
  completion_state varchar(20) NOT NULL DEFAULT 'open'
    CHECK (completion_state IN ('open', 'completed', 'cancelled')),
  completed_at timestamptz,

  -- Habit-specific configuration (active snapshot; history lives in habit_target_versions)
  habit_schedule_rule jsonb,
  habit_timezone varchar(64),
  habit_measurement varchar(16)
    CHECK (habit_measurement IS NULL OR habit_measurement IN ('boolean', 'quantity', 'duration')),
  habit_target_value numeric(12,3),
  habit_target_unit varchar(32),
  habit_advice_time time,

  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,

  UNIQUE (user_id, id),
  FOREIGN KEY (user_id, recurring_group_id)
    REFERENCES recurring_activity_groups(user_id, id) ON DELETE RESTRICT,
  -- Enforce unified Habit model: Habits do not belong to recurring_activity_groups
  CHECK (type <> 'habit' OR recurring_group_id IS NULL)
);

CREATE UNIQUE INDEX uq_activity_occurrence
  ON activities(recurring_group_id, occurrence_key)
  WHERE recurring_group_id IS NOT NULL AND occurrence_key IS NOT NULL;
CREATE INDEX ix_activity_schedule
  ON activities(user_id, scheduled_at) WHERE deleted_at IS NULL;
CREATE INDEX ix_activity_due
  ON activities(user_id, due_at) WHERE deleted_at IS NULL;
CREATE INDEX ix_activity_my_day
  ON activities(user_id, planned_for_date) WHERE deleted_at IS NULL AND planned_for_date IS NOT NULL;

-- Lightweight Checklist / Sub-steps (Microsoft To Do pattern)
CREATE TABLE activity_steps (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  title varchar(240) NOT NULL,
  is_completed boolean NOT NULL DEFAULT false,
  sort_key varchar(64) NOT NULL DEFAULT 'a0',
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE (user_id, id),
  FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE RESTRICT
);
CREATE INDEX ix_activity_steps_parent
  ON activity_steps(user_id, activity_id) WHERE deleted_at IS NULL;

-- ============================================================================
-- 4. HABIT TARGET VERSIONS & CHECK-INS
-- ============================================================================

CREATE TABLE habit_target_versions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  effective_from date NOT NULL,
  effective_to date,
  measurement varchar(16) NOT NULL CHECK (measurement IN ('boolean', 'quantity', 'duration')),
  target_value numeric(12,3),
  unit varchar(32),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  server_revision bigint NOT NULL DEFAULT 1,
  FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE RESTRICT,
  CHECK (effective_to IS NULL OR effective_to > effective_from),
  -- Database-level guarantee against overlapping target periods
  EXCLUDE USING gist (
    user_id WITH =,
    activity_id WITH =,
    daterange(effective_from, COALESCE(effective_to, 'infinity'::date), '[)') WITH &&
  ) WHERE (deleted_at IS NULL)
);

CREATE TABLE habit_checkins (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  occurrence_date date NOT NULL,
  is_completed boolean NOT NULL,
  -- Optional actual numeric value for future quantity/duration tracking
  recorded_value numeric(12,3),
  note text,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  client_recorded_at timestamptz,
  deleted_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  server_revision bigint NOT NULL DEFAULT 1,
  FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX uq_habit_checkin_active
  ON habit_checkins(activity_id, occurrence_date) WHERE deleted_at IS NULL;

-- ============================================================================
-- 5. TIME BLOCKING, FOCUS SESSIONS (FOREST) & EXTERNAL CALENDARS
-- ============================================================================

CREATE TABLE time_blocks (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  activity_id uuid,
  title varchar(200),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  is_all_day boolean NOT NULL DEFAULT false,
  timezone varchar(64) NOT NULL,
  state varchar(20) NOT NULL DEFAULT 'planned' CHECK (state IN ('planned', 'cancelled')),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE (user_id, id),
  FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE RESTRICT,
  CHECK (ends_at > starts_at),
  CHECK (activity_id IS NOT NULL OR title IS NOT NULL)
);
CREATE INDEX ix_time_blocks_range
  ON time_blocks(user_id, starts_at, ends_at) WHERE deleted_at IS NULL;

-- Actual time spent + Forest-style deep focus sessions
CREATE TABLE time_entries (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  entry_kind varchar(16) NOT NULL DEFAULT 'manual'
    CHECK (entry_kind IN ('manual', 'timer', 'focus_session')),
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer NOT NULL CHECK (duration_seconds >= 0),
  target_duration_seconds integer
    CHECK (target_duration_seconds IS NULL OR target_duration_seconds > 0),
  focus_status varchar(16)
    CHECK (focus_status IS NULL OR focus_status IN ('completed', 'abandoned')),
  distraction_count integer NOT NULL DEFAULT 0 CHECK (distraction_count >= 0),
  note text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  server_revision bigint NOT NULL DEFAULT 1,
  FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE RESTRICT,
  CHECK (ended_at IS NULL OR started_at IS NULL OR ended_at >= started_at)
);

CREATE TABLE calendar_connections (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  provider varchar(32) NOT NULL CHECK (provider IN ('google', 'microsoft', 'apple', 'caldav')),
  external_account_id varchar(200) NOT NULL,
  account_email text,
  -- Tokens must be encrypted at application/KMS layer before storage
  encrypted_credentials text NOT NULL,
  sync_direction varchar(16) NOT NULL DEFAULT 'one_way_in'
    CHECK (sync_direction IN ('one_way_in', 'one_way_out', 'two_way')),
  sync_token text,
  status varchar(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'error', 'revoked')),
  last_synced_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, id),
  UNIQUE (user_id, provider, external_account_id)
);

CREATE TABLE external_calendar_events (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  connection_id uuid NOT NULL,
  provider varchar(32) NOT NULL,
  external_calendar_id varchar(200) NOT NULL,
  external_event_id varchar(255) NOT NULL,
  etag varchar(255),
  local_entity_type varchar(32)
    CHECK (local_entity_type IS NULL OR local_entity_type IN ('time_block', 'activity')),
  local_entity_id uuid,
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  raw_metadata jsonb,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (connection_id, external_event_id),
  FOREIGN KEY (user_id, connection_id)
    REFERENCES calendar_connections(user_id, id) ON DELETE RESTRICT
);

-- ============================================================================
-- 6. NOTES, IDEAS & QUICK CAPTURE INBOX (GOOGLE KEEP / NOTION PATTERN)
-- ============================================================================

CREATE TABLE notes (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  title varchar(240),
  content text NOT NULL DEFAULT '',
  note_kind varchar(16) NOT NULL DEFAULT 'note'
    CHECK (note_kind IN ('note', 'idea', 'journal', 'inbox')),
  is_pinned boolean NOT NULL DEFAULT false,
  color varchar(32),
  sort_key varchar(64) NOT NULL DEFAULT 'a0',
  -- Optional link if a quick idea/inbox item was promoted to an Activity
  converted_activity_id uuid,
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE (user_id, id),
  FOREIGN KEY (user_id, converted_activity_id)
    REFERENCES activities(user_id, id) ON DELETE RESTRICT
);
CREATE INDEX ix_notes_active
  ON notes(user_id, is_pinned DESC, updated_at DESC) WHERE deleted_at IS NULL AND archived_at IS NULL;

-- ============================================================================
-- 7. M:N RELATION TABLES (WITH COMPOSITE TENANT FKs & SYNC TOMBSTONES)
-- ============================================================================

CREATE TABLE goal_visions (
  user_id uuid NOT NULL,
  goal_id uuid NOT NULL,
  vision_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (goal_id, vision_id),
  FOREIGN KEY (user_id, goal_id) REFERENCES goals(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, vision_id) REFERENCES visions(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE goal_life_areas (
  user_id uuid NOT NULL,
  goal_id uuid NOT NULL,
  life_area_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (goal_id, life_area_id),
  FOREIGN KEY (user_id, goal_id) REFERENCES goals(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, life_area_id) REFERENCES life_areas(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE project_goals (
  user_id uuid NOT NULL,
  project_id uuid NOT NULL,
  goal_id uuid NOT NULL,
  weight numeric(7,4) CHECK (weight IS NULL OR weight > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (project_id, goal_id),
  FOREIGN KEY (user_id, project_id) REFERENCES projects(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, goal_id) REFERENCES goals(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE project_milestones (
  user_id uuid NOT NULL,
  project_id uuid NOT NULL,
  milestone_id uuid NOT NULL,
  weight numeric(7,4) CHECK (weight IS NULL OR weight > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (project_id, milestone_id),
  FOREIGN KEY (user_id, project_id) REFERENCES projects(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, milestone_id) REFERENCES milestones(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE activity_goals (
  user_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  goal_id uuid NOT NULL,
  weight numeric(7,4) CHECK (weight IS NULL OR weight > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (activity_id, goal_id),
  FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, goal_id) REFERENCES goals(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE activity_projects (
  user_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  project_id uuid NOT NULL,
  weight numeric(7,4) CHECK (weight IS NULL OR weight > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (activity_id, project_id),
  FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, project_id) REFERENCES projects(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE activity_milestones (
  user_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  milestone_id uuid NOT NULL,
  weight numeric(7,4) CHECK (weight IS NULL OR weight > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (activity_id, milestone_id),
  FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, milestone_id) REFERENCES milestones(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE activity_visions (
  user_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  vision_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (activity_id, vision_id),
  FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, vision_id) REFERENCES visions(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE activity_life_areas (
  user_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  life_area_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (activity_id, life_area_id),
  FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, life_area_id) REFERENCES life_areas(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE activity_tags (
  user_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  tag_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (activity_id, tag_id),
  FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, tag_id) REFERENCES tags(user_id, id) ON DELETE RESTRICT
);

-- Note Relations
CREATE TABLE note_tags (
  user_id uuid NOT NULL,
  note_id uuid NOT NULL,
  tag_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (note_id, tag_id),
  FOREIGN KEY (user_id, note_id) REFERENCES notes(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, tag_id) REFERENCES tags(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE note_projects (
  user_id uuid NOT NULL,
  note_id uuid NOT NULL,
  project_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (note_id, project_id),
  FOREIGN KEY (user_id, note_id) REFERENCES notes(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, project_id) REFERENCES projects(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE note_goals (
  user_id uuid NOT NULL,
  note_id uuid NOT NULL,
  goal_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (note_id, goal_id),
  FOREIGN KEY (user_id, note_id) REFERENCES notes(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, goal_id) REFERENCES goals(user_id, id) ON DELETE RESTRICT
);

CREATE TABLE note_life_areas (
  user_id uuid NOT NULL,
  note_id uuid NOT NULL,
  life_area_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (note_id, life_area_id),
  FOREIGN KEY (user_id, note_id) REFERENCES notes(user_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, life_area_id) REFERENCES life_areas(user_id, id) ON DELETE RESTRICT
);

-- ============================================================================
-- 8. OFFLINE SYNC, CURSOR PULL (CHANGE LOG) & CONFLICT AUDIT
-- ============================================================================

CREATE TABLE sync_operations (
  operation_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  client_id uuid NOT NULL,
  entity_type varchar(64) NOT NULL,
  entity_id uuid NOT NULL,
  operation_kind varchar(32) NOT NULL,
  base_server_revision bigint,
  client_modified_at timestamptz,
  server_received_at timestamptz NOT NULL DEFAULT now(),
  result_revision bigint,
  result_payload jsonb,
  state varchar(20) NOT NULL CHECK (state IN ('accepted', 'conflict', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_sync_ops_user_client ON sync_operations(user_id, client_id, created_at DESC);

-- Global monotonic cursor for deterministic offline Pull across all entities & links
CREATE TABLE change_log (
  seq bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  entity_type varchar(64) NOT NULL,
  entity_id uuid NOT NULL,
  -- Optional secondary key for M:N link/unlink operations (e.g., tag_id, goal_id)
  related_entity_id uuid,
  operation_kind varchar(32) NOT NULL
    CHECK (operation_kind IN ('create', 'update', 'delete', 'restore', 'link', 'unlink')),
  entity_revision bigint NOT NULL,
  payload jsonb,
  operation_id uuid REFERENCES sync_operations(operation_id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_change_log_user_seq ON change_log(user_id, seq);

CREATE TABLE conflict_records (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  entity_type varchar(64) NOT NULL,
  entity_id uuid NOT NULL,
  field_group varchar(64) NOT NULL,
  base_value jsonb,
  local_value jsonb,
  server_value jsonb,
  detected_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolution varchar(32)
);
CREATE INDEX ix_conflict_records_open
  ON conflict_records(user_id, detected_at DESC) WHERE resolved_at IS NULL;
