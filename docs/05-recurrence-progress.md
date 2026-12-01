# 05 — Recurrence و Progress

# بخش A — Recurrence Engine

## مدل مصوب
هر RecurringActivityGroup دارای Rule است؛ هر occurrence یک Activity مستقل با UUID مستقل، وضعیت مستقل، Estimated/Actual Duration مستقل و روابط مستقل است. Group فقط رابطه و قانون تکرار مشترک را فراهم می‌کند.

## Rule
ساختار JSON باید versioned و schema-validated باشد. اجزای مفهومی: `frequency`، `interval`، `by_weekday`، `by_month_day`، `count`، `until`، `local_time`، `timezone` و `rule_version`.

- Rule به Time Zone IANA وابسته است.
- زمان occurrence در منطقه زمانی Group محاسبه می‌شود.
- تاریخ شمسی برای UX/reporting پشتیبانی شود؛ Rule باید تقویم مرجع را روشن کند.
- برای روز 29/30/31 که در بعضی ماه‌ها وجود ندارد، رفتار باید مشخص باشد؛ پیشنهاد: Skip، نه جابه‌جایی پنهانی.
- DST و تغییر Offset باید تست شوند.

## تولید Idempotent
- تولید نامحدود آینده انجام نشود؛ از Rolling Horizon (مثلاً 30 تا 90 روز) استفاده شود.
- `occurrence_key` قطعی از Group + زمان محلی برنامه‌ریزی‌شده + Rule Version ساخته شود.
- Unique `(recurring_group_id, occurrence_key)` از duplicate جلوگیری کند.
- Generator چندبار اجرا شود و فقط occurrenceهای غایب را بسازد.
- `generated_by_rule_version` روی Activity ذخیره شود.

## ویرایش
- **Only this occurrence:** فقط همان Activity تغییر کند؛ Rule گروه دست‌نخورده بماند.
- **This and following:** گذشته ثابت بماند؛ Rule از مرز انتخاب‌شده نسخه جدید بگیرد. Activityهای آینده از قبل تولیدشده فقط طبق سیاست عملیات بازتنظیم شوند؛ occurrenceهایی که Override مستقل دارند بی‌صدا overwrite نشوند.
- پیشنهاد: `recurrence_rule_versions(group_id, rule_version, effective_from, rule_json)`.

## لغو و توقف
- **Only this occurrence:** همان Activity به Cancelled برود؛ Group فعال بماند.
- **This and following:** انتخاب‌شده و تمام آینده Cancel شوند؛ گذشته تغییر نکند؛ Group از مرز مشخص متوقف/نسخه‌بندی شود.
- **Stop Group:** Group متوقف و نوبت‌های آینده Cancel؛ گذشته حفظ.
- Cancelled occurrence دوباره با Generator به Open برنگردد.
- Cancelled در Progress به‌عنوان شکست یا انجام‌نشده شمرده نشود.

## Type در Group
پیشنهاد: Group دارای `activity_type` باشد و همه occurrenceها همان Type را بگیرند. تغییر Type یعنی ساخت Group جدید و Soft Delete/جایگزینی کنترل‌شده، نه ویرایش Rule.

# بخش B — Progress Engine

## مفاهیم مستقل
- Activity completion: open/completed/cancelled.
- Progress: عدد 0..100.
- Parent status: active/on_hold/completed/cancelled.
- Lifecycle: active/archived/soft-deleted.

Progress=100 لزوماً Status را خودکار Completed نمی‌کند، مگر سیاست صریحاً چنین کند.

## Deduplication
برای هر Parent، ابتدا مجموعه Activityهای واجد شرایط با `activity.id` یکتا تشکیل شود. اگر Activity A هم مستقیم به Goal G وصل است و هم از Project P به همان Goal می‌رسد، فقط یک بار سهم دارد. در SQL از `UNION` یا `SELECT DISTINCT activity_id` استفاده شود؛ JOINهای چندمسیره می‌توانند ردیف‌ها را ضرب کنند.

## سلسله محاسبه پیشنهادی
1. Activity: Task/Todo معمولاً 0 یا 100 بر اساس Completion؛ Habit با بازه و check-inها.
2. Project: Activityهای یکتای مرتبط.
3. Milestone: Projectهای مرتبط + Activityهای مستقیم (اگر این رابطه تأیید شود).
4. Roadmap: Milestoneهای متعلق به آن.
5. Goal: Roadmapهای موازی و ورودی‌های مستقیم/غیرمستقیم، با deduplication.

چرخه وابستگی در گراف Progress باید شناسایی و رد شود؛ به‌خصوص چون Project ↔ Milestone چندبه‌چند است.

## Mode و Weight
- Manual: مقدار کاربر، 0..100.
- Automatic: وزن برابر پیش‌فرض روی ورودی‌های منتخب.
- Weighted Automatic: وزن سفارشی؛ مجموع وزن‌ها در Scope باید 100٪ باشد.
- Hybrid Milestone: ترکیب دستی و خودکار با وزن صریح؛ فرمول دقیق هنوز باز است.
- Roadmapهای موازی: پیشنهاد وزن برابر پیش‌فرض + وزن سفارشی در سطح Goal؛ باید نهایی شود.

## Lifecycle در Progress
- Cancelled و Soft Deleted از Progress جاری خارج شوند.
- Archived Completed تاریخچه خود را حفظ کند.
- Archived Open در Progress جاری: سیاست نیازمند تصمیم؛ پیشنهاد خارج از Scope جاری.
- Habitهای آینده Missed نیستند؛ نبود Check-in پس از پایان روز محلی به‌عنوان Missed تفسیر می‌شود.

## Cache
در MVP می‌توان هنگام Query محاسبه کرد، اگر حجم داده پایین باشد. یک Progress Service واحد داشته باشید و نتیجه cache شده (در صورت نیاز) شامل `calculated_at` و `input_revision` باشد. Manual Progress داده ورودی است، نه Cache.
