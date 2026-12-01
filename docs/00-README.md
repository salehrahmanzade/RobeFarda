# LifeOS — Domain Model Specification

نسخه 0.1.0 | 2026-11-29 | وضعیت: پیش‌نویس مهندسی برای بازبینی پیش از توسعه

این بسته تصمیم‌های محصولی ثبت‌شده را به مدل دامنه، روابط، قراردادهای داده، قواعد چرخه عمر، Recurrence، Progress و Sync تبدیل می‌کند. موارد قطعی از پیشنهادهای فنی و موارد باز جدا شده‌اند؛ بنابراین این سند را نباید بدون بازبینی به‌عنوان Migration نهایی Production اجرا کرد.

## فایل‌ها
- `01-entities.md`: فهرست Entityها و مسئولیت‌ها
- `02-erd.md`: ERD و Cardinality
- `03-data-dictionary.md`: فیلدهای اصلی و اختیاری
- `04-integrity-lifecycle.md`: Referential Integrity، Archive، Cancel و Soft Delete
- `05-recurrence-progress.md`: قواعد Recurrence و Progress
- `06-sync-concurrency.md`: Offline Sync و Conflict Resolution
- `07-invariants-open-decisions.md`: Invariantها، تست‌ها و تصمیم‌های باز
- `schema-reference.sql`: اسکلت مرجع PostgreSQL

## واژگان وضعیت تصمیم
- **قطعی:** صریحاً توسط کاربر تأیید شده.
- **پیشنهاد فنی:** راهکار پیشنهادی برای تحقق تصمیم‌ها؛ نیازمند بازبینی.
- **باز:** برای نهایی‌کردن Schema یا رفتار سیستم باید تعیین تکلیف شود.

## اصول غیرقابل نقض
1. Activity هویت مستقل دارد؛ هر occurrence تکرارشونده یک Activity واقعی و مستقل است.
2. ارتباط‌های دامنه‌ای اختیاری‌اند، مگر جایی که مالکیت ساختاری الزام می‌کند.
3. Progress با مجموعه Activityهای یکتا محاسبه می‌شود، نه تعداد مسیرهای ارتباطی.
4. `Cancelled`، `Archived` و `Soft Deleted` معانی جدا دارند.
5. Type یک Activity پس از ایجاد تغییر نمی‌کند.
6. کلاینت‌ها آفلاین کار می‌کنند؛ سرور مرجع نهایی Revision و Sync است.
7. تاریخ/زمان در ذخیره‌سازی با `timestamptz` و Time Zone مشخص مدیریت می‌شود؛ تقویم شمسی در ورودی/نمایش/گزارش پشتیبانی می‌شود.
8. معماری MVP ساده می‌ماند؛ این مدل نیازمند Microservices، Event Sourcing یا CRDT نیست.

## ملاحظه حیاتی درباره Last-Write-Wins
خواسته کاربر این است که از بین دو تغییر متعارض، تغییر جدیدتر اعمال شود. ساعت دستگاه‌ها قابل اعتماد مطلق نیست؛ ممکن است اختلاف یا تغییر دستی داشته باشند. بنابراین `client_modified_at` ثبت می‌شود، اما برنده نهایی فقط بر اساس ساعت محلی انتخاب نمی‌شود. پیشنهاد: Revision و ترتیب منطقی سمت سرور مرجع باشد؛ LWW در سطح فیلد/گروه فیلد انجام شود و تعارض‌های حساس ثبت شوند. جزئیات در `06-sync-concurrency.md` آمده است.

## ترتیب پیشنهادی کار
1. تعیین موارد باز در `07-invariants-open-decisions.md`.
2. بازبینی ERD و Data Dictionary.
3. تبدیل SQL مرجع به Migrationهای واقعی و تست قیود.
4. پیاده‌سازی Domain Core، Recurrence و Progress.
5. پیاده‌سازی Outbox/Sync و Conflict Resolution.
6. توسعه API و کلاینت‌ها.
