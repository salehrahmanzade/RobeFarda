# 04 — Referential Integrity و Lifecycle

## Tenant / مالکیت
- هر رکورد اصلی به یک User تعلق دارد.
- هر رابطه باید تضمین کند دو طرف متعلق به یک User هستند؛ صرف FK روی ID کافی نیست. از Composite FK مانند `(user_id, entity_id)` به Unique `(user_id,id)` یا کنترل تراکنشی استفاده شود.
- API باید مالکیت را سمت سرور بررسی کند؛ ID قابل حدس/ارسال نباید دسترسی بین کاربران ایجاد کند.

## Referential Integrity
- Goal → Roadmap و Roadmap → Milestone روابط ساختاری‌اند.
- Activity، Project، Vision و Goal در روابط M:N مستقل‌اند.
- `ON DELETE CASCADE` از Goal/Project/Milestone/RecurringGroup به Activity ممنوع است.
- حذف رابطه یعنی حذف رکورد جدول واسط؛ حذف Entity مستقل نیست.
- حذف فیزیکی رکوردهای دامنه در عملیات عادی ممنوع باشد.

## سه مفهوم مستقل

### Cancelled
وضعیت عملیاتی یک Activity/Occurrence/TimeBlock یا Group. در فهرست فعال نمایش داده نمی‌شود و در Progress به‌عنوان کار انجام‌نشده محاسبه نمی‌شود. سابقه حفظ می‌شود. لغو Group، occurrenceهای آینده را Cancel می‌کند و گذشته را تغییر نمی‌دهد.

### Archived
از چرخه فعال و نماهای پیش‌فرض خارج شده، اما داده و تاریخچه حفظ شده‌اند. Unarchive ممکن است. Archive به معنی Completed یا Cancelled نیست. Activity می‌تواند Completed و سپس Archived باشد.

### Soft Deleted
برای رکورد اشتباه یا جایگزین‌شونده؛ `deleted_at` ثبت می‌شود و رکورد در دیتابیس باقی می‌ماند. از فهرست/جست‌وجو و محاسبات فعال خارج می‌شود. Restore همان ID، Type، روابط و تاریخچه را برمی‌گرداند.

## Type immutable
تغییر Type Activity مجاز نیست. برای تبدیل Task به Habit:
1. Activity قبلی Soft Delete شود.
2. Activity جدید با ID جدید و Type جدید ساخته شود.
3. انتقال خودکار ارتباط‌ها و تاریخچه انجام نشود.
4. Restore رکورد قبلی Type را تغییر نمی‌دهد.

## Restore
Restore باید Transactional باشد: بررسی مالکیت، بررسی Unique Constraint، بازگرداندن deleted_at، اعتبارسنجی روابط قبلی و ثبت تغییر Sync/Audit. اگر والد هنوز Soft Deleted است، Restore والد به‌صورت خودکار انجام نشود؛ رابطه حفظ و وضعیت آن در UI روشن شود.

## رفتار Parent
Soft Delete/Archive یک Goal یا Project نباید Activityهای مرتبط را حذف کند. ارتباط‌ها می‌توانند حفظ شوند تا Restore والد یا مراجعه تاریخی ممکن باشد. نماهای عادی می‌توانند Entityهای دارای والد غیرفعال را فیلتر یا با هشدار نشان دهند.

## Unique Constraints
برای Tag/LifeArea نام یکتا در محدوده User باشد. باید تعیین شود پس از Soft Delete نام قابل استفاده مجدد است یا خیر؛ اگر بله، Partial Unique Index روی `deleted_at IS NULL` لازم است.

## قواعد Progress مرتبط با Lifecycle
- Cancelled و Soft Deleted از Progress جاری خارج شوند.
- Activity انجام‌شده و Archived نباید سهم تاریخی خود را از دست بدهد.
- سیاست Activity باز و Archived در Progress جاری باید نهایی شود؛ پیشنهاد اولیه: از Scope جاری خارج شود، اما Snapshot تاریخی حفظ شود.
