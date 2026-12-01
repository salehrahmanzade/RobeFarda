# LifeOS — AI-Native Product & Architecture Requirements

**نسخه:** 1.0  
**تاریخ:** 2026-11-29  
**وضعیت:** سند مبنای طراحی و پیاده‌سازی  
**پروژه مرجع:** [Synapse OS](https://github.com/Mahdi-Ai-Agent/synapse-os)

---

## 1. هدف سند

هدف، اقتباس گزینشی از ایده‌ها و الگوهای Synapse OS برای ساخت یک LifeOS مستقل، AI-native و قابل‌کنترل توسط کاربر است؛ نه کپی‌کردن معماری یا مدل داده آن.

LifeOS باید دو مسیر هم‌ارزش داشته باشد:

1. **Direct Mode:** کاربر همه اطلاعات را از رابط معمول برنامه ایجاد، مشاهده و ویرایش کند.
2. **AI-first Mode:** کاربر با زبان طبیعی گفتگو کند؛ AI نیاز را بفهمد، سؤال‌های تکمیلی هدفمند بپرسد، ساختار پیشنهادی را بصری نشان دهد و پس از تأیید کاربر آن را در LifeOS اعمال کند.

AI نباید جایگزین مدل دامنه، قواعد سیستم یا اختیار کاربر شود. LifeOS بدون اتصال به AI نیز باید کاملاً قابل استفاده باشد.

## 2. مدل دامنه‌ای که AI باید به آن وفادار بماند

مدل اصلی LifeOS عبارت است از:

- **Vision:** آرزو، تصویر آینده یا مقصد معنادار؛ مستقل یا مرتبط با Goal.
- **Life Area:** حوزه کلی زندگی.
- **Goal:** نتیجه مشخص موردنظر کاربر.
- **Roadmap:** مسیر مستقل رسیدن به Goal؛ هر Goal می‌تواند چند Roadmap موازی داشته باشد.
- **Milestone:** نقطه عطف قابل ارزیابی در یک Roadmap.
- **Project:** مجموعه فعالیت‌های مرتبط؛ مستقل یا متصل به Goal و/یا Milestone.
- **Activity:** موجودیت مشترک Task، Todo و Habit با Typeهای متفاوت؛ مستقل یا مرتبط با چند موجودیت.
- **Recurring Activity Group:** گروه قانون تکرار؛ هر نوبت ایجادشده Activity مستقل با تاریخچه مستقل است.
- **Time Block / Calendar Event:** بازه زمانی برنامه‌ریزی‌شده، مستقل یا متصل به Activity.
- **Tag:** برچسب موضوعی مکمل Life Area.

روابط اختیاری و چندبه‌چند موجود در مدل نباید برای ساده‌سازی AI به روابط اجباری یا یک‌به‌یک تبدیل شوند.

### اصول قطعی

1. **Domain-first:** منبع حقیقت، داده و قواعد LifeOS است؛ نه مکالمه یا حافظه مدل.
2. **User owns the data:** کاربر مالک داده‌ها، تصمیم‌ها و اتصال حساب‌هاست.
3. **AI proposes, user authorizes:** تغییرات ساختاری مهم با پیشنهاد قابل مشاهده و تأیید کاربر اعمال می‌شوند.
4. **Human-editable:** هر داده ایجادشده توسط AI از UI عادی نیز قابل ویرایش است.
5. **No hidden mutations:** تغییر، حذف یا جابه‌جایی مهم بدون مجوز انجام نمی‌شود.
6. **Traceability:** عملیات AI قابل ردیابی و بررسی است.
7. **Provider-independent:** منطق محصول وابسته به OpenAI یا Gemini نیست.
8. **Privacy by design:** فقط Context لازم برای درخواست جاری ارسال می‌شود.
9. **No duplicate source of truth:** حافظه AI نسخه موازی از Goal، Project، Activity یا Calendar نمی‌سازد.
10. **AI-native, not AI-dependent:** AI مسیر قدرتمند تعامل است، نه شرط استفاده از محصول.

## 3. اقتباس از Synapse OS

### الگوهای قابل اقتباس

| الگوی مرجع | کاربرد در LifeOS |
|---|---|
| Brain با Skillهای مستقل | تقسیم AI به مهارت‌های محدود، قابل آزمون و قابل توسعه |
| Context مدیریت‌شده | بازیابی اطلاعات مرتبط، به‌جای ارسال کل داده‌ها |
| Brain Dump / Capture | تبدیل متن خام به داده ساختاریافته |
| Daily / Weekly Review | مرور عملکرد، موانع و برنامه آتی |
| Living Graph | نمایش زنده روابط Goal، Roadmap، Milestone، Project و Activity |
| ثبت عملیات AI | Audit، تاریخچه و Undo کنترل‌شده |
| MCP و ابزارهای استاندارد | امکان توسعه اتصال ابزارها در آینده |

### آنچه نباید کپی شود

- مدل Node-based یا فایل‌محور Synapse جایگزین مدل دامنه رابطه‌ای LifeOS نشود.
- Agent دسترسی آزاد به SQL یا نوشتن مستقیم در دیتابیس نداشته باشد.
- AI تنها روش کار با برنامه نباشد.
- Progress ساده جایگزین قواعد چندلایه و ضد Double Counting LifeOS نشود.
- هویت بصری Synapse عیناً کپی نشود.

### هویت بصری LifeOS

استعاره اختصاصی محصول:

- Vision: مقصد و تصویر آینده
- Goal: هدف
- Roadmap: جاده
- Milestone: ایستگاه
- Project: پرچم مسیر
- Activity: حرکت و اقدام
- Progress: روشن‌ترشدن مسیر و رشد تدریجی محیط، گیاهان و جوانه‌ها

Living Visualization باید از داده واقعی ساخته شود. تکمیل Activity، تغییر Progress یا تکمیل Milestone باید وضعیت بصری عناصر مرتبط را به‌روز کند.

---

## 4. تجربه محصول: Direct Mode و AI-first Mode

### Direct Mode

کاربر بدون AI باید بتواند همه قابلیت‌های اصلی LifeOS را مدیریت کند: Vision، Goal، Roadmap، Milestone، Project، Activity، Habit، Recurrence، Planner، Calendar، روابط و Progress.

قطع Provider یا تمام‌شدن اعتبار API نباید عملکرد اصلی برنامه را مختل کند.

### AI-first Mode

کاربر باید بتواند درخواست‌هایی مانند این‌ها را مطرح کند:

- «می‌خواهم طی دو سال برای ارشد در آلمان آماده شوم؛ مسیرم را طراحی کن.»
- «برنامه یادگیری زبانم را با دانشگاه و کارم هماهنگ کن.»
- «این هفته عقب افتادم؛ برنامه‌ام را واقع‌بینانه بازچینی کن.»
- «این یادداشت‌های پراکنده را به پروژه و اقدام تبدیل کن.»
- «چرا پیشرفت این هدف متوقف شده؟»
- «برای هفته بعد برنامه پیشنهادی بساز، ولی قبل از اعمال نشانم بده.»

### الگوی مکالمه

1. فهم درخواست و نتیجه مورد انتظار.
2. تشخیص ابهام‌ها و اطلاعات ضروری.
3. پرسیدن سؤال‌های کوتاه و هدفمند؛ ترجیحاً یک سؤال در هر نوبت.
4. اعلام برداشت فعلی و فرضیات.
5. ساخت پیشنهاد ساختاریافته.
6. نمایش بصری ساختار و روابط پیشنهادی.
7. امکان اصلاح، تأیید بخشی، تأیید کامل یا رد.
8. اجرای عملیات مجاز.
9. نمایش نتیجه و ثبت تاریخچه.

AI نباید برای تکمیل تشریفاتی فیلدها سؤال بپرسد. اطلاعات غیرضروری می‌توانند خالی بمانند.

---

## 5. AI Brain و AI Coach

### تعریف

AI Brain یک Agent مبتنی بر Orchestrator و مجموعه Skillهای تخصصی است. این Agent با Context کنترل‌شده، داده‌های مجاز LifeOS را می‌خواند، تحلیل می‌کند، پیشنهاد می‌دهد و از طریق ابزارهای محدود دامنه‌ای عملیات مجاز را اجرا می‌کند.

این سیستم صرفاً Chat UI متصل به یک مدل زبانی نیست؛ چرخه کامل فهم، بازیابی Context، تصمیم‌گیری، پیشنهاد، تأیید، اجرا و ارزیابی نتیجه را پشتیبانی می‌کند.

### معماری منطقی

```text
User
 |
 v
AI Interaction Layer
 |
 v
Conversation / Intent Orchestrator
 |             |
 |             +--> Context Builder
 |                    +--> Preferences
 |                    +--> Relevant Domain Entities
 |                    +--> Recent History
 |                    +--> Calendar (if authorized)
 |                    +--> Confirmed Decisions
 |
 +--> Skill Router
 |      +--> Capture
 |      +--> Goal Coach
 |      +--> Roadmap Planner
 |      +--> Project Planner
 |      +--> Activity Planner
 |      +--> Daily / Weekly Review
 |      +--> Insight
 |      +--> Calendar Assistant
 |
 v
Provider Adapter (OpenAI / Gemini / future providers)
 |
 v
Structured Output / Tool Calls
 |
 v
Policy, Validation & Permission Layer
 |
 +--> Proposal
 +--> User Confirmation
 |
 v
LifeOS Application Services
 |
 v
Database + Audit + UI / Graph Update
```

این نمودار معماری منطقی است، نه الزام به Microservice. در MVP ماژول‌ها در Backend فعلی باقی بمانند.

### Skillهای مستقل

| Skill | مسئولیت |
|---|---|
| `capture` | تبدیل Brain Dump و متن خام به پیشنهاد ساختاریافته |
| `goal-coach` | فهم هدف، سنجش شفافیت، کشف محدودیت و سؤال تکمیلی |
| `roadmap-planner` | طراحی Roadmapهای مستقل و Milestoneها |
| `project-planner` | تبدیل Goal/Milestone به Project |
| `activity-planner` | پیشنهاد Task، Todo، Habit و Recurrence |
| `daily-planner` | برنامه روزانه با توجه به اولویت و ظرفیت |
| `weekly-planner` | مرور و طراحی هفته بعد |
| `review` | بررسی پیشرفت، عقب‌ماندگی و موانع |
| `insight` | کشف الگوها بر اساس داده واقعی |
| `knowledge` | بازیابی یادداشت و منابع مرتبط |
| `calendar-assistant` | کار با Calendar در محدوده مجوز |
| `coach` | هماهنگی Skillها و حفظ مسیر مکالمه |

هر Skill باید ورودی/خروجی Schema‌شده، مجوزها، ابزارهای مجاز، محدودیت و معیار آزمون مشخص داشته باشد. Orchestrator فقط Skillهای موردنیاز Intent را اجرا کند.

### چرخه Coach

1. **Understand:** فهم خواسته.
2. **Clarify:** پرسیدن سؤال درباره ابهام مؤثر.
3. **Assess:** بررسی Context مجاز.
4. **Recommend:** ارائه پیشنهاد، فرضیات و ریسک‌ها.
5. **Visualize:** نمایش ساختار در قالب Goal/Roadmap/Milestone/Project/Activity.
6. **Confirm:** دریافت تأیید.
7. **Execute:** اجرای Application Serviceها.
8. **Verify:** خواندن نتیجه واقعی از سیستم.
9. **Learn:** ثبت ترجیحات و تصمیم‌های پایدار و مجاز.

AI باید «واقعیت ثبت‌شده»، «فرض AI»، «پیشنهاد» و «تصمیم تأییدشده کاربر» را واضح از هم جدا کند.

### Context Management

ارسال کل دیتابیس یا تمام تاریخچه به مدل ممنوع است. Context Builder باید فقط اطلاعات مرتبط را بازیابی کند:

- **Preferences:** ترجیحات و محدودیت‌های ثبت‌شده کاربر.
- **Current Intent:** درخواست جاری.
- **Domain Context:** موجودیت‌های مرتبط Goal، Roadmap، Milestone، Project و Activity.
- **Temporal Context:** تاریخ، برنامه، موعدها و رویدادهای مجاز Calendar.
- **Historical Context:** تصمیم‌ها و اتفاقات گذشته مرتبط.
- **Conversation Context:** خلاصه مکالمه جاری.
- **Knowledge Context:** یادداشت‌ها و منابع مرتبط.

Context باید محدودیت Token/هزینه داشته باشد، منبع هر داده قابل ردیابی باشد، داده جاری بر خلاصه قدیمی اولویت داشته باشد و اطلاعات حساس/نامرتبط ارسال نشود.

### حافظه AI

انواع حافظه:

1. **Conversation Memory:** خلاصه و وضعیت مکالمه.
2. **Preference Memory:** ترجیحات پایدار برنامه‌ریزی و تعامل.
3. **Decision Memory:** تصمیم‌های صریح و تأییدشده کاربر.
4. **Knowledge References:** ارجاع به منابع و یادداشت‌ها.
5. **Operational Memory:** وضعیت اجرای عملیات و شناسه‌ها برای جلوگیری از اجرای تکراری.

هر Memory باید منبع، زمان ایجاد و سطح اطمینان داشته باشد. فرض AI نباید به‌عنوان واقعیت ذخیره شود. کاربر باید امکان مشاهده، اصلاح، حذف و غیرفعال‌کردن حافظه را داشته باشد. Memory جایگزین داده اصلی Domain نیست.

### Review

**Daily Review:** اقدامات انجام‌شده، موارد باقی‌مانده، نیازهای انتقال و اولویت فردا.

**Weekly Review:** پیشرفت Goal/Project، Milestoneها، روند Habit، کارهای عقب‌افتاده، اختلاف زمان تخمینی و واقعی، ظرفیت برنامه و پیشنهاد هفته بعد.

**Goal Review:** اعتبار Goal، وضعیت Roadmapها، موانع Milestone و نیاز به اصلاح Scope/Deadline.

AI نباید علت انجام‌نشدن کار را بدون داده، قطعی اعلام کند؛ باید آن را فرضیه یا سؤال مطرح کند.

---

## 6. ابزارها، مجوزها و اجرای کنترل‌شده

### AI دسترسی مستقیم به Database ندارد

مدل نباید SQL دلخواه اجرا کند یا Repository عمومی در اختیار داشته باشد. تمام عملیات از Toolهای محدود و Application Serviceهای LifeOS عبور کنند.

نمونه Toolها:

- `search_entities`
- `get_goal_context`
- `get_project_details`
- `get_calendar_availability`
- `propose_goal_structure`
- `create_goal`
- `update_goal`
- `create_roadmap`
- `create_milestone`
- `create_project`
- `create_activity`
- `reschedule_activity`
- `complete_activity`
- `create_time_block`
- `generate_weekly_plan`
- `get_progress_breakdown`

هر Tool باید Schema ورودی/خروجی، Authorization، Validation، محدودیت دامنه و Error Contract داشته باشد. ورودی‌ها با Zod یا ابزار معادل اعتبارسنجی شوند.

### سطح عملیات

| سطح | نمونه | سیاست |
|---|---|---|
| Read | خواندن Goal و برنامه | طبق مجوز |
| Suggest | پیشنهاد Roadmap | بدون تغییر داده |
| Draft | ساخت پیش‌نویس | ذخیره در Proposal |
| Write | ساخت/ویرایش | پس از تأیید کاربر |
| Destructive | حذف یا لغو گسترده | تأیید صریح و نمایش اثر |
| External | تغییر Google Calendar | مجوز اتصال و تأیید متناسب |

### Proposal و Confirmation

هر تغییر ساختاری باید Proposal نسخه‌دار داشته باشد، شامل:

- هدف و خلاصه تغییر
- موجودیت‌های جدید و ویرایش‌شونده
- روابط پیشنهادی
- زمان‌بندی پیشنهادی
- فرضیات و ابهام‌ها
- اثر بر داده‌های موجود
- عملیات قابل اجرا و سطح ریسک

کاربر بتواند کل پیشنهاد یا بخش‌هایی از آن را تأیید، اصلاح یا رد کند. تأیید به نسخه مشخص Proposal متصل باشد. اگر داده مبنا تا زمان تأیید تغییر کرده، سیستم باید قبل از اجرا دوباره اعتبارسنجی کند.

### Idempotency، Audit و Undo

- Toolهای نوشتن باید Idempotency Key داشته باشند.
- تکرار درخواست نباید رکورد تکراری بسازد.
- عملیات چندمرحله‌ای وضعیت `pending / approved / executing / completed / failed / cancelled` داشته باشند.
- عملیات AI شامل Actor، کاربر آغازکننده، Skill، زمان، Proposal، Tool Call، نتیجه و موجودیت‌های تغییرکرده را ثبت کند.
- مقادیر قبل/بعد طبق سیاست حریم خصوصی ثبت شوند.
- Undo به‌صورت عملیات جبرانی کنترل‌شده طراحی شود؛ نه فرض Rollback همیشگی. عملیات خارجی ممکن است نیازمند عملیات معکوس مستقل باشند.

---

## 7. Living Visualization

### دو نمای مکمل

1. **Domain Graph:** گراف روابط واقعی Vision، Goal، Roadmap، Milestone، Project، Activity، Life Area و Tag.
2. **Progress Landscape:** نمایش استعاری جاده، ایستگاه، پرچم و رشد محیط بر اساس Progress واقعی.

Graph برای فهم ساختار است؛ Landscape برای تجربه انگیزشی پیشرفت.

### قابلیت‌ها

- Zoom، Pan، انتخاب Node و مشاهده جزئیات
- نمایش روابط مستقیم و غیرمستقیم
- فیلتر بر اساس Life Area، Goal، Project، Type و Status
- باز و بسته‌کردن شاخه‌ها و جست‌وجو
- نمایش مسیر ارتباطی بین دو موجودیت
- نمایش وضعیت Activityها
- به‌روزرسانی پس از تغییر داده
- انیمیشن ایجاد ارتباط و تکمیل Milestone
- Preview بصری Proposalهای AI
- امکان انتخاب Node و گفتگو با AI درباره همان Context

### تعامل AI و Graph

- Roadmap و Milestone پیشنهادی قبل از ذخیره Preview شوند.
- روابط پیشنهادی از روابط ذخیره‌شده ظاهر متمایز داشته باشند.
- پس از تأیید، Preview به داده واقعی تبدیل شود.
- رد پیشنهاد نباید داده واقعی باقی بگذارد.
- کاربر بتواند درباره علت پیشنهاد یا اثر حذف یک Node سؤال کند.

### قواعد صحت

- Graph منبع حقیقت مستقل نیست؛ از Domain Data تولید می‌شود.
- Progress از Domain Service رسمی دریافت شود.
- یک Activity که از چند مسیر به یک Parent می‌رسد دوبار شمرده نشود.
- انیمیشن قبل از ثبت قطعی، Completion واقعی نشان ندهد.
- برای گراف بزرگ، Lazy Loading و سطح‌بندی جزئیات لازم است.

---

## 8. AI-first UX و ویرایش دستی

AI باید در بطن محصول باشد، نه یک Chatbot جدا:

- گفت‌وگو با حفظ Context
- شروع از هر صفحه با Context همان صفحه
- ادامه گفتگو درباره Goal یا Project مشخص
- Capture یادداشت و متن آزاد
- سؤال‌های تکمیلی مکالمه‌ای
- Proposal و مقایسه قبل/بعد
- تأیید، رد یا اصلاح بخش‌ها
- نمایش وضعیت اجرای چندمرحله‌ای
- ارجاع به موجودیت‌های LifeOS و بازکردن جزئیات

کاربر باید بتواند با زبان طبیعی Goal، Roadmap، Milestone، Project، Activity، برنامه روزانه/هفتگی و تحلیل پیشرفت را کنترل کند.

قواعد:

- اگر کاربر سؤال می‌پرسد، AI نباید به‌اشتباه عملیات نوشتن انجام دهد.
- تغییر دستی کاربر باید در Context بعدی منعکس شود.
- AI نباید تغییر دستی را بی‌اجازه بازنویسی کند.
- در تعارض، داده جدید سیستم بر پیشنهاد قدیمی AI اولویت دارد.
- UI باید بین داده ثبت‌شده، تحلیل AI، پیشنهاد ذخیره‌نشده، اجرای درحال انجام، موفقیت و خطا تفاوت بگذارد.
- AI فقط پس از دریافت نتیجه موفق Backend ادعا کند عملیات انجام شده است.

---

## 9. اتصال OpenAI، Gemini و حساب Google

### سه اتصال مستقل

این موارد نباید با هم اشتباه شوند:

1. **LifeOS Authentication:** ورود به حساب LifeOS.
2. **Google OAuth:** اتصال Calendar و سرویس‌های مجاز Google.
3. **AI Provider Access:** اعتبار یا مجوز استفاده از API مدل OpenAI/Gemini.

ورود با Google به‌خودی‌خود به معنی دسترسی به Calendar یا Gemini نیست. Scopeها و مجوزها باید جداگانه و شفاف باشند.

### OpenAI / ChatGPT

- اتصال به OpenAI API فقط از روش رسمی و پشتیبانی‌شده انجام شود.
- BYOK (کلید API شخصی کاربر) می‌تواند روش اولیه باشد.
- اگر OAuth رسمی برای سناریوی موردنیاز ارائه‌دهنده وجود داشت، بعداً از طریق Adapter اضافه شود.
- ورود به وب‌سایت ChatGPT، دریافت Cookie، Session Token یا رمز عبور ChatGPT روش اتصال نیست.
- اشتراک ChatGPT را معادل اعتبار API فرض نکن؛ Billing و دسترسی API ممکن است مستقل باشند.
- LifeOS هرگز رمز عبور حساب OpenAI/ChatGPT را دریافت نکند.

### Google Gemini

- استفاده از Gemini از API رسمی و روش احراز هویت پشتیبانی‌شده انجام شود.
- بسته به محصول، API Key یا OAuth/روش Google Cloud ممکن است مناسب باشد.
- OAuth تقویم و دسترسی Gemini دو جریان مجوز مستقل تلقی شوند، مگر مستندات رسمی جاری خلاف آن را برای محصول مشخص تأیید کند.
- رمز عبور Google هرگز دریافت نشود.

### Provider Adapter

```ts
interface AIProvider {
  generate(input: GenerateInput): Promise<GenerateResult>;
  stream?(input: GenerateInput): AsyncIterable<GenerateChunk>;
  getCapabilities(): ProviderCapabilities;
  validateConnection(): Promise<ConnectionStatus>;
}
```

این قرارداد نمونه مفهومی است و باید با قابلیت واقعی SDKها نهایی شود.

Adapter مسئول اعتبارسنجی اتصال، انتخاب Model، Streaming، Tool Calling، Structured Output، Timeout، Rate Limit، خطا و ثبت Metadata است. منطق Goal، Progress و Domain داخل Adapter قرار نگیرد.

### امنیت Credential

- Credential در کلاینت یا دیتابیس به‌صورت Plain Text ذخیره نشود.
- در ذخیره سمت سرور، رمزنگاری در حالت سکون با کلید خارج از دیتابیس انجام شود.
- Secret در Log، Analytics، Error یا Prompt ثبت نشود.
- مقدار پس از ثبت Mask شود.
- امکان قطع اتصال و حذف/تعویض Credential وجود داشته باشد.
- فقط Backend مجاز به دسترسی Credential باشد.
- سیاست هزینه و Billing برای BYOK شفاف باشد.

### Google Calendar

Google Calendar Integration مستقل از Gemini است و باید شامل OAuth رسمی، حداقل Scope، انتخاب Calendar، خواندن رویدادها، انتقال برنامه LifeOS، Sync دوطرفه، جلوگیری از Duplicate و Sync Loop، تشخیص مالکیت منبع، Conflict Resolution و قطع اتصال باشد.

برای هر رویداد خارجی شناسه Provider و Calendar ذخیره شود. Sync باید Idempotent باشد و در صورت پشتیبانی از ETag/Version استفاده کند. بازنویسی خاموش تعارض‌ها مجاز نیست. تغییر یا حذف رویداد خارجی طبق سطح ریسک نیازمند تأیید باشد.

---

## 10. معماری فنی پیشنهادی

با توجه به MVP شخصی و پرهیز از Overengineering، AI Brain در نسخه اول Microservice مستقل نباشد. آن را به‌صورت ماژول‌های مستقل در Backend فعلی LifeOS نگه دار.

```text
LifeOS
├── apps/
│   ├── web/                 # Next.js App Router
│   ├── android/             # Capacitor client
│   ├── windows/             # Windows client
│   └── extension/           # Chrome extension
└── packages/
    ├── domain/              # Domain entities and rules
    ├── application/         # Use cases / application services
    ├── contracts/           # API schemas and DTOs
    ├── database/            # PostgreSQL / ORM / repositories
    ├── sync/                # Offline sync
    ├── ai-core/             # Orchestration and AI contracts
    ├── ai-skills/           # Skill definitions and implementations
    ├── ai-providers/        # OpenAI, Gemini, future providers
    └── visualization/       # Graph contracts and data adapters
```

این ساختار پیشنهادی است و باید با Repository واقعی تطبیق یابد؛ Package بی‌استفاده نساز.

### لایه‌ها

- **Presentation:** Chat، Proposal Preview، Graph، تنظیمات Provider.
- **AI Orchestration:** Intent، Skill routing، Context و Model invocation.
- **AI Policy:** Permission، Confirmation، Risk، Tool allowlist.
- **Application:** Use Caseهای واقعی LifeOS.
- **Domain:** قواعد Goal، Roadmap، Milestone، Project، Activity و Progress.
- **Infrastructure:** Database، Provider SDK، Google APIs و Job Runner در صورت نیاز.

AI فقط از Application Services استفاده کند. منطق اصلی در Domain مستقل از Provider باشد.

### قراردادهای داخلی پیشنهادی

`AIConversation`, `AIMessage`, `AIExecution`, `AISkill`, `AIProviderConnection`, `AIContextSnapshot`, `AIProposal`, `AIProposalOperation`, `AIToolCall`, `AIAuditEvent`, `AIMemory`, `ExternalAccountConnection`.

این‌ها نام‌های مفهومی هستند و Schema دقیق باید در طراحی دیتابیس تعیین شود.

---

## 11. Progress و صحت محاسبات

AI نباید Progress را از روی متن حدس بزند.

- Progress هر موجودیت از Domain Service محاسبه شود.
- Goal: Manual / Automatic / Weighted Automatic.
- Project: Manual / Automatic / Weighted Automatic.
- Milestone: معیار دستی، خودکار، ترکیبی یا Custom.
- وزن‌ها اعتبارسنجی شوند.
- Double Counting یک Activity که از چند مسیر به یک Parent می‌رسد ممنوع است.
- Completion، Progress و Status مفاهیم جدا هستند.
- Activity انجام‌شده با حذف یا توقف Parent پاک نشود.

AI می‌تواند علت مقدار Progress را توضیح دهد، اما باید از Progress Breakdown رسمی سیستم استفاده کند.

---

## 12. امنیت و حریم خصوصی

- Authorization تمام عملیات در Backend انجام شود.
- هر Tool به User و مالک داده محدود باشد.
- محتوای Note، فایل و وب به‌عنوان ورودی غیرقابل اعتماد در برابر Prompt Injection در نظر گرفته شود.
- متن بازیابی‌شده اجازه تغییر دستورالعمل سیستمی یا مجوزها را ندارد.
- Toolها Allowlist باشند.
- خروجی مدل قبل از اجرا Validate شود.
- Rate Limit و سقف هزینه تعریف شود.
- Secret و داده حساس غیرضروری وارد Prompt و Log نشود.
- تنظیمات شفاف برای ارسال Notes، Calendar، Memory و داده‌های شخصی وجود داشته باشد.
- AI نتواند مجوز خود را افزایش دهد یا Credential را نمایش دهد.
- حذف داده و قطع اتصال باید قابل انجام باشد.

---

## 13. نقشه راه پیاده‌سازی

### Phase 0 — Foundation
- قرارداد Provider و یک Provider اولیه
- اتصال امن و قابلیت قطع اتصال
- Conversation Persistence
- Context Builder محدود
- Read-only Tool Calling
- ثبت Execution و خطا

**خروجی:** چت Context-aware که داده‌های مجاز LifeOS را می‌خواند.

### Phase 1 — AI Capture & Goal Coach
- Capture و Goal Coach
- سؤال‌های تکمیلی
- Proposal برای Goal
- پیشنهاد Roadmap و Milestone
- Preview ساختاریافته
- تأیید و اجرای Application Service
- Audit Log

**خروجی:** تبدیل هدف خام به ساختار قابل تأیید LifeOS.

### Phase 2 — Planning Agent
- Project و Activity Planner
- Daily / Weekly Planner
- برنامه بر اساس ظرفیت و Calendar مجاز
- بازچینی برنامه با تأیید
- Idempotency و مدیریت اجرای چندمرحله‌ای

### Phase 3 — Living Visualization
- Domain Graph
- روابط واقعی و فیلترها
- Proposal Preview در گراف
- Progress Landscape
- Animation مبتنی بر رویداد واقعی
- تعامل Graph و AI

### Phase 4 — Review & Memory
- Daily، Weekly و Goal Review
- Preference و Decision Memory
- Insight مستند به داده
- کنترل مشاهده، اصلاح و حذف Memory

### Phase 5 — Integrations
- Google Calendar OAuth و Sync
- Providerهای بیشتر
- MCP و ابزارهای بیرونی در صورت نیاز
- Review زمان‌بندی‌شده و قابلیت‌های پیشرفته

### اولویت MVP

1. Provider Adapter و اتصال امن
2. Context-aware Chat
3. Goal Coach و سؤال‌های تکمیلی
4. Proposal و تأیید
5. ساخت Goal/Roadmap/Milestone از Application Service
6. Capture
7. Audit و مدیریت خطا

Graph سه‌بعدی پیچیده، Agentهای خودمختار دائمی و چند Provider هم‌زمان برای اولین نسخه ضروری نیستند.

---

## 14. معیارهای پذیرش

### AI Brain
- [ ] کاربر Goal را با زبان طبیعی توضیح می‌دهد.
- [ ] AI فقط درباره ابهام مؤثر سؤال می‌کند.
- [ ] داده مرتبط LifeOS را با مجوز بررسی می‌کند.
- [ ] واقعیت، فرض و پیشنهاد را تفکیک می‌کند.
- [ ] Skill و Tool دارای Schema و مجوز مستقل هستند.
- [ ] تغییر ساختاری از طریق Proposal تأیید می‌شود.
- [ ] عملیات از Application Service عبور می‌کند.
- [ ] عملیات قابل Audit است.
- [ ] قطع AI، کارکرد اصلی برنامه را مختل نمی‌کند.

### Visualization
- [ ] هر Node به موجودیت واقعی LifeOS متصل است.
- [ ] روابط چندبه‌چند درست نمایش داده می‌شوند.
- [ ] Proposal از داده قطعی متمایز است.
- [ ] تغییر دستی و AI در Graph منعکس می‌شود.
- [ ] Progress از Domain Service می‌آید.
- [ ] کاربر از Node می‌تواند به جزئیات و مکالمه مرتبط برسد.

### UX و اتصال‌ها
- [ ] شروع مکالمه از هر صفحه Context همان صفحه را منتقل می‌کند.
- [ ] ویرایش دستی همیشه در دسترس است.
- [ ] AI بدون اجازه تغییر مهم نمی‌دهد.
- [ ] وضعیت اجرا و خطا شفاف است.
- [ ] رمز عبور Google/OpenAI دریافت نمی‌شود.
- [ ] Credential امن و Mask شده است.
- [ ] OAuth Scope حداقلی است.
- [ ] Tool Callها Validate و Authorize می‌شوند.

---

## 15. سناریوی مرجع End-to-End

**درخواست:** «می‌خواهم طی دو سال آینده برای پذیرش کارشناسی ارشد در آلمان آماده شوم. هم‌زمان دانشگاه و کارهای فعلی‌ام را هم دارم. کمکم کن مسیر را طراحی کنم.»

1. AI هدف را می‌فهمد و داده‌های مرتبط موجود را بررسی می‌کند.
2. اگر رشته، سطح زبان، وضعیت تحصیلی یا محدودیت زمانی نامشخص و مؤثر باشند، سؤال‌های ضروری را مرحله‌ای می‌پرسد.
3. اطلاعات مرتبط برنامه، Goalها، ظرفیت زمانی و ترجیحات را بررسی می‌کند.
4. یک Goal و Roadmapهای موازی پیشنهاد می‌دهد؛ مانند آمادگی علمی، زبان، مدارک/مالی و تحقیق دانشگاه/اپلای.
5. برای هر Roadmap، Milestone و در صورت نیاز Project و Activity پیشنهاد می‌دهد.
6. کل ساختار را در Preview بصری نشان می‌دهد؛ روابط پیشنهادی از روابط قطعی متمایزند.
7. کاربر ساختار را اصلاح یا بخشی از آن را رد می‌کند.
8. پس از تأیید، عملیات از Application Serviceها اجرا و Audit می‌شود.
9. در مراجعات بعدی، AI پیشرفت و موانع را بر اساس داده واقعی Review می‌کند و برنامه بعدی را پیشنهاد می‌دهد.

---

## 16. موارد نیازمند طراحی تفصیلی

پیش از توسعه نهایی باید این موارد با مستندات رسمی Providerها و نیاز MVP نهایی شوند:

1. انتخاب SDK و Model اولیه و بررسی قابلیت Tool Calling و Structured Output.
2. تصمیم BYOK، OAuth رسمی در صورت وجود و مدل هزینه.
3. Schema جداول Conversation، Execution، Proposal، Memory و Audit.
4. JSON Schema دقیق Skillها و Toolها.
5. سیاست تأیید برای هر عملیات.
6. الگوریتم Context Retrieval و سقف Token/هزینه.
7. API و Breakdown رسمی Progress.
8. قرارداد Graph و رویدادهای به‌روزرسانی.
9. مالکیت و Conflict Resolution در Google Calendar.
10. سیاست نگهداری، حذف و Export مکالمات و Memory.

قابلیت OAuth یا دسترسی حساب ChatGPT/Gemini نباید حدسی پیاده‌سازی شود؛ روش رسمی و جاری Provider باید پیش از توسعه بررسی شود.

---

## 17. دستورالعمل بررسی Repository مرجع

پس از Clone کردن Synapse OS در کنار Repository LifeOS:

1. README و اسناد معماری، Brain، Vault و UI را بخوان.
2. Skillها، Context Builder، Tool Calling، Audit/Undo و Graph را بررسی کن.
3. در صورت امکان پروژه را در محیط ایزوله اجرا و سناریوهای واقعی را آزمایش کن.
4. کد را فقط پس از بررسی License و شرایط استفاده اقتباس کن.
5. الگوها را با Domain Model فعلی LifeOS تطبیق بده.
6. هر اقتباس مهم را به‌صورت ADR ثبت کن.
7. Domain Model فعلی را صرفاً برای شباهت به Synapse تغییر نده.

خروجی بررسی باید شامل معماری Skillها، روش Context، چرخه Brain، مدل حافظه و Review، ثبت تغییرات و Undo، معماری Graph و فهرست الگوهای قابل اقتباس/غیرقابل اقتباس باشد.

---

## 18. جمع‌بندی تصمیم

LifeOS باید **AI-native باشد، نه AI-dependent**.

AI Brain نقش Coach و دستیار را دارد: زبان طبیعی را می‌فهمد، سؤال مناسب می‌پرسد، Context مرتبط را می‌خواند، پیشنهاد ساختاریافته تولید می‌کند، آن را بصری نمایش می‌دهد و پس از تأیید کاربر از مسیر Application Serviceها اعمال می‌کند.

Living Visualization بازتاب زنده مدل واقعی LifeOS است، نه نمودار تزئینی یا منبع داده موازی.

AI-first UX باید مسیر قدرتمند تعامل باشد؛ اما Direct Mode و ویرایش دستی همیشه کامل باقی می‌مانند.

اتصال OpenAI، Gemini و Google Calendar باید از روش‌های رسمی، با مجوزهای جداگانه، حداقل دسترسی و مدیریت امن Credential انجام شود. رمز عبور یا Session حساب شخصی کاربر هرگز دریافت نشود.

**اصل نهایی: AI پیشنهاد می‌دهد و کمک می‌کند؛ LifeOS قواعد و صحت داده را تضمین می‌کند؛ کاربر مالک تصمیم و کنترل نهایی است.**
