# 09 — مشخصات فنی لایه AI-Native، دنیای زنده (Living World) و اتصال سرویس‌ها

نسخه `0.2.0-ai` | مکمل مستندات `00` تا `08` و `schema-reference-v0.2.0.sql`  
مخزن مرجع جهت الگوبرداری فنی: `synapse-os` (کلون‌شده در فولدر مرجع کنار پروژه)

---

## ۱. دستورکار مستقیم برای AI کدنویس (Coding Agent Playbook)

این سند برای هدایت توسعه **LifeOS** نوشته شده است. مخزن `synapse-os` صرفاً به‌عنوان **مرجع الگوی مهندسی** (Reference Implementation) برای ۳ ستون زیر در کنار پروژه کلون شده است:
1. **AI Brain** (مهارت‌محور، Index-first Context، حافظه، Review و صف اجرای Single-flight)
2. **Living Visualization** (گراف تعاملی زنده و جریان نوری عملیات AI)
3. **AI-first UX** (کنترل سیستم با زبان طبیعی در کنار ویرایش دستی کامل)

### نقشه اقتباس از `synapse-os` به `LifeOS`

| بخش در `synapse-os` | الگویی که باید اقتباس شود | نحوه پیاده‌سازی در `LifeOS v0.2.0` | آنچه **ممنوع** است کپی شود |
|---|---|---|---|
| `packages/brain` | قرارداد یکپارچه `BrainEngine` برای پشتیبانی از چند موتور (API و CLI) | پکیج `packages/ai-providers` با Adapter استاندارد برای Gemini، OpenAI و حالت اختیاری CLI محلی | وابستگی منطق دامنه به یک Provider خاص |
| `packages/vault-template/.claude` | تفکیک Skillها (`capture`, `daily`, `weekly`, `review`, `ask`) و قواعد کوتاه | پکیج `packages/ai-skills` با ورودی/خروجی Zod Schema و لیست مجاز Toolها | ذخیره دستورالعمل‌ها یا داده‌ها در فایل Markdown به جای PostgreSQL |
| `packages/core` (`INDEX.md`) | الگوی **Index-first Context** (ارسال خلاصه زیر ۲.۵k توکن به مدل قبل از خواندن جزئیات) | `ContextBuilder` که یک Snapshot فشرده از `goals`, `projects`, `activities` فعال می‌سازد و جزئیات را با Tool می‌خواند | ارسال کل جدول‌های دیتابیس داخل Prompt |
| `apps/server` (Run Queue & WS) | صف اجرای **Single-flight** برای جلوگیری از تداخل دو اجرای هم‌زمان AI + ایونت‌های زنده WebSocket | صف per-user در Backend + پخش رویدادهای زنده برای UI و گراف | جایگزینی Transactionهای دیتابیس با Git Commit |
| `apps/web` (Three.js / Graph) | تکنیک‌های Layout، فیلتر، انتخاب Node و نمایش زنده Read/Writeهای AI | دو نمای مکمل **Domain Graph** و **Living World** (جاده، ایستگاه، پرچم، رشد سبز) | کپی کردن استعاره کیهانی/مغز یا مدل Node تخت به جای سلسله‌مراتب LifeOS |

### قوانین غیرقابل نقض برای AI کدنویس
1. **منبع حقیقت فقط PostgreSQL (`schema-reference-v0.2.0.sql`) است.** هیچ داده دامنه‌ای نباید در فایل Markdown یا حافظه مدل نگهداری شود.
2. **مدل یکپارچه Habit و Offline Sync حفظ شود:** هر تغییری که AI پس از تأیید کاربر ایجاد می‌کند، باید دقیقاً از **Application Services** عبور کند و در همان تراکنش داخل جدول `change_log` ثبت شود تا کلاینت‌های آفلاین آن را Pull کنند.
3. **AI هرگز دسترسی مستقیم به SQL ندارد.** تمام خواندن‌ها و نوشتن‌ها فقط از طریق Toolهای Allowlist‌شده با `user_id` اجباری انجام می‌شود.
4. **LifeOS باید بدون AI کاملاً کار کند (AI-native, not AI-dependent).**

---

## ۲. معماری دوحالته: AI-first Mode + Direct Mode

کاربر در هر لحظه می‌تواند بین دو مسیر جابه‌جا شود، بدون اینکه داده‌ای قفل شود یا ناسازگاری رخ دهد:

* **Direct Mode (کنترل کامل دستی):** تمام فرم‌ها، بُردها، تقویم، Habit Check-in، My Day و ویرایش روابط مستقل از AI کار می‌کنند.
* **AI-first Mode (کنترل با پرامپت و مربی هوشمند):**
  * یک **Command / Coach Bar** سراسری در تمام صفحات وجود دارد که Context صفحه فعلی (مثلاً `goal_id` یا `project_id` بازشده) را خودکار به Orchestrator می‌دهد.
  * کاربر می‌تواند با زبان طبیعی دستور بدهد (مثلاً: *«می‌خواهم طی ۱۸ ماه آیلتس ۷.۵ بگیرم و برای ارشد آلمان اپلای کنم؛ مسیرش را بساز»*).
  * **چرخه تعامل هوشمند (Clarify → Propose → Preview → Approve → Apply):**
    1. **درک و بررسی Context:** AI ابتدا Goalها، ظرفیت زمانی و رویدادهای تقویم کاربر را با Toolهای Read-only می‌خواند.
    2. **پرسش هدفمند (حداکثر ۱ تا ۲ سؤال کوتاه در هر نوبت):** فقط اگر ابهام حیاتی وجود دارد (مثل سطح فعلی یا ساعت آزاد در هفته) سؤال می‌پرسد؛ برای فیلدهای اختیاری سؤال تشریفاتی نمی‌پرسد.
    3. **ساخت Proposal ساختاریافته:** خروجی AI به‌جای نوشتن مستقیم در دیتابیس، یک `AIProposal` شامل درخت پیشنهادی (`Goal → Roadmaps → Milestones → Projects → Activities / Habits`) تولید می‌کند.
    4. **پیش‌نمایش بصری (Visual Preview):** ساختار پیشنهادی به‌صورت **Ghost Nodes** (نودهای شبح/خط‌چین) روی نقشه Living World و همچنین در پنل کناری نمایش داده می‌شود.
    5. **تأیید جزئی یا کامل:** کاربر می‌تواند هر آیتم را قبل از ذخیره ویرایش کند، تیک برخی را بردارد یا کل پیشنهاد را تأیید/رد کند.
    6. **اجرای اتمیک و کنترل هم‌زمانی:** قبل از اجرا، `base_server_revision` موجودیت‌های هدف چک می‌شود تا اگر کاربر هم‌زمان دستی ویرایشی کرده، پیشنهاد قدیمی آن را بازنویسی نکند.

---

## ۳. معماری AI Brain، Skillها و Context Builder

```text
[User Prompt / Page Context]
            │
            ▼
  ┌─────────────────────┐      ┌──────────────────────────────────┐
  │  AI Orchestrator    │─────►│ Index-First Context Builder      │
  │  (Single-Flight     │      │ - User Profile & Preferences     │
  │   Queue per User)   │      │ - Compact Domain Index (<2.5k T) │
  └──────────┬──────────┘      │ - Active Page Entity + Memories  │
             │                 └──────────────────────────────────┘
             ▼
  ┌─────────────────────┐      ┌──────────────────────────────────┐
  │    Skill Router     │─────►│ Provider Adapter Layer           │
  │ (capture, coach,    │      │ - Google Gemini API              │
  │  architect, review) │      │ - OpenAI API / Compatible        │
  └──────────┬──────────┘      │ - Optional Local CLI Runner      │
             │                 └──────────────────────────────────┘
             ▼
  ┌─────────────────────┐
  │ Policy & Validator  │──► [Read Tools] ──► Immediate Data Return
  │ (Zod + Permissions) │──► [Write Tools] ─► Create AIProposal (Pending)
  └──────────┬──────────┘
             │ (After Explicit User Approval)
             ▼
  ┌───────────────────────────────────────────────────────────────┐
  │ LifeOS Application Services (Atomic Transaction)              │
  │ 1. Mutate Domain Tables   2. Append change_log (Sync)         │
  │ 3. Write ai_audit_events  4. Emit WebSocket Living Events     │
  └───────────────────────────────────────────────────────────────┘
```

### کاتالوگ Skillهای مستقل (`packages/ai-skills`)

| شناسه Skill | نقش و هدف | سطح مجوز پیش‌فرض | خروجی کلیدی |
|---|---|---|---|
| `capture` | تبدیل Brain Dump و متن خام به `Note`, `Activity`, `Goal` یا `Project` | Read + Propose | Proposal سریع (یا ذخیره مستقیم در `notes` با `note_kind='inbox'` در صورت تنظیم کاربر) |
| `goal-coach` | تحلیل هدف، کشف موانع، پرسیدن سؤال‌های شفاف‌ساز و چالش‌کشیدن فرضیات | Read Only | سؤالات هدفمند + ارزیابی واقع‌بینانه |
| `roadmap-architect` | طراحی `Goal → Roadmapهای موازی → Milestone → Project → Activity/Habit` | Read + Propose | Proposal درختی آماده Preview در Living World |
| `daily-weekly-planner` | چیدن `planned_for_date` (My Day) و `time_blocks` بر اساس ظرفیت و Google Calendar | Read + Propose | برنامه روزانه/هفتگی پیشنهادی با بررسی تداخل زمانی |
| `reviewer` | مرور روزانه/هفتگی: یافتن کارهای عقب‌افتاده، پروژه‌های بی‌اقدام و افت Habitها | Read + Propose | گزارش ساختاریافته + پیشنهاد بازچینی/آرشیو |
| `insight-analyst` | تحلیل روند تمرکز (`time_entries`)، دقت تخمین زمان و Breakdown پیشرفت | Read Only | گزارش تحلیلی مستند به اعداد واقعی Progress Engine |

### کاتالوگ Toolهای مجاز (Allowlist)
* **Read Tools (اجرای خودکار در طول مکالمه):** `get_domain_index`, `search_entities`, `get_goal_tree`, `get_progress_breakdown`, `get_calendar_busy_slots`, `get_habit_stats`, `get_focus_analytics`, `search_notes`.
* **Proposal Tools (تولید پیش‌نویس بدون تغییر دیتابیس اصلی):** `propose_goal_blueprint`, `propose_activities_batch`, `propose_schedule_plan`, `propose_entity_updates`, `propose_archive_or_cancel`.

> **نکته کلیدی درباره Progress:** مدل زبانی هرگز نباید درصد پیشرفت را حدس بزند. هر زمان نیاز به عدد پیشرفت باشد، باید Tool رسمی `get_progress_breakdown` را صدا بزند که نتیجه دقیق Domain Progress Engine (با رعایت قانون Deduplication در حالت `automatic` و وزن‌دهی در حالت `weighted_automatic`) را برمی‌گرداند.

---

## ۴. هویت بصری و قرارداد Living Visualization (دنیای زنده)

برخلاف فضای کیهانی `synapse-os`، لایه بصری LifeOS دو نمای یکپارچه دارد که هر دو صرفاً **Projection زنده** از دیتابیس هستند:

### ۱. نمای Domain Graph (تحلیلی و ساختاری)
* نمایش گراف کامل روابط چندبه‌چند (`Vision`, `Goal`, `Roadmap`, `Milestone`, `Project`, `Activity`, `Note`, `LifeArea`).
* قابلیت Zoom، Pan، فیلتر بر اساس `LifeArea` / `Status`، باز و بسته‌کردن شاخه‌ها، و کلیک روی هر Node برای باز کردن چت AI با Context همان Node.

### ۲. نمای Living World / Progress Landscape (مسیر رشد)
نگاشت مستقیم موجودیت‌های v0.2.0 به عناصر بصری زنده:
* **Vision:** افق و مقصد در دوردست نقشه.
* **Goal:** قله یا مقصد مشخص با حلقه پیشرفت.
* **Roadmap:** جاده‌های موازی و مستقل منتهی به Goal.
* **Milestone:** ایستگاه‌های مسیر روی جاده.
* **Project:** پرچم‌های مسیر که با تکمیل شدن افراشته و روشن می‌شوند.
* **Activity / Habit:** قدم‌ها و آبیاری مسیر.
* **Progress ($P \in [0, 100]$):** وضعیت بصری زمین و جاده به‌صورت پویا از عدد واقعی Progress محاسبه می‌شود:
  * $P = 0$: مسیر خاکی و خاموش
  * $0 < P < 40$: جاده روشن‌شده با جوانه‌های اولیه
  * $40 \le P < 85$: مسیر هموار با پوشش سبز در حال رشد
  * $P \ge 85$: محیط کاملاً سبز، پرچم‌های روشن و شکوفایی کامل

### پروتکل رویدادهای زنده WebSocket (الهام از Synapse)
هنگام فعالیت AI یا ثبت تغییر دستی، سرور رویدادهای زیر را به کلاینت می‌فرستد تا نقشه زنده واکنش نشان دهد:
```ts
type LivingWorldEvent =
  | { type: 'ai.run.started'; runId: string; skill: string }
  | { type: 'ai.entity.read'; runId: string; entityType: string; entityId: string } // روشن‌شدن نود خوانده‌شده
  | { type: 'ai.proposal.preview'; proposalId: string; ghostGraph: ProposalGraphDTO } // نمایش نودهای شبح
  | { type: 'domain.change.committed'; seq: number; affectedIds: string[]; progressDelta?: Record<string, number> } // رشد مسیر و تبدیل شبح به واقعی
  | { type: 'ai.run.finished'; runId: string; status: 'completed' | 'failed' };
```

---

## ۵. معماری اتصال حساب‌ها (Google Calendar، Gemini و OpenAI/ChatGPT)

در صفحه **تنظیمات ← اتصالات (Settings → Connections)** سه لایه احراز هویت باید کاملاً از هم تفکیک شوند:

### ۱. ورود به LifeOS (App Auth)
احراز هویت مستقل کاربر در LifeOS (Email/Password یا Google Sign-In صرفاً با Scopeهای `openid email profile`). این ورود هیچ دسترسی به تقویم یا AI نمی‌دهد.

### ۲. اتصال Google Calendar (OAuth 2.0 مستقل)
* دکمه مجزای **«اتصال Google Calendar»** با حداقل Scope موردنیاز (`calendar.readonly` برای فاز ۱ و `calendar.events` برای تقویم اختصاصی `LifeOS` در فاز ۲).
* ذخیره توکن‌های رمزنگاری‌شده در جدول `calendar_connections` (موجود در `v0.2.0`).
* امکان انتخاب تقویم‌های قابل خواندن و دکمه قطع اتصال (Revoke) در هر زمان.

### ۳. اتصال موتور AI کاربر (Gemini / OpenAI / ChatGPT)
پشتیبانی از دو مسیر کاملاً قانونی، ایمن و بدون ذخیره رمز عبور یا کوکی کاربر:

| روش اتصال | مناسب برای | نحوه عملکرد و امنیت |
|---|---|---|
| **مسیر A: API رسمی (BYOK / OAuth رسمی)** *(پیش‌فرض برای Web و SaaS)* | Google Gemini API، OpenAI API، Anthropic API، OpenRouter | کاربر کلید API شخصی (یا در صورت ارائه OAuth رسمی توسط Provider، توکن OAuth رسمی) را در تنظیمات وارد می‌کند. کلید با **AES-256-GCM** و کلید اصلی خارج از دیتابیس (KMS/Env) رمزنگاری شده، فقط سمت سرور خوانده می‌شود و در UI به‌صورت Mask نمایش داده می‌شود. |
| **مسیر B: Local CLI Engine** *(اختیاری، الهام مستقیم از Synapse برای نسخه Desktop / Self-Host)* | کاربرانی که اشتراک شخصی **ChatGPT (Codex CLI)** یا **Claude (Claude Code CLI)** دارند | در نسخه دسکتاپ/سرور شخصی، LifeOS دقیقاً مثل Synapse از طریق CLI رسمیِ لاگین‌شده توسط خود کاربر (بدون دریافت رمز عبور یا Scraping وب‌سایت) اجرا می‌شود. |

> **قانون قرمز امنیتی:** LifeOS تحت هیچ شرایطی رمز عبور حساب Google/OpenAI، کوکی مرورگر یا Session Token غیررسمی ChatGPT/Gemini را از کاربر نمی‌گیرد و در لاگ‌ها یا Promptها هیچ Secretی چاپ نمی‌شود. همچنین متن `notes` و رویدادهای تقویم خارجی قبل از ورود به Prompt به‌عنوان **داده غیرقابل اعتماد (Untrusted Data)** برای مقابله با Prompt Injection علامت‌گذاری می‌شوند.

---

## ۶. توسعه اسکیمای دیتابیس (SQL Delta برای لایه AI — هم‌ساز با `v0.2.0`)

جداول زیر با رعایت دقیق استانداردهای `schema-reference-v0.2.0.sql` (مالکیت Tenant با `user_id`، کلیدهای ترکیبی و `deleted_at`) به دیتابیس اضافه می‌شوند:

```sql
-- ============================================================================
-- 9. AI BRAIN, PROVIDERS, PROPOSALS, MEMORY & AUDIT (EXTENSION TO v0.2.0)
-- ============================================================================

CREATE TABLE ai_provider_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  provider varchar(32) NOT NULL
    CHECK (provider IN ('gemini_api', 'openai_api', 'anthropic_api', 'openrouter_api', 'codex_cli', 'claude_cli')),
  auth_mode varchar(24) NOT NULL CHECK (auth_mode IN ('api_key', 'oauth', 'local_cli')),
  display_label varchar(100),
  default_model varchar(100),
  -- AES-256-GCM encrypted payload (NULL for local_cli mode)
  encrypted_secret text,
  secret_hint varchar(16), -- e.g. "...a8F2" for masked UI display
  is_default boolean NOT NULL DEFAULT false,
  status varchar(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'invalid', 'disabled')),
  last_verified_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, id)
);

CREATE TABLE ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  title varchar(200),
  -- Optional anchor to a specific domain entity (e.g., chatting inside a Goal page)
  context_entity_type varchar(32),
  context_entity_id uuid,
  active_skill varchar(40),
  summary text,
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, id)
);

CREATE TABLE ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  conversation_id uuid NOT NULL,
  role varchar(16) NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
  content text NOT NULL,
  skill_used varchar(40),
  provider_used varchar(32),
  model_used varchar(100),
  tool_calls jsonb,
  token_usage jsonb, -- { input_tokens, output_tokens }
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, conversation_id)
    REFERENCES ai_conversations(user_id, id) ON DELETE RESTRICT
);
CREATE INDEX ix_ai_messages_conv ON ai_messages(conversation_id, created_at ASC);

CREATE TABLE ai_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  conversation_id uuid,
  skill_used varchar(40) NOT NULL,
  title varchar(200) NOT NULL,
  summary text,
  risk_level varchar(16) NOT NULL DEFAULT 'medium'
    CHECK (risk_level IN ('low', 'medium', 'high')),
  -- Structured operations + preview graph DTO + base_server_revisions for OCC check
  operations_json jsonb NOT NULL,
  assumptions_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  version integer NOT NULL DEFAULT 1,
  idempotency_key uuid NOT NULL UNIQUE,
  status varchar(24) NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('draft', 'pending_approval', 'approved', 'executing', 'applied', 'partially_applied', 'rejected', 'failed', 'reverted')),
  approved_at timestamptz,
  applied_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, id),
  FOREIGN KEY (user_id, conversation_id)
    REFERENCES ai_conversations(user_id, id) ON DELETE SET NULL
);

CREATE TABLE ai_memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  memory_kind varchar(24) NOT NULL
    CHECK (memory_kind IN ('preference', 'decision', 'constraint', 'fact')),
  content text NOT NULL,
  source_conversation_id uuid,
  confidence numeric(3,2) NOT NULL DEFAULT 1.00 CHECK (confidence BETWEEN 0 AND 1),
  is_user_confirmed boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, source_conversation_id)
    REFERENCES ai_conversations(user_id, id) ON DELETE SET NULL
);

CREATE TABLE ai_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  proposal_id uuid,
  skill_used varchar(40) NOT NULL,
  action_kind varchar(32) NOT NULL, -- apply_proposal, undo_proposal, direct_capture
  affected_entities jsonb NOT NULL, -- [{ entity_type, entity_id, op, before, after }]
  undo_plan jsonb, -- Compensating operations for safe controlled Undo
  is_reverted boolean NOT NULL DEFAULT false,
  reverted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, proposal_id)
    REFERENCES ai_proposals(user_id, id) ON DELETE SET NULL
);
CREATE INDEX ix_ai_audit_user_time ON ai_audit_events(user_id, created_at DESC);
```

---

## ۷. نقشه اجرایی و معیارهای پذیرش برای شروع کدنویسی

برای اینکه پروژه سنگین و نیمه‌کاره نشود، لایه AI دقیقاً هم‌گام با فازهای اصلی LifeOS جلو می‌رود:

1. **گام ۱ (پایه اتصال و چت Context-aware):** پیاده‌سازی `ai_provider_connections` (با Gemini API و OpenAI API)، `ContextBuilder` فشرده، صف Single-flight و ابزارهای Read-only.
2. **گام ۲ (Goal Coach و Proposalهای تأییدمحور):** پیاده‌سازی Skillهای `capture`، `goal-coach` و `roadmap-architect` با چرخه سؤال ← `ai_proposals` ← تأیید کاربر ← ثبت اتمیک در جداول دامنه + `change_log` + `ai_audit_events` (با دکمه Undo).
3. **گام ۳ (Living World و پیش‌نمایش بصری):** اتصال رویدادهای WebSocket به نمای Domain Graph و Progress Landscape (تبدیل Ghost Nodes به نودهای واقعی و تغییر رنگ/رشد مسیر بر اساس Progress Engine).
4. **گام ۴ (Review، Memory و Google Calendar):** افزودن `daily-weekly-planner`، `reviewer`، پنل مدیریت `ai_memories` توسط کاربر و همگام‌سازی Google Calendar.

### چک‌لیست پذیرش (Acceptance Gate)
- [ ] کاربر می‌تواند بدون اتصال هیچ AIای، تمام قابلیت‌های Direct Mode را بدون خطا اجرا کند.
- [ ] هنگام تعریف یک هدف جدید با پرامپت، AI ابتدا ابهام‌های کلیدی را می‌پرسد و سپس `Goal → Roadmap → Milestone → Project → Activity` را به‌صورت Proposal و Preview نشان می‌دهد.
- [ ] هیچ رکوردی بدون تأیید صریح کاربر در جداول اصلی ساخته یا حذف نمی‌شود و تمام تغییرات AI با یک کلیک (از طریق `ai_audit_events.undo_plan`) قابل بازگشت هستند.
- [ ] تغییرات اعمال‌شده توسط AI دقیقاً مثل تغییرات دستی در `change_log` ثبت می‌شوند و در Offline Sync همه دستگاه‌ها منتشر می‌شوند.
- [ ] کلیدهای API و توکن‌های Google Calendar رمزنگاری‌شده ذخیره می‌شوند و هرگز در کلاینت یا لاگ‌ها افشا نمی‌شوند.