# 08 — اصلاحیه معماری، رفع تداخل‌ها و استانداردسازی (Amendments & ADR)

نسخه 0.2.0-amendment | مکمل مستندات `00` تا `07` و `schema-reference.sql` | وضعیت: مصوب پیش از Migration v1

این سند تمام تداخل‌های کشف‌شده در پیش‌نویس `0.1.0` را به‌صورت قطعی حل می‌کند، ۱۰ تصمیم باز در `07-invariants-open-decisions.md` را می‌بندد و الگوهای اثبات‌شده از اپلیکیشن‌های مرجع (**Microsoft To Do، Google Tasks، Google Calendar، Forest، Notion، Trello و Google Keep**) را بدون افزایش بی‌رویه پیچیدگی وارد هسته LifeOS می‌کند.

---

## بخش ۱ — رفع ۵ تداخل بحرانی معماری

### ۱. یکپارچه‌سازی مدل `Habit` در برابر `RecurringActivityGroup`
* **تداخل در v0.1.0:** در `01` و `05` هر نوبت تکرارشونده (از جمله Habit) یک رکورد `Activity` مستقل می‌ساخت؛ اما در `03` و `schema-reference.sql` جداول `habit_checkins` و `habit_target_versions` به یک `activity_id` واحد متصل بودند.
* **تصمیم قطعی:** تفکیک مدل ذخیره‌سازی `Habit` از `Task/Todo` تکراری:
  1. هر **Habit** دقیقاً **یک رکورد پایدار** در جدول `activities` است (`recurring_group_id = NULL`) و زمان‌بندی تکرار آن (مثلاً روزهای هفته) در فیلد `habit_schedule_rule JSONB` روی خودش ذخیره می‌شود.
  2. ثبت روزانه عادت منحصراً در `habit_checkins(activity_id, occurrence_date)` انجام می‌شود و تاریخچه تغییر هدف در `habit_target_versions` با قید دیتابیسی عدم هم‌پوشانی (`EXCLUDE USING gist`) نگهداری می‌شود.
  3. جدول `recurring_activity_groups` منحصراً برای **`task` و `todo` تکراری** (مثل «پرداخت اجاره» یا «گزارش هفتگی») استفاده می‌شود و قید `activity_type` آن به `IN ('task', 'todo')` تغییر می‌کند.
* **اثر:** جلوگیری از تولید صدها ردیف اضافی در سال برای عادت‌ها، محاسبه آنی Streak و Heatmap، و هم‌خوانی ۱۰۰٪ با `habit_checkins`.

### ۲. تکمیل زیرساخت Offline Pull، Change Log و Tombstoneها
* **تداخل در v0.1.0:** پروتکل Pull در `06` متکی بر Cursor و Change Log و Sync حذف روابط M:N است، اما در `schema-reference.sql` نه جدول `change_log` وجود داشت، نه جداول M:N و `tags`/`time_blocks`/`time_entries`/`habit_checkins` ستون `deleted_at` داشتند، و نه `server_revision` یک توالی سراسری بود.
* **تصمیم قطعی (الهام از مکانیزم `syncToken` در Google Calendar و Delta Sync در Notion):**
  1. افزودن جدول مرکزی `change_log` با کلید `cursor_seq BIGSERIAL PRIMARY KEY` و ایندکس `(user_id, cursor_seq)`. هر تغییر موفق (Create، Update، Soft Delete، Link Add، Link Remove) در همان تراکنش یک رکورد در `change_log` ثبت می‌کند.
  2. تفکیک نقش دو عدد: `server_revision` روی هر رکورد صرفاً برای **Optimistic Concurrency Control** همان رکورد (`1, 2, 3, ...`) است، و **Cursor دریافت تغییرات (Pull)** منحصراً `change_log.cursor_seq` است.
  3. افزودن ستون `deleted_at TIMESTAMPTZ` به جداول `tags`، `time_blocks`، `time_entries` و `habit_checkins` و همچنین ستون‌های `updated_at` و `server_revision` به `time_entries` و `habit_checkins`.
  4. افزودن ستون `deleted_at TIMESTAMPTZ` و `updated_at TIMESTAMPTZ` به تمام جداول واسط M:N تا حذف رابطه (Tombstone) هم در Sync و هم در عملیات Restore قابل ردیابی باشد.

### ۳. حل تناقض ریاضی بین `Weighted Progress` و `Deduplication`
* **تداخل در v0.1.0:** اعمال هم‌زمان «وزن سفارشی بین شاخه‌ها/پروژه‌ها» و «شمارش یک‌باره هر Activity مشترک (`SELECT DISTINCT`)» از نظر ریاضی ناسازگار است.
* **تصمیم قطعی (الهام از Rollupهای Notion و سیستم‌های OKR):**
  * **حالت `automatic` (تخت / Flat):** محاسبه بر اساس مجموعه یکتای `SELECT DISTINCT activity_id` در کل زیرگراف والد. هر Activity حتی اگر از چند مسیر به Goal برسد، دقیقاً یک بار شمرده می‌شود.
  * **حالت `weighted_automatic` (سلسله‌مراتبی / Hierarchical):** هر سطح فقط درصد پیشرفت فرزندان مستقیم خود را در وزن اختصاصی آن‌ها ضرب می‌کند (بدون Deduplication بین شاخه‌ها)، زیرا در حالت وزن‌دار، کاربر آگاهانه سهم هر شاخه (Roadmap یا Project) را تعیین کرده است.
  * **حالت `manual`:** عدد مستقیم کاربر در بازه `0..100`.
  * **چرخه گراف:** ساختار فعلی (`Goal → Roadmap → Milestone ← Project ← Activity`) ذاتاً یک گراف جهت‌دار بدون دور (DAG) است؛ فقط باید در سطح API/DB از هرگونه خود-ارجاعی در توسعه آینده جلوگیری شود.

### ۴. اصلاح `occurrence_key` و الگوی Override در Recurrence
* **تداخل در v0.1.0:** قرار دادن `rule_version` داخل `occurrence_key` باعث می‌شد پس از ویرایش Rule، نوبت تکراری در کنار نوبت قدیمی ساخته شود؛ همچنین ستونی برای تشخیص Override مستقل وجود نداشت.
* **تصمیم قطعی (الهام از استاندارد RFC 5545 و Google Calendar):**
  1. فرمت `occurrence_key` فقط بر اساس تاریخ/زمان محلی اسمی نوبت است (مثلاً `2026-12-05T09:00` در Timezone گروه) و **`rule_version` از آن حذف می‌شود**. ستون `generated_by_rule_version` صرفاً به‌عنوان متادیتا باقی می‌ماند.
  2. افزودن دو ستون `is_detached BOOLEAN NOT NULL DEFAULT false` و `overridden_fields TEXT[]` به جدول `activities`.
  3. با ویرایش **«فقط این نوبت» (Only this occurrence)**، مقدار `is_detached = true` و نام فیلدهای تغییریافته ثبت می‌شود. هنگام اجرای **«این نوبت و آینده» (This and following)**، موتور تکرار هر نوبتی را که `is_detached = true` یا `completion_state != 'open'` باشد، دست‌نخورده حفظ می‌کند.

### ۵. تکمیل شکاف‌های اسکیمای SQL نسبت به مستندات
* افزودن جداول `calendar_connections` و `external_calendar_events` به اسکیما.
* افزودن ستون `weight NUMERIC(7,4)` به جدول `roadmaps` برای وزن‌دهی مسیرهای موازی زیر یک Goal.
* افزودن ستون `manual_weight NUMERIC(5,2)` به جدول `milestones` برای پشتیبانی دقیق از حالت `hybrid`.
* افزودن قید `EXCLUDE USING gist` روی `habit_target_versions` برای جلوگیری از هم‌پوشانی بازه‌های زمانی در سطح دیتابیس.

---

## بخش ۲ — بستن قطعی ۱۰ تصمیم باز (`07-invariants-open-decisions.md`)

| # | موضوع باز | تصمیم نهایی و قطعی | دلیل مهندسی / محصولی |
|---|---|---|---|
| ۱ | **اتصال مستقیم Activity ↔ Milestone** | **تأیید (فعال)** | کاهش اصطکاک؛ بسیاری از Milestoneهای کوچک نیاز به ساخت Project مجزا ندارند. |
| ۲ | **Progress چند Roadmap موازی** | در `automatic` تخت با Deduplication؛ در `weighted_automatic` وزن برابر پیش‌فرض یا وزن سفارشی (`roadmaps.weight`) | جلوگیری از وزن‌دهی ناخواسته به Roadmapهایی که صرفاً تعداد Milestone بیشتری دارند. |
| ۳ | **Progress و Archive** | `Completed + Archived` در محاسبه می‌ماند؛ `Open + Archived` از مخرج جاری خارج می‌شود | آرشیو کردن کارهای تمام‌شده نباید باعث سقوط درصد پیشرفت Goal شود. |
| ۴ | **فرمول Hybrid Milestone** | با وزن صریح `manual_weight` ($w_m \in [0, 100]$، پیش‌فرض ۵۰) | فرمول شفاف و قطعی: $$P = \frac{w_m}{100} P_{\text{manual}} + \frac{100 - w_m}{100} P_{\text{auto}}$$ |
| ۵ | **Time Tracking و چند TimeEntry** | چند `TimeEntry` برای یک Activity مجاز است + ورود دستی | پشتیبانی هم‌زمان از چند جلسه کاری/پومودورو و ثبت دستی زمان. |
| ۶ | **مقدار واقعی روزانه در Habit** | افزودن ستون اختیاری `actual_value NUMERIC(12,3)` به `habit_checkins` | در UI نسخه MVP با یک تیک ساده پر می‌شود، اما اسکیما برای گزارش عددی آماده است. |
| ۷ | **سیاست Google Calendar** | در MVP: خواندن یک‌طرفه رویدادهای کاربر + ارسال TimeBlockها به یک تقویم اختصاصی `LifeOS` | جلوگیری کامل از Sync Loop و تعارض مخرب در نسخه اول؛ دوطرفه کامل در فاز ۳. |
| ۸ | **تقویم مرجع Recurrence** | ذخیره صریح `calendar_system ('gregorian' \| 'persian')` + سیاست پیش‌فرض `clamp_to_last_day` برای روز ۲۹/۳۰/۳۱ | پشتیبانی دقیق از تکرارهای ماهانه شمسی (مثل اول یا آخر هر ماه) مشابه استاندارد Google Calendar. |
| ۹ | **User و Auth** | `user_id` از روز اول اجباری + احراز هویت استاندارد (JWT + Refresh Token) | جلوگیری از بازنویسی امنیتی هنگام افزودن دستگاه‌های متعدد یا کاربران جدید. |
| ۱۰ | **Unique بعد از Soft Delete** | آزاد شدن نام پس از Soft Delete با Partial Unique Index (`WHERE deleted_at IS NULL`) | تجربه کاربری طبیعی؛ در صورت تداخل هنگام Restore، خطای `NAME_CONFLICT` برای تغییر نام برمی‌گردد. |

---

## بخش ۳ — ارتقای معماری با الهام از اپلیکیشن‌های مرجع

برای تبدیل LifeOS از یک دیتابیس مدیریت تسک به یک سیستم زندگی شخصی حرفه‌ای، الگوهای سبک ولی پرتأثیر زیر به مدل دامنه اضافه می‌شوند:

### ۱. لایه ثبت سریع ایده‌ها و یادداشت‌ها (الهام از **Google Keep** و **Notion**)
در نسخه `0.1.0` هیچ موجودیتی برای ثبت سریع افکار، ایده‌های خام، یادداشت‌های روزانه یا مستندات پروژه وجود نداشت.
* **موجودیت جدید `Note` (`notes`):**
  * فیلدها: `id`, `user_id`, `title?`, `content` (Markdown), `color?`, `is_pinned`, `is_inbox` (پیش‌فرض `true` برای ثبت سریع بدون نیاز به دسته‌بندی)، `archived_at`, `deleted_at`, `server_revision`.
  * **اتصال چندبه‌چند (الهام از Notion):** اتصال اختیاری به `Tag`, `LifeArea`, `Goal`, `Project`, `Vision` و `Activity` (هر پروژه می‌تواند یادداشت‌ها و دانش خودش را کنار تسک‌ها داشته باشد).
  * **عملیات Promote (تبدیل ایده به اقدام):** امکان تبدیل یک `Note` به `Activity` یا `Vision` جدید، با ذخیره `source_note_id` (اختیاری) بدون حذف یادداشت اصلی.

### ۲. برنامه‌ریزی روزانه «امروز من» و گام‌های سبک (الهام از **Microsoft To Do** و **Trello**)
* **تفکیک My Day از Due Date:** افزودن ستون `planned_for_date DATE NULL` به `activities`. کاربر می‌تواند صبح هر روز تسک‌هایی را به لیست «امروز من» بیاورد بدون اینکه تاریخ سررسید واقعی (`due_at`) یا زمان‌بندی (`scheduled_at`) دست‌کاری شود.
* **چک‌لیست سبک (`activity_steps`):** به‌جای زیرتسک‌های بازگشتی و پیچیده (که گراف Progress و Sync را شکننده می‌کنند)، هر `Activity` می‌تواند فهرستی از گام‌های ساده (`id, activity_id, title, is_completed, sort_key, deleted_at`) داشته باشد. این گام‌ها مستقل نیستند و صرفاً به شکستن کارهای بزرگ کمک می‌کنند.

### ۳. ورود بدون اصطکاک و مدیریت تمام‌روز (الهام از **Google Tasks** و **Google Calendar**)
* **Zero-Friction Capture:** ساخت `Activity` تنها با `title` معتبر است؛ `type` پیش‌فرض `todo` و بقیه فیلدها خالی می‌مانند تا ثبت کار زیر ۲ ثانیه انجام شود.
* **پشتیبانی از رویداد تمام‌روز (`is_all_day`):** افزودن `is_all_day BOOLEAN NOT NULL DEFAULT false` به `activities` و `time_blocks` تا کارهای «کل روز» هنگام تغییر Timezone کاربر (سفر یا DST) به روز قبل یا بعد نپرند.

### ۴. جلسات تمرکز عمیق (الهام از **Forest**)
* ارتقای جدول `time_entries` با ۳ ستون سبک:
  * `entry_type VARCHAR(20)` با مقادیر `('focus_session', 'stopwatch', 'manual')`
  * `planned_duration_seconds INTEGER` (مدت هدف پومودورو/تمرکز)
  * `session_status VARCHAR(20)` با مقادیر `('completed', 'abandoned')`
* **اثر:** بدون ساخت ماژول جداگانه، آمار تمرکز عمیق، نرخ تکمیل جلسات و گیمیفیکیشن سالم (مشابه Forest) مستقیماً روی `time_entries` قابل محاسبه است.

### ۵. مرتب‌سازی بدون تعارض در Offline Sync و نمای بُرد (الهام از **Trello**)
* **جایگزینی `sort_order INTEGER` با Fractional Indexing (`sort_key VARCHAR(64)`):** در یک اپ Offline-First، اگر کاربر روی دو دستگاه ترتیب آیتم‌ها را با Drag & Drop عوض کند، اعداد صحیح (`1, 2, 3`) باعث آپدیت کل لیست و ایجاد تعارض Sync می‌شوند. استفاده از کلید رشته‌ای (LexoRank، مثل `"a0"`, `"a0V"`) باعث می‌شود هر جابه‌جایی فقط **یک رکورد** را تغییر دهد.
* **ستون وضعیت جریان کار (`workflow_status`):** افزودن ستون اختیاری `workflow_status VARCHAR(24)` (مثل `inbox`, `next`, `in_progress`, `waiting`) در کنار `completion_state` برای پشتیبانی تمیز از نمای Kanban در پروژه‌ها، بدون اختلال در منطق Progress.

---

## بخش ۴ — نقشه تغییرات دقیق SQL (Schema Delta برای v0.2.0)

پیش از ساخت اولین Migration، تغییرات زیر باید روی `schema-reference.sql` اعمال شوند:

```sql
-- 1. فعال‌سازی اکستنشن برای جلوگیری از هم‌پوشانی بازه‌های زمانی Habit
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 2. جدول مرکزی Change Log برای Pull مبتنی بر Cursor سراسری
CREATE TABLE change_log (
  cursor_seq BIGSERIAL PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  entity_type varchar(64) NOT NULL,
  entity_id uuid NOT NULL,
  operation_kind varchar(32) NOT NULL, -- create, update, soft_delete, link_add, link_remove
  entity_revision bigint,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_change_log_user_cursor ON change_log(user_id, cursor_seq);

-- 3. موجودیت Note (الهام از Google Keep و Notion)
CREATE TABLE notes (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  title varchar(240),
  content text NOT NULL DEFAULT '',
  color varchar(32),
  is_pinned boolean NOT NULL DEFAULT false,
  is_inbox boolean NOT NULL DEFAULT true,
  sort_key varchar(64) NOT NULL DEFAULT 'a0',
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_modified_at timestamptz,
  server_revision bigint NOT NULL DEFAULT 1,
  UNIQUE(user_id, id)
);

-- 4. گام‌های سبک داخل Activity (الهام از Microsoft To Do و Trello)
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
  server_revision bigint NOT NULL DEFAULT 1,
  FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE RESTRICT
);

-- 5. جداول اتصال به تقویم خارجی (Google Calendar)
CREATE TABLE calendar_connections (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  provider varchar(32) NOT NULL, -- google_calendar
  account_email text NOT NULL,
  encrypted_tokens text NOT NULL,
  sync_token text,
  status varchar(24) NOT NULL DEFAULT 'active',
  last_synced_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, id)
);

CREATE TABLE external_calendar_events (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  connection_id uuid NOT NULL,
  external_event_id text NOT NULL,
  external_calendar_id text NOT NULL,
  etag text,
  local_entity_type varchar(32), -- time_block | activity
  local_entity_id uuid,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  is_all_day boolean NOT NULL DEFAULT false,
  summary text,
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE(connection_id, external_event_id),
  FOREIGN KEY (user_id, connection_id) REFERENCES calendar_connections(user_id, id) ON DELETE RESTRICT
);

-- 6. خلاصه اصلاحات روی جداول موجود v0.1.0:
-- recurring_activity_groups: تغییر CHECK(activity_type IN ('task','todo'))
-- activities: افزودن planned_for_date DATE, is_all_day BOOLEAN, workflow_status VARCHAR(24),
--             sort_key VARCHAR(64), is_detached BOOLEAN DEFAULT false, overridden_fields TEXT[],
--             habit_schedule_rule JSONB, source_note_id UUID
-- roadmaps: افزودن weight NUMERIC(7,4) CHECK(weight IS NULL OR weight > 0) و sort_key VARCHAR(64)
-- milestones: افزودن manual_weight NUMERIC(5,2) CHECK(manual_weight IS NULL OR manual_weight BETWEEN 0 AND 100) و sort_key VARCHAR(64)
-- habit_checkins: افزودن actual_value NUMERIC(12,3), deleted_at TIMESTAMPTZ, updated_at TIMESTAMPTZ, server_revision BIGINT
-- habit_target_versions: افزودن قید EXCLUDE USING gist (activity_id WITH =, daterange(effective_from, COALESCE(effective_to, 'infinity'::date), '[)') WITH &&)
-- time_entries: افزودن entry_type VARCHAR(20), planned_duration_seconds INT, session_status VARCHAR(20), deleted_at TIMESTAMPTZ, updated_at TIMESTAMPTZ, server_revision BIGINT
-- time_blocks: افزودن is_all_day BOOLEAN, deleted_at TIMESTAMPTZ
-- tags و تمام جداول واسط M:N: افزودن deleted_at TIMESTAMPTZ و تغییر Unique Index به WHERE deleted_at IS NULL
```

---

## بخش ۵ — نقشه فازبندی اجرایی برای شروع Build

برای جلوگیری از نیمه‌کاره ماندن پروژه، پیاده‌سازی در **۳ فاز کنترل‌شده** انجام می‌شود (دیتابیس از روز اول آماده هر ۳ فاز است، اما کدنویسی مرحله‌ای جلو می‌رود):

1. **فاز ۱ — هسته عملیاتی (Core MVP / Online-First Web):**
   * Auth + `User`، `LifeArea`، `Tag`، `Note` (ثبت سریع ایده/یادداشت)، `Activity` (با `activity_steps` و `planned_for_date` برای My Day)، `Habit` (تک‌رکورد + Check-in روزانه)، `Project`، `Goal` (با Progress ساده `automatic` و `manual`) و `TimeEntry` (تایمر تمرکز Forest-style).
2. **فاز ۲ — زمان‌بندی پیشرفته و Offline-First Sync:**
   * `Roadmap` و `Milestone`، موتور `RecurringActivityGroup` (با تقویم شمسی/میلادی و `is_detached`)، `TimeBlock`، `change_log` + کلاینت Local DB و Outbox با حل تعارض Field Group LWW.
3. **فاز ۳ — اکوسیستم و تحلیل پیشرفته:**
   * `Weighted Automatic` و `Hybrid Milestone`، اتصال Google Calendar (Read-Only + تقویم اختصاصی `LifeOS`)، کلاینت‌های Android/Windows/Extension و گزارش‌های تحلیلی.

### چک‌لیست نهایی قبل از کدنویسی (Go / No-Go)
- [ ] اعمال تغییرات بخش ۴ روی `schema-reference.sql` و تولید نسخه `v0.2.0`.
- [ ] نوشتن حداقل ۵ تست یکپارچگی روی دیتابیس (عدم هم‌پوشانی `habit_target_versions`، یکتایی `occurrence_key`، عدم حذف آبشاری Activity، و ثبت `change_log` در تراکنش).
- [ ] انتخاب Stack فنی (Backend + DB + ORM + Frontend) و شروع اسپرینت اول از **فاز ۱**.