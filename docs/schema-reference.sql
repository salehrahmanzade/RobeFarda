-- LifeOS PostgreSQL reference schema — draft, not production migration.
-- Requires review of ORM mapping, tenant constraints, indexes, and unresolved decisions.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text,
  display_name varchar(120),
  timezone varchar(64) NOT NULL DEFAULT 'Asia/Tehran',
  locale varchar(16) NOT NULL DEFAULT 'fa-IR',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE life_areas (
  id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  name varchar(100) NOT NULL, description text, is_system boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0, color varchar(32), icon varchar(64),
  archived_at timestamptz, deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  server_revision bigint NOT NULL DEFAULT 1, UNIQUE(user_id,id)
);
CREATE UNIQUE INDEX uq_life_area_active_name ON life_areas(user_id,lower(name)) WHERE deleted_at IS NULL;

CREATE TABLE tags (
  id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  name varchar(80) NOT NULL, color varchar(32), created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(), server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE(user_id,id)
);
CREATE UNIQUE INDEX uq_tag_name ON tags(user_id,lower(name));

CREATE TABLE visions (
  id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  title varchar(200) NOT NULL, description text, image_attachment_id uuid, external_url text,
  display_order integer, archived_at timestamptz, deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  server_revision bigint NOT NULL DEFAULT 1, UNIQUE(user_id,id)
);

CREATE TABLE goals (
  id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  title varchar(200) NOT NULL, description text, why text, image_attachment_id uuid,
  start_at timestamptz, target_at timestamptz,
  progress_mode varchar(24) NOT NULL DEFAULT 'automatic' CHECK(progress_mode IN ('manual','automatic','weighted_automatic')),
  manual_progress numeric(5,2) CHECK(manual_progress IS NULL OR manual_progress BETWEEN 0 AND 100),
  status varchar(24) NOT NULL DEFAULT 'active' CHECK(status IN ('active','on_hold','completed','cancelled')),
  archived_at timestamptz, deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  server_revision bigint NOT NULL DEFAULT 1, UNIQUE(user_id,id)
);

CREATE TABLE roadmaps (
  id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  goal_id uuid NOT NULL, title varchar(200) NOT NULL, description text, sort_order integer NOT NULL DEFAULT 0,
  progress_mode varchar(24) NOT NULL DEFAULT 'automatic' CHECK(progress_mode IN ('manual','automatic','weighted_automatic')),
  manual_progress numeric(5,2) CHECK(manual_progress IS NULL OR manual_progress BETWEEN 0 AND 100),
  status varchar(24) NOT NULL DEFAULT 'active' CHECK(status IN ('active','on_hold','completed','cancelled')),
  start_at timestamptz, target_at timestamptz, archived_at timestamptz, deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  server_revision bigint NOT NULL DEFAULT 1, UNIQUE(user_id,id),
  FOREIGN KEY(user_id,goal_id) REFERENCES goals(user_id,id) ON DELETE RESTRICT
);

CREATE TABLE milestones (
  id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  roadmap_id uuid NOT NULL, title varchar(200) NOT NULL, description text, sort_order integer NOT NULL DEFAULT 0,
  completion_mode varchar(24) NOT NULL DEFAULT 'automatic' CHECK(completion_mode IN ('manual','automatic','hybrid')),
  manual_progress numeric(5,2) CHECK(manual_progress IS NULL OR manual_progress BETWEEN 0 AND 100),
  status varchar(24) NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed')),
  target_at timestamptz, archived_at timestamptz, deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  server_revision bigint NOT NULL DEFAULT 1, UNIQUE(user_id,id),
  FOREIGN KEY(user_id,roadmap_id) REFERENCES roadmaps(user_id,id) ON DELETE RESTRICT
);

CREATE TABLE projects (
  id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  title varchar(200) NOT NULL, description text, start_at timestamptz, target_at timestamptz,
  progress_mode varchar(24) NOT NULL DEFAULT 'automatic' CHECK(progress_mode IN ('manual','automatic','weighted_automatic')),
  manual_progress numeric(5,2) CHECK(manual_progress IS NULL OR manual_progress BETWEEN 0 AND 100),
  status varchar(24) NOT NULL DEFAULT 'active' CHECK(status IN ('active','on_hold','completed','cancelled')),
  archived_at timestamptz, deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  server_revision bigint NOT NULL DEFAULT 1, UNIQUE(user_id,id)
);

CREATE TABLE recurring_activity_groups (
  id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  title varchar(200), activity_type varchar(16) NOT NULL CHECK(activity_type IN ('task','todo','habit')),
  recurrence_rule jsonb NOT NULL, rule_version integer NOT NULL DEFAULT 1,
  timezone varchar(64) NOT NULL, starts_at timestamptz NOT NULL, ends_at timestamptz,
  generation_until timestamptz, state varchar(20) NOT NULL DEFAULT 'active' CHECK(state IN ('active','stopped','archived')),
  stopped_at timestamptz, archived_at timestamptz, deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  server_revision bigint NOT NULL DEFAULT 1, UNIQUE(user_id,id), CHECK(ends_at IS NULL OR ends_at >= starts_at)
);

CREATE TABLE activities (
  id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  recurring_group_id uuid, occurrence_key varchar(160), generated_by_rule_version integer,
  type varchar(16) NOT NULL CHECK(type IN ('task','todo','habit')),
  title varchar(240) NOT NULL, description text, scheduled_at timestamptz, due_at timestamptz,
  estimated_duration_seconds integer CHECK(estimated_duration_seconds IS NULL OR estimated_duration_seconds >= 0),
  completion_state varchar(20) NOT NULL DEFAULT 'open' CHECK(completion_state IN ('open','completed','cancelled')),
  completed_at timestamptz,
  habit_measurement varchar(16) CHECK(habit_measurement IS NULL OR habit_measurement IN ('boolean','quantity','duration')),
  habit_target_value numeric(12,3), habit_target_unit varchar(32), habit_advice_time time,
  archived_at timestamptz, deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz, server_revision bigint NOT NULL DEFAULT 1, UNIQUE(user_id,id),
  FOREIGN KEY(user_id,recurring_group_id) REFERENCES recurring_activity_groups(user_id,id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX uq_activity_occurrence ON activities(recurring_group_id,occurrence_key)
  WHERE recurring_group_id IS NOT NULL AND occurrence_key IS NOT NULL;
CREATE INDEX ix_activity_schedule ON activities(user_id,scheduled_at) WHERE deleted_at IS NULL;
CREATE INDEX ix_activity_due ON activities(user_id,due_at) WHERE deleted_at IS NULL;

CREATE TABLE time_blocks (
  id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  activity_id uuid, title varchar(200), starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
  timezone varchar(64) NOT NULL, state varchar(20) NOT NULL DEFAULT 'planned' CHECK(state IN ('planned','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  server_revision bigint NOT NULL DEFAULT 1, UNIQUE(user_id,id),
  FOREIGN KEY(user_id,activity_id) REFERENCES activities(user_id,id) ON DELETE RESTRICT,
  CHECK(ends_at > starts_at), CHECK(activity_id IS NOT NULL OR title IS NOT NULL)
);

-- M:N relations; composite tenant FKs prevent cross-user links.
CREATE TABLE goal_visions (
  user_id uuid NOT NULL, goal_id uuid NOT NULL, vision_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(goal_id,vision_id),
  FOREIGN KEY(user_id,goal_id) REFERENCES goals(user_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(user_id,vision_id) REFERENCES visions(user_id,id) ON DELETE RESTRICT
);
CREATE TABLE goal_life_areas (
  user_id uuid NOT NULL, goal_id uuid NOT NULL, life_area_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(goal_id,life_area_id),
  FOREIGN KEY(user_id,goal_id) REFERENCES goals(user_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(user_id,life_area_id) REFERENCES life_areas(user_id,id) ON DELETE RESTRICT
);
CREATE TABLE project_goals (
  user_id uuid NOT NULL, project_id uuid NOT NULL, goal_id uuid NOT NULL, weight numeric(7,4), created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(project_id,goal_id), CHECK(weight IS NULL OR weight > 0),
  FOREIGN KEY(user_id,project_id) REFERENCES projects(user_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(user_id,goal_id) REFERENCES goals(user_id,id) ON DELETE RESTRICT
);
CREATE TABLE project_milestones (
  user_id uuid NOT NULL, project_id uuid NOT NULL, milestone_id uuid NOT NULL, weight numeric(7,4), created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(project_id,milestone_id), CHECK(weight IS NULL OR weight > 0),
  FOREIGN KEY(user_id,project_id) REFERENCES projects(user_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(user_id,milestone_id) REFERENCES milestones(user_id,id) ON DELETE RESTRICT
);
CREATE TABLE activity_goals (
  user_id uuid NOT NULL, activity_id uuid NOT NULL, goal_id uuid NOT NULL, weight numeric(7,4), created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(activity_id,goal_id), CHECK(weight IS NULL OR weight > 0),
  FOREIGN KEY(user_id,activity_id) REFERENCES activities(user_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(user_id,goal_id) REFERENCES goals(user_id,id) ON DELETE RESTRICT
);
CREATE TABLE activity_projects (
  user_id uuid NOT NULL, activity_id uuid NOT NULL, project_id uuid NOT NULL, weight numeric(7,4), created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(activity_id,project_id), CHECK(weight IS NULL OR weight > 0),
  FOREIGN KEY(user_id,activity_id) REFERENCES activities(user_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(user_id,project_id) REFERENCES projects(user_id,id) ON DELETE RESTRICT
);
CREATE TABLE activity_visions (
  user_id uuid NOT NULL, activity_id uuid NOT NULL, vision_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(activity_id,vision_id),
  FOREIGN KEY(user_id,activity_id) REFERENCES activities(user_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(user_id,vision_id) REFERENCES visions(user_id,id) ON DELETE RESTRICT
);
CREATE TABLE activity_life_areas (
  user_id uuid NOT NULL, activity_id uuid NOT NULL, life_area_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(activity_id,life_area_id),
  FOREIGN KEY(user_id,activity_id) REFERENCES activities(user_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(user_id,life_area_id) REFERENCES life_areas(user_id,id) ON DELETE RESTRICT
);
CREATE TABLE activity_tags (
  user_id uuid NOT NULL, activity_id uuid NOT NULL, tag_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(activity_id,tag_id),
  FOREIGN KEY(user_id,activity_id) REFERENCES activities(user_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(user_id,tag_id) REFERENCES tags(user_id,id) ON DELETE RESTRICT
);
CREATE TABLE activity_milestones (
  user_id uuid NOT NULL, activity_id uuid NOT NULL, milestone_id uuid NOT NULL, weight numeric(7,4), created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(activity_id,milestone_id), CHECK(weight IS NULL OR weight > 0),
  FOREIGN KEY(user_id,activity_id) REFERENCES activities(user_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(user_id,milestone_id) REFERENCES milestones(user_id,id) ON DELETE RESTRICT
);

CREATE TABLE habit_target_versions (
  id uuid PRIMARY KEY, user_id uuid NOT NULL, activity_id uuid NOT NULL,
  effective_from date NOT NULL, effective_to date,
  measurement varchar(16) NOT NULL CHECK(measurement IN ('boolean','quantity','duration')),
  target_value numeric(12,3), unit varchar(32), created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(user_id,activity_id) REFERENCES activities(user_id,id) ON DELETE RESTRICT,
  CHECK(effective_to IS NULL OR effective_to > effective_from)
);
CREATE TABLE habit_checkins (
  id uuid PRIMARY KEY, user_id uuid NOT NULL, activity_id uuid NOT NULL, occurrence_date date NOT NULL,
  is_completed boolean NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(), client_recorded_at timestamptz,
  UNIQUE(activity_id,occurrence_date),
  FOREIGN KEY(user_id,activity_id) REFERENCES activities(user_id,id) ON DELETE RESTRICT
);
CREATE TABLE time_entries (
  id uuid PRIMARY KEY, user_id uuid NOT NULL, activity_id uuid NOT NULL,
  started_at timestamptz, ended_at timestamptz, duration_seconds integer NOT NULL CHECK(duration_seconds >= 0),
  note text, created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(user_id,activity_id) REFERENCES activities(user_id,id) ON DELETE RESTRICT,
  CHECK(ended_at IS NULL OR started_at IS NULL OR ended_at >= started_at)
);
CREATE TABLE recurrence_rule_versions (
  id uuid PRIMARY KEY, user_id uuid NOT NULL, recurring_group_id uuid NOT NULL,
  rule_version integer NOT NULL, effective_from timestamptz NOT NULL, rule_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(recurring_group_id,rule_version),
  FOREIGN KEY(user_id,recurring_group_id) REFERENCES recurring_activity_groups(user_id,id) ON DELETE RESTRICT
);
CREATE TABLE sync_operations (
  operation_id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  client_id uuid NOT NULL, entity_type varchar(64) NOT NULL, entity_id uuid NOT NULL,
  operation_kind varchar(32) NOT NULL, base_server_revision bigint, client_modified_at timestamptz,
  server_received_at timestamptz NOT NULL DEFAULT now(), result_revision bigint,
  result_payload jsonb, state varchar(20) NOT NULL CHECK(state IN ('accepted','conflict','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE conflict_records (
  id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  entity_type varchar(64) NOT NULL, entity_id uuid NOT NULL, field_group varchar(64) NOT NULL,
  base_value jsonb, local_value jsonb, server_value jsonb,
  detected_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz, resolution varchar(32)
);
