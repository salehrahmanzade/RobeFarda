# AGENTS.md — LifeOS Coding Agent Constitution

> **مخاطب:** تمام عوامل کدنویس پروژه (**Gemini**, **ZCode**, **OpenAI Codex** و توسعه‌دهندگان انسانی).  
> پیش از خواندن، ویرایش یا تولید هر خط کد، این سند را کامل بخوانید و در تمام طول کار به آن وفادار بمانید.

---

## 1. هویت محصول و فلسفه اصلی

**LifeOS** یک سیستم مدیریت زندگی شخصی **هدف‌محور، آفلاین‌پذیر و AI-native** است (Personal-first با قابلیت رشد آینده به SaaS).  
**اصل راهبردی:** *Your Goals Should Drive Your Daily Actions.*

دو مسیر کاربری هم‌ارزش و موازی در کل محصول:
1. **Direct Mode (دستی):** تمام قابلیت‌ها (Vision، Goal، Roadmap، Milestone، Project، Activity، Today، Planner، Calendar، Notes، Living World) باید بدون نیاز به AI به‌صورت کامل قابل استفاده و ویرایش باشند.
2. **AI-first Mode (هوشمند):** کاربر با زبان طبیعی گفتگو می‌کند؛ AI پس از خواندن Context مجاز و پرسیدن سؤال‌های شفاف‌ساز، ساختار پیشنهادی (`AIProposal`) را به‌صورت بصری نمایش می‌دهد و **فقط پس از تأیید صریح کاربر** از طریق Application Use Caseها اعمال می‌کند.

---

## 2. سلسله‌مراتب اسناد و منبع حقیقت (Source of Truth)

در صورت بروز هرگونه تعارض بین اسناد پوشه `docs/`، اولویت اعتبار دقیقاً به ترتیب زیر است:

1. **`AGENTS.md`** (همین فایل — قوانین اجرایی و استک قطعی پروژه) و خلاصه اجرایی **`GEMINI.md`**
2. **`docs/schema-reference-v0.2.0.sql`** + بخش SQL در **`docs/ai_native_lifeos_v0_2_0.md`** (سند `09` — منبع حقیقت ساختار دیتابیس، شامل یادداشت‌های اصلاحی `docs/ARCHITECTURE.md`)
3. **`docs/lifeos_v0_2_0.md`** (همان سند `08` — اصلاحیه‌های قطعی v0.2.0 بر نسخه اولیه)
4. **`docs/ai_native_lifeos_v0_2_0.md`** (همان سند `09`) و **`docs/LifeOS-AI-Native-Requirements.fa.md`** (مشخصات AI Brain، Living World و اتصالات)
5. **`DESIGN.md`** (سیستم طراحی RobeFarda، مرجع تصویری هر بخش، تم‌های *Morning Mist & Canopy* و *Midnight Woods* و قواعد `RTL`)
6. **اسناد تجمیعی مهندسی و محصول:** **`docs/PRD.md`**، **`docs/ARCHITECTURE.md`**، **`docs/STATUS.md`** و **`docs/adr/`** (تلفیق فلسفه محصول، مرزهای معماری، وضعیت زنده و ADRها)
7. **اسناد پایه `docs/00-README.md` تا `docs/07-invariants-open-decisions.md` (نسخه v0.1.0)** (تنها در بخش‌هایی که توسط سند `08` یا `schema-reference-v0.2.0.sql` نقض یا اصلاح نشده‌اند)
8. **فولدرهای مرجع در ریشه پروژه (با رعایت دقیق مرز لایسنس):**
   - **`synapse-os/` (MIT):** صرفاً برای الهام الگوی مهندسی در ۳ حوزه (AI Skills/Index-first Context، Living Visualization و AI-first UX)؛ **کپی مدل داده Markdown/Node یا استعاره کیهانی آن ممنوع است**.
   - **`btime-desktop/` (MIT):** صرفاً الهام/بازاستفاده الگوی پوسته Electron برای کلاینت Windows Phase 5 (با حفظ اعلان لایسنس MIT در صورت اقتباس)؛ **کپی الگوی تاریخ `+3.5h` یا `strict: false` ممنوع است**.
   - **`widgetify-extension/` (لایسنس اختصاصی/غیرتجاری — Commercial/Redistribution Prohibited):** **کپی هرگونه کد، CSS، فونت یا دارایی از آن اکیداً ممنوع است**؛ اکستنشن مرورگر Phase 5 باید به‌صورت **Cleanroom WXT** پیاده‌سازی شود.

---

## 3. استک فنی قطعی و ممنوعیت‌های زیرساختی (MVP)

### استک مصوب
| لایه | تکنولوژی مصوب |
|---|---|
| **Fullstack App & API** | **Next.js (App Router)** + **TypeScript (Strict)** + **Route Handlers** |
| **Database & ORM** | **PostgreSQL** (مرکزی روی VPS) + **Drizzle ORM** |
| **Validation** | **Zod** (مرزهای API، Tool Callها و Domain) |
| **Web UI** | **React** + **Tailwind CSS** + **shadcn/ui** (مطابق **`DESIGN.md`** — پشتیبانی کامل **RTL، فارسی و تقویم شمسی**) |
| **Offline Local DB** | Web: `IndexedDB + Dexie` · Android: `Capacitor + SQLite` · Windows: `Electron (MIT؛ الگوی پوسته btime-desktop) + SQLite` · Extension: `MV3 (Cleanroom WXT) + IndexedDB` |
| **Offline Sync** | **Outbox + Push/Pull + Cursor (`change_log.seq`) + Polling / Foreground Sync** |
| **AI Providers** | **Provider Adapter** مستقل (Google Gemini API، OpenAI API و توسعه‌پذیر) |
| **Calendar** | تقویم داخلی + **Google Calendar API (OAuth 2.0 مستقل)** |

### ممنوعیت‌های اکید در MVP (Overengineering ممنوع)
از افزودن این موارد بدون دستور صریح مالک محصول **اکیداً خودداری کنید**:
- سرور **NestJS** جداگانه در کنار Next.js
- **Microservices**، **Kubernetes**، **Redis**، **BullMQ** یا Message Broker
- **CRDT** یا **Event Sourcing**
- **WebSocket** سنگین برای کل سیستم (برای Sync از Polling/Cursor و برای استریم پاسخ AI از **SSE / HTTP Streaming** استاندارد Next.js استفاده شود)
- **Local LLM** یا **Vector DB / Embeddings** پیش از اثبات نیاز
- سیستم **Multi-tenant SaaS / Organizations / RBAC** (فقط `user_id` و Composite FK در دیتابیس از روز اول حفظ شود)

---

## 4. معماری لایه‌ای و مرزهای کد

ساختار پیشنهادی داخل پروژه (قابل تطبیق با وضعیت فعلی Repository):

```text
src/
├── app/                 # Next.js Pages & Route Handlers (فقط Routing + Validation + فراخوانی Use Case)
├── components/          # کامپوننت‌های React منطبق با DESIGN.md (RTL، shadcn/ui؛ قابل اشتراک با Electron و WXT)
├── domain/              # موجودیت‌ها، Value Objects، Progress Engine (Pure)، Recurrence Rules، Lifecycle
├── application/         # Use Cases و Portها (تنها مسیر مجاز برای تغییر داده از UI، AI و Sync)
├── infrastructure/
│   ├── db/              # Drizzle Schema، Migrations، Repositories و Unit of Work
│   ├── sync/            # Outbox، Change Log، Cursor Pull، Conflict Resolution
│   ├── ai/              # Orchestrator، Context Builder، Skills، Providers، Tool Allowlist
│   ├── calendar/        # Google Calendar OAuth & Sync Adapter
│   └── crypto/          # رمزنگاری AES-256-GCM برای کلیدهای API و توکن‌ها
└── shared/              # ابزارهای خالص مشترک: date-time/ (شمسی + IANA TZ)، Zod Schemas، LexoRank، RTL
```

**قوانین طلایی معماری:**
- `domain/`، `application/` و `shared/` **هیچ وابستگی** به `next/*` یا `react` نباید داشته باشند.
- منطق تجاری (Business Logic)، محاسبه Progress یا Recurrence هرگز نباید در React Component یا Route Handler نوشته شود.
- `components/` نباید مستقیماً `infrastructure/` یا عملیات تغییر داده `domain/` را ایمپورت کند (ارتباط صرفاً از طریق API / DTO و اشتراک `shared/`).
- هر تغییر داده (چه از Direct UI، چه از AI پس از تأیید، چه از Sync Push) باید از `application/` عبور کند و در همان تراکنش داخل جدول `change_log` ثبت شود.

---

## 5. قوانین غیرقابل نقض دامنه (Domain Invariants)

1. **مدل یکپارچه Habit در برابر Recurrence (اصلاحیه `08`):**
   - `Activity` موجودیت مشترک با `type IN ('task', 'todo', 'habit')` است و `type` پس از ایجاد **Immutable** است (تغییر Type = Soft Delete قبلی + Create جدید با UUID جدید).
   - **Habit** همیشه **یک رکورد پایدار** در `activities` است (`recurring_group_id IS NULL`)؛ ثبت روزانه در `habit_checkins` (فقط Completed/Missed؛ بدون Skipped؛ Backfill با تفکیک `occurrence_date` و `recorded_at`) و تغییر هدف نسخه‌دار در `habit_target_versions` با قید `EXCLUDE USING gist`.
   - `recurring_activity_groups` منحصراً برای **`task` و `todo`** است و هر نوبت آن یک `Activity` مستقل با `occurrence_key` قطعی (بدون `rule_version`) و پشتیبانی از `is_detached` است.
2. **استقلال داده‌ها و چرخه حیات (Lifecycle):**
   - `Cancelled`، `Archived` و `Soft Deleted` سه مفهوم کاملاً جدا هستند.
   - `ON DELETE CASCADE` از `Goal` / `Project` / `Milestone` / `RecurringGroup` به `Activity` **ممنوع** است.
   - تمام جداول اصلی و M:N باید `user_id` (با Composite FK)، `deleted_at` (Tombstone برای Sync) و `server_revision` داشته باشند.
   - مرتب‌سازی آفلاین با `sort_key` رشته‌ای (Fractional Indexing / LexoRank) انجام شود.
3. **موتور Progress (Pure Function واحد):**
   - `Progress`، `Status` و `Completion` مستقل‌اند.
   - حالت `automatic`: محاسبه تخت روی `SELECT DISTINCT activity_id` (جلوگیری کامل از Double Counting).
   - حالت `weighted_automatic`: تجمیع سلسله‌مراتبی با اعتبارسنجی مجموع وزن‌ها (۱۰۰٪).
   - `Completed + Archived` در محاسبه می‌ماند؛ `Cancelled`، `Soft Deleted` و `Open + Archived` از مخرج جاری خارج‌اند.
4. **زمان و تقویم شمسی:**
   - ذخیره‌سازی همواره `timestamptz` + `timezone` (IANA). تبدیل شمسی و مرز روز فقط در لایه مرکزی `shared/date-time/`.
   - `scheduled_at`، `due_at`، `planned_for_date` (My Day) و `time_blocks` مفاهیم مستقل‌اند.
5. **امنیت AI و اتصالات:**
   - AI هرگز دسترسی مستقیم به SQL ندارد و فقط از طریق Toolهای Allowlist‌شده با `user_id` کار می‌کند.
   - تمام تغییرات ساختاری AI باید در `ai_proposals` ثبت، Preview و با تأیید صریح کاربر اجرا شوند و در `ai_audit_events` (با `undo_plan`) لاگ شوند.
   - ورود به LifeOS، اتصال Google Calendar OAuth و اتصال AI Provider (Gemini/OpenAI) سه جریان کاملاً مستقل‌اند. رمز عبور، Cookie یا Session غیررسمی کاربر هرگز دریافت نمی‌شود و کلیدهای API با **AES-256-GCM** (کلید خارج از DB) رمزنگاری می‌شوند.

---

## 6. استاندارد کیفیت کد و همکاری چندعاملی (Gemini / ZCode / Codex)

از آنجا که چند عامل AI به‌صورت نوبتی روی این ریپازیتوری کار می‌کنند، رعایت این پروتکل در **هر جلسه** اجباری است:

1. **شروع هر جلسه:**
   - ابتدا `git status`، `package.json` و ساختار فعلی پوشه‌ها را بررسی کن. چیزی را که از قبل پیاده شده دوباره نساز.
   - اگر بین کد موجود و اسناد تعارضی دیدی، قبل از بازنویسی خودسرانه، منشأ تعارض را گزارش کن.
2. **کیفیت کد:**
   - `strict: true` در TypeScript؛ استفاده از `any` ممنوع است (مگر با دلیل مستند و محدود).
   - **هیچ دکمه نمایشی، Handler خالی، Mock پنهان یا Placeholder** تحویل نده. هر Vertical Slice باید از UI تا DB واقعی و کارا باشد.
   - برای `Progress Engine`، `Recurrence`، `Date/Jalali`، `Lifecycle` و `Sync Idempotency` نوشتن Unit/Integration Test اجباری است.
3. **نحوه تعامل با مالک محصول:**
   - برای جزئیات کم‌اهمیت UI سؤال نپرس؛ از استانداردهای `DESIGN.md`، `shadcn/ui` و قوانین `RTL` استفاده کن.
   - فقط برای تصمیم‌های مهم دامنه‌ای، امنیتی یا معماری سؤال بپرس (حداکثر **یک سؤال کلیدی** در هر نوبت).
   - تصمیم‌های قطعی ثبت‌شده در این سند و سند `08` (`docs/lifeos_v0_2_0.md`) را دوباره نپرس.
4. **پایان هر جلسه / فاز (Handoff Checklist):**
   - پیش از پایان کار، `typecheck`، `lint` و `test` را اجرا کن و از عبور آن‌ها مطمئن شو.
   - گزارش کوتاه پایان کار را با این ۴ مورد ارائه بده:
     1. فایل‌های ساخته‌شده یا تغییرکرده
     2. تست‌ها و Migrationهای اجراشده
     3. تصمیم‌های فنی گرفته‌شده
     4. قدم بعدی دقیق برای عامل یا جلسه بعدی

---

## 7. ترتیب فازبندی اجرای MVP

توسعه را دقیقاً به این ترتیب پیش ببرید (پیش از تثبیت Core Domain سراغ UI پیچیده یا AI Agent نروید):

- **Phase 0 (Foundation):** بررسی Repo، راه‌اندازی Next.js + Drizzle + PostgreSQL + Zod، پیاده‌سازی Migration اولیه بر اساس `docs/schema-reference-v0.2.0.sql` و لایه `src/shared/date-time/` (شمسی/Timezone).
- **Phase 1 (Core Domain & Vertical Slice):** پیاده‌سازی Use Caseها و CRUD کامل برای `LifeArea`, `Vision`, `Goal`, `Roadmap`, `Milestone`, `Project`, `Activity`, `Note` و روابط M:N + تست‌های Lifecycle.
- **Phase 2 (Execution & Planning):** صفحه `Today` (سه بخش Tasks / Todos / Habits)، `activity_steps`، `Habit Check-in` (با Missed خودکار و Backfill)، `Recurrence` پایه، `Daily/Weekly Planner` و `TimeBlock`/`TimeEntry`.
- **Phase 3 (Progress & Living World v1):** پیاده‌سازی `Progress Engine` (با Deduplication و تست کامل) + نسخه اول `Knowledge Hub` (Domain Graph + Progress Landscape با استعاره جاده، ایستگاه، پرچم و رشد سبز).
- **Phase 4 (AI Brain MVP):** `Provider Adapter` (Gemini/OpenAI)، `Index-first Context Builder`، صف Single-flight، Skillهای `capture`, `goal-coach`, `roadmap-architect`, `daily-weekly-planner`, `reviewer` + چرخه `ai_proposals` → Visual Preview → Approval → `ai_audit_events` (Undo).
- **Phase 5 (Offline Sync, Clients & Integrations):** پیاده‌سازی کامل `Outbox` + `Push/Pull` بر مبنای `change_log.seq` روی Web (`Dexie`)، سپس کلاینت‌های Android (`Capacitor`)، Windows (`Electron` MIT با الگوی پوسته `btime-desktop`)، Extension (`MV3 Cleanroom WXT` بدون کپی از `widgetify-extension`) و در نهایت `Google Calendar OAuth & Sync`.
