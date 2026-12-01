# 07 — Invariants، Constraints و موارد باز

## Invariants: مالکیت و هویت
1. Entityهای اصلی UUID پایدار دارند؛ ID پس از Sync تغییر نمی‌کند.
2. هر Entity فقط یک User مالک دارد.
3. هیچ Relation بین دو User متفاوت مجاز نیست.
4. Revision و زمان معتبر سرور را کلاینت تعیین نمی‌کند.

## Activity
5. Type فقط task/todo/habit و پس از ایجاد immutable است.
6. تبدیل Type = Soft Delete قبلی + Create جدید با ID جدید.
7. Activity می‌تواند بدون هرکدام از ارتباط‌های Goal/Project/Vision/LifeArea/Tag وجود داشته باشد.
8. Scheduled Date و Due Date مستقل‌اند.
9. Duration منفی مجاز نیست.
10. Cancelled برابر Completed یا Missed نیست.
11. حذف Parent نباید Activity را حذف کند.

## Recurrence
12. هر Group در هر بازه زمانی دقیقاً یک Rule Version مؤثر دارد.
13. هر occurrence یک Activity مستقل است.
14. `(group_id, occurrence_key)` یکتا است.
15. Generator باید Idempotent باشد.
16. تغییر Rule گذشته را بازنویسی نمی‌کند.
17. Only this occurrence فقط همان Activity را تغییر می‌دهد.
18. This and following فقط انتخاب‌شده و آینده را تغییر می‌دهد.
19. Stop Group آینده را Cancel می‌کند و گذشته را نگه می‌دارد.
20. Occurrence دارای Override مستقل نباید بی‌صدا overwrite شود.

## Habit
21. Check-in به تاریخ وقوع محلی وابسته است.
22. برای هر Habit و occurrence_date یک Check-in جاری وجود دارد.
23. `occurrence_date` با `recorded_at` متفاوت است.
24. نبود Check-in تا پایان روز محلی = Missed؛ روز آینده Missed نیست.
25. Target Versionها هم‌پوشانی ندارند و گذشته را تغییر نمی‌دهند.

## Progress
26. هر Activity در محاسبه یک Parent حداکثر یک بار شمرده می‌شود.
27. Progress در بازه 0..100 است.
28. وزن‌ها معتبر و مجموعشان در Scope دقیقاً 100٪ (با tolerance) است.
29. Cancelled و Soft Deleted از Progress جاری خارج‌اند.
30. Progress و Status مستقل‌اند.
31. چرخه در گراف محاسباتی رد/شناسایی می‌شود.

## Lifecycle و Integrity
32. Archive حذف داده نیست.
33. Soft Delete حذف فیزیکی نیست.
34. Restore همان ID و Type را بازمی‌گرداند.
35. Restore روابط را اعتبارسنجی می‌کند.
36. FK آبشاری به Activityهای مستقل ممنوع است.
37. Cancelled، Archived و Soft Deleted معانی جدا دارند.

## زمان و Calendar
38. TimeBlock باید `ends_at > starts_at` داشته باشد.
39. TimeBlock برنامه‌ریزی و TimeEntry ثبت زمان واقعی است.
40. زمان‌ها timezone-aware ذخیره شوند.
41. Recurrence/Habit باید Time Zone روشن داشته باشند.
42. External Event با Provider + External ID یکتا نگاشت شود.
43. Sync دوطرفه نباید loop یا duplicate ایجاد کند.

## Sync
44. هر Mutation دارای idempotency key یکتا است.
45. تکرار همان Mutation دوباره اعمال نمی‌شود.
46. Mutation دارای base revision است.
47. تعارض یک Field Group طبق LWW/Conflict policy حل می‌شود.
48. تعارض حساس بی‌صدا حذف نمی‌شود.
49. Outbox تا Ack معتبر پاک نمی‌شود.
50. Cursor فقط پس از commit محلی جلو می‌رود.

## Acceptance Tests ضروری
- یک Activity از دو مسیر به یک Goal برسد: فقط یک بار شمرده شود.
- Sync یک operation دو بار: فقط یک بار اعمال شود.
- دو دستگاه Content و Completion را جدا تغییر دهند: هر دو تغییر حفظ شوند.
- ساعت یک دستگاه 15 دقیقه جلو باشد: به‌تنهایی برنده را تعیین نکند.
- Generator دو بار اجرا شود: occurrence تکراری نسازد.
- Rule از چهارشنبه به پنجشنبه تغییر کند: گذشته ثابت بماند.
- لغو فقط این نوبت: فقط همان occurrence Cancel شود.
- لغو این نوبت و آینده: آینده Cancel، گذشته بدون تغییر.
- Goal Soft Delete شود: Activityهای مرتبط باقی بمانند.
- Activity Restore شود: همان ID و روابط قبلی.
- Type تغییر کند: ID جدید و قبلی Soft Deleted.
- وزن‌های نامعتبر: ذخیره رد شود.
- TimeBlock با End قبل از Start: ذخیره رد شود.

## موارد باز اثرگذار بر Schema/Behavior
1. **Activity ↔ Milestone مستقیم:** این سند آن را پیشنهاد کرده؛ تأیید/رد لازم است.
2. **Progress چند Roadmap موازی:** پیشنهاد وزن برابر پیش‌فرض و وزن سفارشی در Goal؛ تصمیم نهایی لازم است.
3. **Progress و Archive:** Activity بازِ Archived از مخرج جاری حذف شود یا در Snapshot بماند؟ پیشنهاد: خارج از Scope جاری، تاریخچه حفظ.
4. **Hybrid Milestone:** وزن بخش دستی و خودکار دقیقاً چگونه ترکیب شود؟ پیشنهاد: وزن‌های صریح با مجموع 100٪.
5. **Time Tracking:** چند TimeEntry برای یک Activity مجاز باشد؟ پیشنهاد بله؛ امکان ورود دستی Actual Duration نیز روشن شود.
6. **Habit Quantity/Duration:** تصمیم فعلی ثبت روزانه فقط Completed/Missed است و مقدار واقعی روزانه ثبت نمی‌شود؛ باید تأیید شود که همین محدودیت در MVP باقی می‌ماند.
7. **Google Calendar:** مالکیت فیلدها، حذف دوطرفه و Conflict Policy هنوز نهایی نیست.
8. **تقویم Recurrence:** تقویم مرجع Rule و رفتار روز 29/30/31 باید تثبیت شود.
9. **User/Auth:** MVP واقعاً تک‌کاربره است یا Auth چندکاربره از ابتدا لازم است؟ پیشنهاد: user_id از ابتدا، Auth متناسب با MVP.
10. **Unique بعد از Soft Delete:** نام Tag/LifeArea بعد از حذف نرم قابل استفاده مجدد باشد یا رزرو بماند؟

## Gate قبل از Migration نهایی
حداقل موارد 1 تا 5، 7 تا 9 باید تعیین تکلیف شوند. این‌ها پرسش‌های UI نیستند؛ روی Schema، محاسبات و Sync اثر مستقیم دارند.
