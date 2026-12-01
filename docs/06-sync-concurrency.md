# 06 — Offline Sync و Concurrency

## مسئله
Activity ممکن است هم‌زمان روی Android، Windows، Web و Extension تغییر کند؛ دستگاه‌ها می‌توانند آفلاین باشند. Sync نباید صرفاً کل رکورد را overwrite کند.

## اجزای MVP
- Local DB در هر کلاینت.
- Outbox محلی برای Mutationهای ارسال‌نشده.
- API مرکزی و PostgreSQL.
- UUID برای Entity و `operation_id` برای Mutation.
- `base_server_revision` برای optimistic concurrency.
- Cursor برای Pull تغییرات.
- ConflictRecord برای تعارض حل‌نشده.

نیازی به CRDT، Message Broker یا Event Sourcing نیست.

## قرارداد Mutation
`operation_id`، `entity_type`، `entity_id`، `operation_kind`، `payload/patch`، `base_server_revision`، `client_id`، `client_modified_at`، `client_sequence` و `schema_version`.

سرور:
1. operation_id را بررسی می‌کند؛ اگر قبلاً اعمال شده، همان Ack را برمی‌گرداند.
2. مالکیت و اعتبار داده را بررسی می‌کند.
3. Revision فعلی را با base revision مقایسه می‌کند.
4. Patchهای مستقل را Merge و تعارض یک Field Group را تشخیص می‌دهد.
5. تغییر، Revision، Change Log و Ack را در یک Transaction ثبت می‌کند یا Conflict ایجاد می‌کند.

## سیاست «تغییر جدیدتر برنده است»
این خواسته کاربر ثبت شده است، اما ساعت دستگاه به‌تنهایی قابل اعتماد نیست: ساعت موبایل ممکن است جلو/عقب باشد یا دستی تغییر کند. بنابراین:
- `client_modified_at` حفظ شود، اما authoritative نباشد.
- سرور `server_received_at` و `server_revision` تخصیص دهد.
- برای تغییر یک فیلد مشترک، LWW با ترتیب منطقی معتبر سمت سرور/Revision انجام شود.
- برای فیلدهای مستقل، Patch Merge انجام شود؛ مثلاً تغییر عنوان نباید تغییر Completion را overwrite کند.
- اگر دو تغییر هم‌زمان و از یک Base Revision روی یک Field Group متعارض باشند، سیاست LWW اعمال و Conflict/Audit ثبت شود؛ برای فیلدهای حساس امکان نگه‌داشتن Conflict برای انتخاب دستی باقی بماند.
- زمان دستگاه signal کمکی برای ترتیب و عیب‌یابی است، نه تضمین ترتیب واقعی.

**پیشنهاد MVP:** LWW در سطح Field Group با Server Revision/ترتیب منطقی؛ نه LWW روی کل JSON Entity. این نزدیک‌ترین پیاده‌سازی امن به ترجیح کاربر برای اعمال تغییر جدیدتر است.

## Field Groups
- Content: title, description
- Scheduling: scheduled_at, due_at, timezone
- Completion: completion_state, completed_at
- Relations: link add/remove
- Habit Config
- Lifecycle: archived_at, deleted_at
- Recurrence Override

## روابط M:N در Sync
Add/Remove هر رابطه عملیات مجزا باشد. ارسال کل آرایه روابط از دستگاه قدیمی ممکن است رابطه‌ای را که روی دستگاه دیگر اضافه شده حذف کند.

## وابستگی عملیات
اگر Activity و رابطه‌اش هر دو آفلاین ساخته شده‌اند، Outbox باید ترتیب Create Activity پیش از Create Relation را حفظ کند. در صورت نبود Parent، Retry انجام شود؛ رابطه بی‌صدا حذف نشود.

## Pull
- هر تغییر پذیرفته‌شده Revision/Cursor قابل دریافت دارد.
- Pull با pagination و ترتیب قطعی باشد.
- Cursor فقط پس از ذخیره موفق در Local DB جلو برود.
- Cancel/Archive/Soft Delete نیز تغییر قابل Sync هستند.

## Transaction Boundaries
در یک Transaction: Mutation + تغییر Entity + Revision + Ack/Change record. همچنین ایجاد occurrence + occurrence_key و تغییر Rule version + اعمال تغییرهای آینده باید تراکنشی یا batch-idempotent باشد.

## نکته مهم درباره تاریخچه
اگر LWW مقدار قبلی را جایگزین می‌کند، مقدار قبلی برای ممیزی/Conflict باید حداقل در Audit یا Conflict Record حفظ شود؛ در غیر این صورت «اعمال جدیدترین» به معنی نابودی بی‌ردپای تغییر قبلی خواهد بود.
