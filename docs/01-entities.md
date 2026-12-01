# 01 — فهرست رسمی Entityها و مسئولیت‌ها

## هسته مالکیت و طبقه‌بندی

### User
مالک داده‌ها و مرز Tenant. حتی اگر MVP تک‌کاربره باشد، `user_id` از ابتدا در مدل پیش‌بینی شود تا توسعه آینده نیازمند بازطراحی مالکیت نباشد.

### LifeArea
حوزه کلان زندگی با مدل Fixed + Custom. نمونه‌های پیش‌فرض توسط سیستم ارائه می‌شوند؛ کاربر می‌تواند حوزه بسازد، ویرایش کند، مرتب کند و Archive کند. Goal، Habit و Activity می‌توانند صفر تا چند LifeArea داشته باشند. LifeArea با Tag متفاوت است.

### Tag
برچسب موضوعی/مدیریتی جزئی‌تر برای فیلتر، جست‌وجو و Analytics؛ مثل ورزش، تغذیه، مطالعه و امور مالی. اختیاری و قابل استفاده مجدد.

## Vision و هدف‌گذاری

### Vision
آرزو، تصویر ذهنی، مقصد یا محتوای الهام‌بخش مستقل؛ می‌تواند عنوان، توضیح، تصویر و لینک داشته باشد. بدون Goal نیز معتبر است. رابطه Vision ↔ Goal چندبه‌چند و اختیاری است. Activity نیز می‌تواند به Vision متصل شود.

### Goal
نتیجه یا دستاورد موردنظر. ساخت اولیه با عنوان کافی است و توضیحات، Why، تاریخ‌ها، تصویر و تنظیم Progress اختیاری‌اند. می‌تواند چند LifeArea، چند Vision و چند Roadmap داشته باشد. می‌تواند Activity مستقیم و نیز Activityهای غیرمستقیم از مسیر Project/Milestone داشته باشد. Project می‌تواند به چند Goal متصل شود.

### Roadmap
مسیر مستقل برای رسیدن به یک Goal. هر Roadmap متعلق به یک Goal است؛ هر Goal می‌تواند چند Roadmap موازی داشته باشد. Roadmapها می‌توانند مستقل از یکدیگر پیش بروند.

### Milestone
نقطه عطف داخل یک Roadmap. هر Milestone متعلق به یک Roadmap است. می‌تواند به چند Project متصل شود و (پیشنهاد فنی) Activity مستقیم نیز داشته باشد. معیار تکمیل Manual، Automatic یا Hybrid است.

### Project
ظرف اجرایی مستقل برای مجموعه Activityها. بدون Goal نیز معتبر است و می‌تواند به چند Goal و چند Milestone متصل شود. Activity ↔ Project چندبه‌چند و اختیاری است. Progress: Manual، Automatic یا Weighted Automatic.

## اقدام و زمان

### Activity
واحد اصلی اقدام با Typeهای `task`، `todo` و `habit`. Type پس از ایجاد immutable است. می‌تواند صفر تا چند Goal، Project، Vision، LifeArea و Tag داشته باشد. Scheduled Date و Due Date مستقل‌اند. Estimated Duration و Actual Duration پشتیبانی می‌شوند. Activity با حذف/Archive والد حذف نمی‌شود.

- Task/Todo یک مدل مشترک‌اند؛ زمان‌بندی دقیق روی نحوه نمایش در Tasks یا Todos اثر می‌گذارد، نه بر هویت موجودیت.
- Habit یکی از Typeهاست و Check-in/Target Version قواعد ویژه دارد.
- تغییر Type: Soft Delete Activity قبلی + ساخت Activity جدید با ID جدید؛ انتقال تاریخچه و روابط خودکار نیست.

### RecurringActivityGroup
گروهی که Recurrence Rule مشترک را نگه می‌دارد. هر نوبت، Activity مستقل با ID، وضعیت، زمان تخمینی و واقعی مستقل است. Activity غیرتکراری `recurring_group_id = NULL` دارد. Group Rule نسخه‌دار است؛ تغییر آینده نباید گذشته را بازنویسی کند.

### TimeBlock
بازه برنامه‌ریزی‌شده در Calendar/Planner. می‌تواند به Activity وصل باشد یا مستقل بماند. هر Activity ممکن است چند TimeBlock داشته باشد. TimeBlock برنامه‌ریزی است، نه زمان واقعی انجام.

### TimeEntry (پیشنهاد تکمیلی)
ثبت جلسه/مدت واقعی صرف‌شده روی Activity. چون ممکن است یک کار چند جلسه داشته باشد، ذخیره فقط یک `actual_duration` روی Activity محدودکننده است. Actual Duration می‌تواند مجموع TimeEntryها باشد.

## یکپارچه‌سازی و زیرساخت

### CalendarConnection
اتصال به Provider مانند Google Calendar، شامل وضعیت اتصال، تنظیمات و توکن‌های امن (توکن‌ها در Secret Storage/Encryption، نه متن ساده).

### ExternalCalendarEvent
نماینده/نگاشت رویداد خارجی با Provider ID، External ID، ETag/نسخه، آخرین Sync و ارتباط اختیاری با TimeBlock یا Activity. رویداد خارجی را نباید بدون نگاشت صریح، Activity داخلی فرض کرد.

### HabitTargetVersion و HabitCheckin
هدف Habit در طول زمان نسخه‌بندی می‌شود تا تغییر هدف ماه آینده گذشته را تغییر ندهد. Check-in روزانه تاریخ وقوع را از زمان ثبت واقعی جدا می‌کند.

### SyncOperation / ConflictRecord
موجودیت‌های زیرساختی: Outbox/عملیات Sync، Cursor دریافت تغییرات و ثبت تعارض. این‌ها نباید به پیچیدگی Event Sourcing تبدیل شوند.

## مرزبندی مسئولیت
این مرزبندی Aggregate پیشنهادی است، نه Microservice:
- Goal و تنظیمات Progress آن
- Roadmap و Milestoneهای متعلق به آن
- Project و تنظیمات Progress آن
- Activity و ویژگی‌های Type-specific
- Recurring Group و نسخه‌های Rule؛ occurrenceها مستقل‌اند
- Calendar Connection و mapping رویداد خارجی
