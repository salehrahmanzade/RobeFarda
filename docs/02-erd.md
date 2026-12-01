# 02 — ERD و Cardinality روابط

## ERD مفهومی

```mermaid
erDiagram
  USER ||--o{ LIFE_AREA : owns
  USER ||--o{ TAG : owns
  USER ||--o{ VISION : owns
  USER ||--o{ GOAL : owns
  USER ||--o{ PROJECT : owns
  USER ||--o{ ACTIVITY : owns
  USER ||--o{ RECURRING_ACTIVITY_GROUP : owns
  USER ||--o{ TIME_BLOCK : owns
  GOAL ||--o{ ROADMAP : contains
  ROADMAP ||--o{ MILESTONE : contains
  GOAL }o--o{ VISION : linked
  GOAL }o--o{ LIFE_AREA : linked
  PROJECT }o--o{ GOAL : contributes_to
  PROJECT }o--o{ MILESTONE : supports
  ACTIVITY }o--o{ GOAL : linked
  ACTIVITY }o--o{ PROJECT : linked
  ACTIVITY }o--o{ VISION : linked
  ACTIVITY }o--o{ LIFE_AREA : linked
  ACTIVITY }o--o{ TAG : tagged
  ACTIVITY }o--o{ MILESTONE : linked
  RECURRING_ACTIVITY_GROUP ||--o{ ACTIVITY : generates
  ACTIVITY ||--o{ TIME_BLOCK : scheduled_as
```

## جدول Cardinality

| رابطه | نوع | قاعده |
|---|---|---|
| User → Goal/Project/Activity/Vision | 1:N | هر رکورد یک مالک |
| Goal → Roadmap | 1:N | Goal می‌تواند بدون Roadmap باشد |
| Roadmap → Milestone | 1:N | Milestone زیر یک Roadmap |
| Vision ↔ Goal | M:N | هر دو سمت اختیاری |
| Goal ↔ LifeArea | M:N | اختیاری |
| Project ↔ Goal | M:N | Project مستقل یا مشترک بین Goals |
| Project ↔ Milestone | M:N | اختیاری و تأییدشده |
| Activity ↔ Goal | M:N | اتصال مستقیم |
| Activity ↔ Project | M:N | اتصال اختیاری |
| Activity ↔ Vision | M:N | اتصال اختیاری |
| Activity ↔ LifeArea | M:N | اتصال اختیاری |
| Activity ↔ Tag | M:N | اتصال اختیاری |
| Activity ↔ Milestone | M:N | پیشنهاد فنی؛ باید تأیید شود |
| RecurringGroup → Activity | 1:N | هر occurrence یک Activity مستقل |
| Activity → TimeBlock | 1:N | چند جلسه برنامه‌ریزی ممکن است |

## نکات ساختاری مهم

1. همه M:Nها جدول واسط مستقل دارند؛ رابطه‌ها با JSON Array داخل رکورد اصلی ذخیره نشوند.
2. `Roadmap.goal_id` و `Milestone.roadmap_id` FK ساختاری‌اند؛ حذف آبشاری مجاز نیست.
3. Project و Activity مستقل‌اند؛ حذف Goal یا Milestone نباید آن‌ها را حذف کند.
4. برای روابط چندبه‌چند، عملیات Add/Remove جداگانه Sync شوند؛ جایگزینی کل آرایه روابط در کلاینت آفلاین می‌تواند تغییر دستگاه دیگر را پاک کند.
5. اگر Activity ↔ Milestone مستقیم رد شود، Progress باید فقط از مسیر Projectها عبور کند.
6. Goal چند Roadmap موازی دارد؛ Progress Goal نباید با JOIN ساده همه Milestoneها را جمع بزند، زیرا Roadmapهای دارای تعداد Milestone متفاوت ناخواسته وزن متفاوت می‌گیرند.
