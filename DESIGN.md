# DESIGN.md — LifeOS Visual Language & Design System

**Version:** 1.0.0 | **Theme Codename:** *Canopy & Clarity* (Forest Botanical × Modern Minimalist)  
**Primary Direction:** Persian-First (`RTL`) with seamless `LTR` support · Light & Deep Forest Dark Modes  
**Target Stack:** Next.js App Router + React + Tailwind CSS + `shadcn/ui` + Lucide Icons

---

## 1. Design Philosophy & Visual Synthesis

LifeOS blends the **calm, organic motivation of Forest** with the **structural clarity of modern productivity tools** (inspired by your 4 reference screens):

1. **Web Workspace Architecture (Reference Image 1):**
   * **3-Pane Spatial Layout:** A slim vertical Navigation Rail on the right (`68px` in RTL), a spacious central Timeline / Planner / Living World Canvas, and a contextual **Inspector Drawer** (`340px–380px` on the left in RTL) showing entity details, `activity_steps` (subtasks), and live Progress bars.
   * **Pill-Shaped Timeline Bars:** Scheduled tasks and `TimeBlocks` render as soft, rounded pills (`rounded-full` or `rounded-2xl`) with pastel botanical fills, paired with a crisp vertical **Current Time Line** (`#D97706` Warm Amber) cutting across the day/week grid.
2. **Card & Mobile-First Hierarchy (Reference Images 2, 3 & 4):**
   * **Soft Mist Canvas + Floating White Cards:** Never use harsh `#000000` borders or heavy muddy drop shadows. Separate layers using subtle tonal shifts (`#F4F7F5` canvas vs. `#FFFFFF` surface) and `1px` hairline borders (`#E2ECE6`).
   * **Generous Corner Radii:** Cards use `20px` (`rounded-[20px]`), inputs/buttons use `14px` (`rounded-[14px]`), and progress bars/pills use `9999px` (`rounded-full`).
   * **Persian-Friendly Cleanliness (Image 4):** Clean horizontal week-strip date pickers, pill-shaped vertical bar charts for Habit/Focus statistics, and spacious list rows with soft tinted icon containers (`40px × 40px`, `rounded-xl`).
3. **Forest Botanical Color Soul:**
   * Replaces generic SaaS royal blue with **Deep Forest Canopy Greens**, **Fresh Sprout Accents**, and **Warm Earth/Sunlight Highlights** so every completed task and habit literally feels like watering a living ecosystem.

---

## 2. Color System & Semantic Tokens

### Light Mode (*Morning Mist & Canopy*)

| Token Role | Hex | Tailwind / CSS Var | Usage |
| :--- | :--- | :--- | :--- |
| **App Canvas** | `#F4F7F5` | `--bg-canvas` | Main page background behind cards |
| **Elevated Surface** | `#FFFFFF` | `--bg-surface` | Cards, Inspector panel, Modals, Inputs |
| **Subtle Surface** | `#EDF3EF` | `--bg-subtle` | Search inputs, inactive pills, table headers |
| **Hairline Border** | `#DCE7E0` | `--border-subtle` | Card dividers, timeline grid lines |
| **Primary Brand (Forest)** | `#1B4332` | `--brand-primary` | Primary CTAs (`+ افزودن کار`), active nav pill, key headings |
| **Primary Hover** | `#2D6A4F` | `--brand-hover` | Hover state for primary buttons & active tabs |
| **Growth Accent (Sprout)** | `#40916C` | `--accent-sprout` | Progress bars, completed checkmarks, active streaks |
| **Fresh Leaf Highlight** | `#52B788` | `--accent-leaf` | Focus timer ring, Living World sprout glow |
| **Soft Moss Tint** | `#D8F3DC` | `--tint-moss` | Selected date pill background, active sidebar icon wash |
| **Warm Sunlight / Amber** | `#E09F3E` | `--accent-sun` | Starred items (`is_starred`), current time indicator line, Milestones |
| **Terracotta / Earth** | `#BC6C25` | `--accent-earth` | High priority badge, overdue warning (calm, never jarring neon red) |
| **Primary Ink** | `#102A1E` | `--text-primary` | High-contrast dark forest charcoal for titles & body |
| **Secondary Ink** | `#4A6356` | `--text-secondary` | Subtitles, metadata, timestamps |
| **Muted Ink** | `#849B8E` | `--text-muted` | Placeholders, disabled labels |

### Dark Mode (*Midnight Woods*)

| Token Role | Hex | Usage |
| :--- | :--- | :--- |
| **App Canvas** | `#0B1712` | Deep pine-black background |
| **Elevated Surface** | `#12241C` | Cards & Inspector drawer |
| **Subtle Surface** | `#193227` | Inputs, hover rows, inactive pills |
| **Hairline Border** | `#234234` | Subtle structural dividers |
| **Primary Brand** | `#52B788` | Luminous mint-emerald buttons & active indicators |
| **Primary Text** | `#ECF5F0` | Crisp off-white botanical ink |
| **Secondary Text** | `#95B2A3` | Muted sage labels |

### Pastel Activity & LifeArea Pill Palette (Timeline & Badges)
Inspired by the soft color-coded bars in Reference Image 1 & 3, harmonized with nature:
* **Sage / Health:** Bg `#E3F5EA` · Text `#1B4332` · Bar `#52B788`
* **Sky / Learning:** Bg `#E2F1F8` · Text `#1D4E68` · Bar `#4EA8DE`
* **Sand / Finance & Work:** Bg `#FDF0D5` · Text `#7F4F24` · Bar `#E09F3E`
* **Lavender / Personal & Vision:** Bg `#EFE9FA` · Text `#4A3475` · Bar `#9D8DF1`
* **Clay / Urgent & High Priority:** Bg `#FCE8E2` · Text `#8C2D19` · Bar `#E07A5F`

---

## 3. Typography & Persian (`RTL`) Ergonomics

### Font Stack
* **Persian UI & Headings:** `Vazirmatn` (weights `400`, `500`, `600`, `700`) — clean geometric Persian strokes with zero visual clutter.
* **English / Latin & Code:** `Inter` (auto-fallback for English titles, tags, and technical strings).
* **Numbers & Timers:** Always apply `font-variant-numeric: tabular-nums` (or Persian numerals with fixed width) on **Forest Focus Timers**, **Progress Percentages**, and **Calendar Grids** so digits never jitter while counting down.

### Type Scale
* **Page Title (`H1`):** `24px` (`1.5rem`), `font-bold`, tracking `-0.01em` (e.g., *برنامه امروز* / *وظایف پروژه*)
* **Section / Card Title (`H2`):** `17px` (`1.0625rem`), `font-semibold`
* **Body / Task Title:** `14px` (`0.875rem`), `font-medium`, line-height `1.6`
* **Meta / Time Range / Breadcrumb:** `12px` (`0.75rem`), `font-normal`, `--text-secondary`

### RTL Layout Rules (Mandatory)
1. **Logical Properties Only:** Always use Tailwind logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-0`, `end-0`, `text-start`) instead of `ml-*`, `mr-*`, `left-0`, `right-0`.
2. **Directional Icons:** Mirror navigation chevrons (`<` / `>`) and progress flow arrows in `RTL`, **never** mirror clocks, checkmarks, or media controls.
3. **Jalali Calendar First:** Date pickers, week headers (`ش`, `ی`, `د`, `س`, `چ`, `پ`, `ج`), and monthly habit heatmaps default to **Jalali (شمسی)** with subtle Gregorian secondary tooltip on hover.

---

## 4. Core Component Blueprints

### A. Hero Summary Card (Top of Today / Dashboard — Ref Image 2)
* **Visual:** Rich diagonal botanical gradient (`linear-gradient(135deg, #1B4332 0%, #2D6A4F 60%, #40916C 100%)`), `rounded-[22px]`, `p-6`, white text.
* **Content:** Greeting + Jalali date, active Goal/Today summary (*«۱۲ اقدام برای امروز»*), a sleek white/translucent progress bar (`height: 8px`, `rounded-full`), and quick-action pill button (*«شروع تمرکز 🌲»*).

### B. 3-Pane Desktop Workspace & Timeline (Ref Image 1)
* **Right Rail (`68px`):** Minimal icon-only navigation with a solid `#1B4332` rounded-2xl active pill and a bottom quick-theme toggle.
* **Center Timeline Canvas:**
  * Horizontal day/hour columns with subtle diagonal hatch pattern (`repeating-linear-gradient`) on non-working/weekend columns (exact signature detail from Image 1).
  * `TimeBlocks` rendered as floating `rounded-full` capsules (`height: 44px`) with a leading icon/avatar circle and crisp title.
  * **Now Line:** `2px` vertical `#E09F3E` line with a pill badge showing exact current time (`۱۸:۰۰`) at the top.
* **Left Contextual Inspector (`360px`):**
  * Opens smoothly when clicking any `Activity`, `Project`, or `Milestone`.
  * Displays editable properties (LifeArea pill, Priority badge, Scheduled/Due dates), interactive **`activity_steps` checklist cards** (`bg-[#F4F7F5] rounded-xl p-3`), and a bottom **Status Card** (`۲۴/۴۰ تکمیل‌شده` + animated Forest green progress bar).

### C. Today Execution List (Tasks / Todos / Habits)
* Each item is a clean white card (`rounded-[16px]`, `p-3.5`, `border-[#DCE7E0]`), featuring:
  * **Left/Start:** `42px × 42px` soft pastel icon tile (`rounded-xl`) representing its `LifeArea` or `Type`.
  * **Center:** Title (`14px font-semibold`) + subtitle showing time block (`۰۹:۰۰ - ۱۱:۰۰`) or linked `Goal/Project` breadcrumb.
  * **Right/End:** Custom circular/rounded checkbox (`22px × 22px`) that fills with `#40916C` and triggers a subtle leaf/ripple micro-animation on completion.

### D. Forest Focus Timer & Habit Analytics (Ref Image 4 + Forest App)
* **Focus Mode Widget:** Circular progress ring (`stroke-width: 10px`, `#52B788` active arc over `#D8F3DC` track) with a growing botanical illustration/stage in the center (`seed → sprout → sapling → full tree` tied to `time_entries.target_duration_seconds`).
* **Statistics Card:** Clean vertical pill-bar chart (`rounded-full` bars, inactive track `#EDF3EF`, active bar `#2D6A4F`) showing daily/weekly completed tasks or focus minutes (exact layout of Image 4's Statistics screen).

### E. AI Coach & Living World Visual Grammar
* **AI Proposal Ghost State:** Any `Goal`, `Roadmap`, `Milestone`, or `Activity` suggested by AI (before user approval) renders with a **dashed border (`border-dashed border-2 border-[#52B788]`)**, `bg-[#D8F3DC]/30`, and a small `✨ پیشنهاد AI` badge—visually unmistakable from committed data.
* **Living World Path States (Knowledge Hub):**
  * `0% Progress`: Dormant soil path (`#D6CCC2`, dashed stroke)
  * `1–39% Progress`: Germinating trail (`#95D5B2`, small sprout markers)
  * `40–84% Progress`: Thriving green road (`#40916C`, leafy waypoints)
  * `85–100% Progress`: Blooming canopy (`#1B4332` + `#E09F3E` golden milestone flags)

---

## 5. Motion, Elevation & Accessibility Rules
* **Micro-Interactions:** `180ms–240ms` `cubic-bezier(0.22, 1, 0.36, 1)` transitions for drawer slides, checkbox fills, and card hovers (`hover:-translate-y-0.5`).
* **Elevation:** Rely on background contrast + `1px` borders; reserve soft shadow (`0 10px 30px -10px rgba(27, 67, 50, 0.08)`) strictly for floating FAB buttons (`+`), popovers, and the active AI Coach command bar.
* **Contrast:** Maintain WCAG AA (`>= 4.5:1`) for all text; never place white text on `#52B788` (use `#102A1E` dark forest text on light mint pills, and `#FFFFFF` text on `#1B4332`/`#2D6A4F`).