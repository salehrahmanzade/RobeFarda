# 03 — Data Dictionary

نام‌ها انگلیسی‌اند تا نگاشت به TypeScript/PostgreSQL مستقیم باشد. نوع‌ها پیشنهاد اولیه‌اند.

## فیلدهای مشترک

برای Entityهای قابل Sync معمولاً:
- `id UUID`: پایدار؛ کلاینت می‌تواند آفلاین تولید کند.
- `user_id UUID`: مالک.
- `created_at`, `updated_at TIMESTAMPTZ`: زمان ثبت سمت سرور.
- `client_modified_at TIMESTAMPTZ NULL`: زمان ادعایی دستگاه، صرفاً برای تحلیل/Conflict.
- `server_revision BIGINT`: نسخه معتبر سمت سرور.
- `archived_at TIMESTAMPTZ NULL`, `deleted_at TIMESTAMPTZ NULL`: Lifecycle.

برای جدول واسط/Check-in/TimeEntry قرارداد مشترک را فقط در صورت نیاز اعمال کنید.

## User
`id UUID`، `email`، `display_name`، `timezone` (IANA، مثل `Asia/Tehran`)، `locale` (پیش‌فرض `fa-IR`)، `created_at`.

## LifeArea
`id`، `user_id`، `name` لازم، `description?`، `is_system`، `sort_order`، `color?`، `icon?`، `archived_at?`، `deleted_at?`.

## Tag
`id`، `user_id`، `name` لازم، `color?`، timestamps. نام در محدوده کاربر یکتا باشد (سیاست یکتایی پس از Soft Delete باید نهایی شود).

## Vision
`id`، `user_id`، `title` لازم، `description?`، `image_attachment_id?`، `external_url?`، `display_order?`، lifecycle fields.

## Goal
`id`، `user_id`، `title` لازم، `description?`، `why?`، `image_attachment_id?`، `start_at?`، `target_at?`، `progress_mode`، `manual_progress?` (0..100)، `status`، lifecycle fields.

## Roadmap
`id`، `user_id`، `goal_id` لازم، `title` لازم، `description?`، `sort_order`، `progress_mode`، `manual_progress?`، `status`، `start_at?`، `target_at?`، lifecycle fields.

## Milestone
`id`، `user_id`، `roadmap_id` لازم، `title` لازم، `description?`، `sort_order`، `completion_mode` (`manual|automatic|hybrid`)، `manual_progress?`، `status`، `target_at?`، lifecycle fields.

## Project
`id`، `user_id`، `title` لازم، `description?`، `start_at?`، `target_at?`، `progress_mode`، `manual_progress?`، `status`، lifecycle fields.

## Activity
`id`، `user_id`، `type` (`task|todo|habit`, immutable)، `title` لازم، `description?`، `recurring_group_id?`، `occurrence_key?`، `generated_by_rule_version?`، `scheduled_at?`، `due_at?`، `estimated_duration_seconds?`، `completion_state` (`open|completed|cancelled`)، `completed_at?`، lifecycle fields.

برای Habit: `habit_measurement` (`boolean|quantity|duration`)، `habit_target_value`، `habit_target_unit`، `habit_advice_time?`. هدف تاریخی باید در `habit_target_versions` ذخیره شود، نه فقط overwrite ستون جاری.

## RecurringActivityGroup
`id`، `user_id`، `activity_type`، `recurrence_rule JSONB`، `rule_version`، `timezone`، `starts_at`، `ends_at?`، `generation_until?`، `state` (`active|stopped|archived`)، `stopped_at?`، lifecycle fields.

## TimeBlock
`id`، `user_id`، `activity_id?`، `title?` (اگر مستقل)، `starts_at`، `ends_at`، `timezone`، `state` (`planned|cancelled`). قید `ends_at > starts_at`.

## HabitTargetVersion
`id`، `user_id`، `activity_id`، `effective_from DATE`، `effective_to?`، `measurement`، `target_value`، `unit`. بازه‌ها نباید overlap داشته باشند.

## HabitCheckin
`id`، `user_id`، `activity_id`، `occurrence_date DATE`، `is_completed BOOLEAN`، `recorded_at TIMESTAMPTZ`، `client_recorded_at?`. Unique روی `(activity_id, occurrence_date)`.

## TimeEntry (پیشنهادی)
`id`، `user_id`، `activity_id`، `started_at?`، `ended_at?`، `duration_seconds`، `note?`، `created_at`. Actual Duration می‌تواند مجموع TimeEntryها باشد.

## جداول واسط
حداقل شامل دو FK، `created_at` و در صورت نیاز `weight` هستند:
- `goal_visions(goal_id, vision_id)`
- `goal_life_areas(goal_id, life_area_id)`
- `project_goals(project_id, goal_id, weight?)`
- `project_milestones(project_id, milestone_id, weight?)`
- `activity_goals(activity_id, goal_id, weight?)`
- `activity_projects(activity_id, project_id, weight?)`
- `activity_visions(activity_id, vision_id)`
- `activity_life_areas(activity_id, life_area_id)`
- `activity_tags(activity_id, tag_id)`
- `activity_milestones(activity_id, milestone_id, weight?)` (پیشنهاد فنی)

## RecurrenceRuleVersion
`id`، `user_id`، `recurring_group_id`، `rule_version`، `effective_from`، `rule_json`. هر نسخه از یک مرز زمانی مؤثر است.

## SyncOperation
`operation_id`، `user_id`، `client_id`، `entity_type`، `entity_id`، `operation_kind`، `base_server_revision`، `client_modified_at`، `server_received_at`، `result_revision`، `state`.

## ExternalCalendarEvent
حداقل `connection_id`، `provider`، `external_event_id`، `etag/version`، `last_synced_at`، `local_entity_type/id?` و metadata لازم. Unique بر اساس `(connection_id, external_event_id)`.
