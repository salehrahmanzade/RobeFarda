# DESIGN.md — RobeFarda Visual Design System & UI/UX Specification

- **Product** — RobeFarda (روبه‌فردا)
- **Version** — 2.1.0
- **Status** — Target design specification. See [engineering status](docs/STATUS.md) for implementation progress.
- **Design identity** — Premium Minimalism × Soft Botanical × Living World
- **Languages** — Persian (`fa-IR`, RTL) by default and English (`en`, LTR) as a secondary language
- **Themes** — Morning Mist & Canopy (default) and Midnight Woods
- **Implementation** — Responsive web across desktop, tablet and mobile

---

## 0. How to Use This Document

This file is the canonical design contract for RobeFarda. Read it before creating or modifying any screen.

### Priority order

When instructions appear to conflict, follow this order:

1. Existing product requirements, domain rules, and approved architecture.
2. This `DESIGN.md`.
3. The supplied RobeFarda reference images.
4. Existing implementation patterns, but only when they do not conflict with the rules above.
5. The design agent's own assumptions.

The reference images communicate the intended visual quality and art direction. This document translates that direction into repeatable UI rules. Do not copy their exact layouts blindly and do not invent product features just to fill a screen.

### Reference image interpretation

| Image | Reference | Adopt for RobeFarda |
| --- | --- | --- |
| 1 | [Persian Dream Roadmap Dashboard](<ImageUIExmaple/Persian Dream Roadmap Dashboard-1.png>) | **Primary for Living World.** Keep terrain central, show parallel paths and keep the selected route or goal in context. Use short labels on readable surfaces and reserve the largest overlays for the current selection. |
| 2 | [RobeFarda Productivity Dashboard Showcase](<ImageUIExmaple/RobeFarda Productivity Dashboard Showcase.png>) | **Primary for the shared UI.** Use a pale mist canvas, a light navigation surface, restrained forest action colors, compact metric cards, pastel time blocks, image-led Vision cards and a clear mobile hierarchy. |
| 3 | [Study-abroad roadmap example](<ImageUIExmaple/RobeFarda_ مسیر رؤیای مهاجرت-2.png>) | **Primary example of a populated roadmap.** The same goal retains its context across Terrain, Route and Details. Keep parallel routes legible with distinct identities, counts and checkpoint labels. |
| 4 | Project timeline and inspector | Use an hour grid, a fine current-time line and a contextual checklist. Keep the timeline readable with the inspector open. |
| 5 | Project analytics panel | Put the main value, unit and date range ahead of the chart. Provide a legend or labelled series when there is more than one. |
| 6 | Weekly planner board | Keep day selection and view controls above the grid. Show block title and time before secondary details. |
| 7 | Calm analytics panel | Use a restrained ring or simple sparkline when it clarifies one metric. Keep data marks and labels legible against quiet surfaces. |
| 8 | [Persian mobile list](ImageUIExmaple/screen-friends.jpg) | Borrow the spacing and grouping of short RTL rows, plus clear placement for row actions. |
| 9 | [Persian habit tracking](ImageUIExmaple/screen-habits.jpg) | Use a clear date selector, large daily check-in control and compact history grid. Apply pastel category tints to small areas so a long list stays calm. |
| 10 | [Persian mobile Today](ImageUIExmaple/screen-today-v2.jpg) | Borrow the compact RTL week strip, a clearly marked selected day and a concise actionable habit summary. |

The [approved desktop preview](ImageUIExmaple/living-world-desktop-review.png) governs the Living World and the shared desktop shell. Use image 2 for the internal arrangement of operational screens. On desktop the RTL rail sits at inline start (right) and the inspector at inline end (left). The shared rail uses deep forest green in both themes. The selected navigation item follows the current route. Labels and values reflect the product model and available actions.

### Approved desktop construction and verification

1. Export the [approved standalone terrain](ImageUIExmaple/living-world-terrain-review.png) as WebP. Keep the terrain framing and road anchors aligned through one world coordinate system. Draw the progress tint and interactive markers over the art.
2. Compare the desktop frame at 1672 × 941. Match the main divisions first, including the roughly 100px forest rail, 350px goal card, the misty top bar and the three progress surfaces below the scene. Check the header controls and Jalali calendar with long Persian labels.
3. Use the base stone road texture from the artwork. Use green and violet pennants and glows to identify parallel routes. Completion uses a check and a brighter ground light. Keep selected and upcoming labels readable even where paths and labels meet. Share the cool mist canvas and translucent white surfaces through the workspace theme variables.
4. Use the existing ProgressEngine for the goal ring, routes and station states. The bottom plot uses station progress in route order. Verify completion propagation, search, reminders, the edit link, and the structured and graph views with a populated goal.
5. Review at 1440 × 900 and on a narrow viewport. Keep the landscape horizontally pannable and stack its summary and goal card on mobile. Review Midnight Woods separately with its own sky, glass and contrast values. Honor reduced motion in visual transitions.
6. Use the shared shell on Today and the other authenticated workspaces. Apply the approved palette and typography to each feature's existing layout as that screen is reviewed.

The desktop terrain and goal inspector share the height available below the header. The heading selects the goal and the inspector cover holds the three view controls. The progress ring opens the upper metrics and a compact summary over the bottom of the terrain. Denser routes use additional anchors on the stone paths and bridge. When those anchors are occupied, a numbered marker opens the stops at that location. The structured view keeps the full route order available.

### Non-negotiable design principle

**The product must feel like one coherent application.** A user should recognize RobeFarda on Today, Vision Board, Planner, Projects, Habits, and Living World without needing to see the logo.

Do not create a different design language for every page.

---

## 1. Product Experience & Design Intent

RobeFarda is a personal Life Operating System. It combines:

- Vision Board and personal aspirations.
- Goals and multiple parallel Roadmaps.
- Milestones and project-based execution.
- Projects and their activities/tasks.
- Daily planning, time blocking, and to-do management.
- Habits and their check-ins.
- Notes, ideas, and quick capture.
- Progress reflection and useful analytics.
- AI-assisted planning and recommendations.

The visual design must support two complementary modes:

### A. Calm Execution Workspace

For everyday use: Today, Planner, Projects, Habits, Notes, and task details.

It should be quiet, highly readable, efficient, and low-friction. It must remain comfortable during long sessions.

### B. Inspiring Personal World

For long-horizon motivation: Vision Board, Goals, Roadmaps, Milestones, and Living World.

It should feel meaningful, optimistic, immersive, and rewarding—without becoming childish or distracting.

**Important:** The Living World is a signature visualization, not a replacement for practical management screens. Every immersive view must have a clear, efficient List or Structured Roadmap alternative.

---

## 2. Art Direction

### 2.1 Design identity

**Premium Minimalism × Soft Botanical × Living World**

The intended mood:

- Calm, optimistic, grounded, and quietly motivating.
- Modern and premium, not corporate or enterprise-heavy.
- Organic and warm, not rustic or overly decorative.
- Friendly and approachable, not childish.
- Visually rich where it matters, restrained everywhere else.

### 2.2 What the UI should look like

- Soft mist-colored application canvas.
- White or subtly tinted surfaces.
- Deep forest green for primary identity and important actions.
- Fresh mint and sage for growth and completion.
- Restrained lavender, sky, and warm sand for secondary categories.
- Rounded cards with consistent geometry.
- Fine borders instead of heavy shadows.
- Clear typographic hierarchy and generous whitespace.
- Purposeful illustrations and small botanical details.
- Smooth, short transitions with no constant motion.

### 2.3 What the UI must NOT look like

Avoid:

- Generic blue SaaS dashboards.
- Dense enterprise tables as the default presentation.
- Black, high-contrast borders around every card.
- Heavy drop shadows and excessive glassmorphism.
- Neon greens, saturated gradients, or rainbow color systems.
- Excessive pill badges and decorative chips.
- Random emojis as the primary icon system.
- Childish cartoon landscapes or game HUDs.
- Overly realistic photographic landscapes inside ordinary UI cards.
- Constant floating particles, pulsing, or animated backgrounds.
- Huge hero cards that push useful daily content below the fold.
- Unnecessary avatars, team-member imagery, or collaboration patterns in this personal product.

---

## 3. Color System & Design Tokens

Use semantic tokens rather than hard-coded, unrelated colors. The values below are the canonical starting palette.

### 3.1 Light Theme — Morning Mist & Canopy

| Token                  | Hex       | Intended use                                           |
| ---------------------- | --------- | ------------------------------------------------------ |
| `--bg-canvas`          | `#F5F8F6` | Main application background                            |
| `--bg-surface`         | `#FFFFFF` | Cards, dialogs, drawers, popovers                      |
| `--bg-subtle`          | `#EBF2EE` | Secondary panels, input backgrounds, inactive controls |
| `--bg-soft-green`      | `#E8F3EC` | Selected and lightly emphasized areas                  |
| `--border-subtle`      | `#DCE7E0` | Card outlines and dividers                             |
| `--border-strong`      | `#C8D8CE` | Emphasized decorative separation                       |
| `--focus-ring`         | `#2D6A4F` | Visible keyboard focus                                 |
| `--brand-primary`      | `#1B4332` | Brand identity, active navigation, important headings  |
| `--brand-action`       | `#2D6A4F` | Primary buttons and key actions                        |
| `--brand-action-fg`    | `#FFFFFF` | Text and icons on primary actions                      |
| `--accent-growth`      | `#52B788` | Growth, completion, active progress                    |
| `--accent-growth-soft` | `#D8F3DC` | Progress tracks and soft success surfaces              |
| `--text-primary`       | `#102A20` | Main headings and body text                            |
| `--text-secondary`     | `#4A6358` | Supporting text and metadata                           |
| `--text-muted`         | `#526B60` | Placeholders and low-emphasis metadata                 |
| `--accent-sun`         | `#E09F3E` | Important milestones, highlights, stars                |
| `--accent-danger`      | `#D64550` | Errors and destructive/overdue states                  |
| `--text-danger`        | `#A32D40` | Error text on light surfaces                           |
| `--accent-info`        | `#2B7A78` | Informational states                                   |

The background should read as a very light neutral green, not as a visibly green page. White surfaces should remain clearly distinguishable from the canvas without strong shadows.

### 3.2 Supporting category colors

Use these as restrained semantic accents, not as arbitrary decoration.

| Category tone                | Background | Foreground / accent   |
| ---------------------------- | ---------- | --------------------- |
| Sage / Health                | `#E3F5EA`  | `#1B4332` / `#52B788` |
| Sky / Learning               | `#E4F1F8`  | `#24536B` / `#5B9BD5` |
| Sand / Finance & Work        | `#F8F0DF`  | `#765323` / `#D5A34A` |
| Lavender / Personal & Vision | `#EEE9F8`  | `#4E3B78` / `#9A86D5` |
| Peach / Creative             | `#F9EAE2`  | `#854B37` / `#D98B69` |

Use category colors consistently across Life Areas, roadmap identities, tags, timeline blocks, and small icon containers. Never assign a new color to the same category on a different screen.

### 3.3 Status colors

Status must remain understandable without color alone.

- **Not started:** neutral surface + muted text.
- **In progress:** soft green/blue tint + clear active indicator.
- **Completed:** growth green + check icon + completed label where useful.
- **On hold:** warm neutral/sand.
- **Overdue / attention:** restrained red or terracotta; use sparingly.
- **AI proposal (not approved):** dashed outline + subtle tinted background + explicit AI proposal label.

Do not use green for every status. Green is reserved for growth, active progress, and completion.

### 3.4 Dark Theme — Midnight Woods

| Token              | Hex       |
| ------------------ | --------- |
| `--bg-canvas`      | `#0D1713` |
| `--bg-surface`     | `#14221C` |
| `--bg-subtle`      | `#1B2D25` |
| `--bg-soft-green`  | `#203B2F` |
| `--border-subtle`  | `#263D33` |
| `--border-strong`  | `#3D594C` |
| `--focus-ring`     | `#74C69D` |
| `--brand-primary`  | `#74C69D` |
| `--brand-action`   | `#52B788` |
| `--brand-action-fg` | `#102A20` |
| `--accent-growth`  | `#74C69D` |
| `--accent-growth-soft` | `#224338` |
| `--text-primary`   | `#ECFDF5` |
| `--text-secondary` | `#A7C4B5` |
| `--text-muted`     | `#829B8D` |
| `--accent-sun`     | `#E9B667` |
| `--accent-danger`  | `#EC8892` |
| `--text-danger`    | `#F5A5AD` |
| `--accent-info`    | `#78C8C2` |

Dark mode is a separately art-directed theme, not a simple inversion. Keep surfaces layered, text readable, and the Living World landscape naturally illuminated. Avoid glowing every element.

### 3.5 Gradient policy

Gradients are optional accents, not the default treatment for every card.

Allowed:

- A restrained forest gradient on a single Today summary or focus card.
- Natural atmospheric gradients inside the Living World illustration.
- Very subtle tonal gradients for selected states.

Avoid:

- Applying gradients to every card.
- Strong multicolor gradients behind text.
- Large saturated green backgrounds on ordinary management pages.

---

## 4. Typography & Persian RTL Ergonomics

### 4.1 Font families

- **Persian:** Vazirmatn.
- **Latin / English:** Inter.
- **Dates, time, duration, and numeric progress:** Inter or a consistent tabular-numeric font treatment.

Use real font files or a reliable font loading method. Do not simulate typography with images.

### 4.2 Type scale

| Role            |    Size |  Weight | Notes                     |
| --------------- | ------: | ------: | ------------------------- |
| Page title      | 24–28px | 650–700 | Clear, not oversized      |
| Section title   | 17–20px |     600 | Consistent across screens |
| Card title      | 14–16px |     600 | Compact but readable      |
| Body            | 14–15px | 400–500 | Comfortable line-height   |
| Supporting text | 12–13px | 400–500 | Never too faint           |
| Micro label     | 11–12px |     500 | Use sparingly             |

Persian text should generally use a line-height around 1.7–1.9 depending on size. Never clip Persian ascenders, descenders, diacritics, or numerals.

### 4.3 RTL rules

1. Set the document direction correctly (`dir="rtl"`, `lang="fa"` for Persian screens).
2. Use logical CSS properties (`margin-inline`, `padding-inline`, `inset-inline`, `text-align: start`) rather than assuming left/right.
3. Mirror directional arrows and navigation chevrons when appropriate.
4. Do not mirror clocks, checkmarks, play/pause icons, or non-directional symbols.
5. Keep numbers, phone-like strings, URLs, and mixed Persian/English labels readable using appropriate bidi isolation.
6. Use Persian numerals consistently in Persian-facing date/time displays, unless a specific data context benefits from Latin numerals.
7. Default date navigation and calendar presentation to Jalali. Gregorian dates may be shown as secondary information when useful.
8. Do not force RTL inside the Living World illustration itself; only its surrounding interface and labels follow RTL.
9. Ensure horizontal scrolling, carousels, timelines, and progress direction are intentionally designed for RTL rather than accidentally reversed.

---

## 5. Layout, Grid & Responsive Behavior

### 5.1 General spacing system

Use a consistent 4px-based spacing scale.

| Token      | Value |
| ---------- | ----: |
| `space-1`  |   4px |
| `space-2`  |   8px |
| `space-3`  |  12px |
| `space-4`  |  16px |
| `space-5`  |  20px |
| `space-6`  |  24px |
| `space-8`  |  32px |
| `space-10` |  40px |
| `space-12` |  48px |
| `space-16` |  64px |

Use whitespace to establish hierarchy. Do not fill every empty area with cards or decorations.

### 5.2 Shape and elevation

| Element                      |  Radius |
| ---------------------------- | ------: |
| Small controls / chips       | 12px |
| Inputs / buttons             | 14px |
| Standard cards               | 20px |
| Large feature cards / sheets | 24px |
| Pills / progress tracks      |  9999px |

Borders are generally 1px. Shadows should be soft and rare. Use surface contrast and spacing as the primary separation tools.

Suggested subtle elevation:
`0 8px 28px -16px rgba(27, 67, 50, 0.16)`

Reserve elevation for floating menus, dialogs, bottom sheets, active floating actions, and elements that genuinely need depth.

### 5.3 Desktop application shell

Use an RTL-first shell:

- **Right side:** forest-green primary navigation rail, roughly 100px at the approved desktop width, with visible labels and a distinct active surface.
- **Center:** flexible main workspace.
- **Left side:** optional 360px contextual inspector. Keep identity, status and next action above secondary metadata.

Rules:

- The inspector is contextual, not mandatory on every page.
- Do not squeeze the main workspace to preserve an inspector that is not needed.
- Use a compact top header with page title, date/context, search or filters, and one clear primary action.
- Keep the application shell stable across all main sections.
- Active navigation should be obvious but visually quiet.
- Tooltips should explain icon-only navigation.

### 5.4 Tablet

- From 768px through 1023px use a compact rail and an overlay inspector.
- From 1024px allow a docked inspector when the primary content remains readable. Use the overlay for constrained layouts such as a narrow planner grid.
- Keep navigation compact.
- Convert the inspector into a drawer or overlay when width is constrained.
- Use two-column card layouts only when each card remains comfortably readable.
- Keep planner controls accessible without horizontal overflow.

### 5.5 Mobile

Mobile is a designed experience, not a scaled desktop page.

- Below 768px use a bottom bar for Today, Goals and Notes, with a visible Quick Capture action and a More entry for secondary destinations. Include bottom safe-area space and keep the last actionable item above the bar.
- Keep a compact top bar and clear page title.
- Use full-width cards and touch-friendly controls.
- Use bottom sheets for short contextual details and quick creation. Use a full screen for longer forms. Keep focus in modal sheets while open and return it to the trigger when closed.
- Keep primary actions reachable by thumb.
- Simplify Living World controls while preserving the landscape as the main visual.
- Avoid tiny sidebars, compressed multi-column layouts, and desktop-style inspectors.
- Minimum interactive target: approximately 44×44px.
- Respect safe areas and keyboard visibility.

---

## 6. Core Component System

Create reusable components and use them consistently. Prefer extending an existing component over creating a visually similar duplicate.

### 6.1 Buttons

Required variants:

- Primary.
- Secondary.
- Tertiary / Ghost.
- Destructive.
- Icon-only.
- Floating action.

Rules:

- One visually dominant primary action per context.
- Consistent heights, radii, icon alignment, and padding.
- Provide default, hover, pressed, focus, disabled, and loading states.
- Avoid excessive gradients.
- Icon-only buttons require accessible labels and tooltips where appropriate.

### 6.2 Cards

Required patterns:

- Standard content card.
- Summary / hero card.
- Selectable card.
- Entity card (Goal, Project, Habit, Vision).
- Checklist row.
- Note card.
- Analytics card.
- Living World overlay card.

Rules:

- Consistent padding and radius.
- Use a clear title, optional description, and meaningful metadata.
- Keep card actions discoverable but not visually dominant.
- Do not put every property on the card; reveal details on selection.
- Use tinted backgrounds only when they communicate category or state.

### 6.3 Checkboxes and completion interactions

Completion is one of the most important emotional interactions in RobeFarda.

Design a custom but familiar control:

- Around 22–24px visual size with a comfortable hit target.
- Rounded-square or circular geometry, used consistently.
- Clear unchecked, hover, focused, checked, and disabled states.
- On completion, use a short fill/check animation and subtle green feedback.
- Optional tiny leaf/ripple accent may appear once, then settle.
- Never make completion depend on an animation finishing.
- Support keyboard and screen-reader interaction.

The feeling should be satisfying and calm—not arcade-like.

### 6.4 Progress components

Create a coherent family:

- Linear progress bar.
- Circular progress ring.
- Goal progress.
- Roadmap progress.
- Milestone progress.
- Project progress.
- Habit completion grid.
- Focus-time visualization.

Rules:

- Always show what is being measured.
- Avoid precision that the underlying data cannot support.
- Use tabular numerals for percentages and counts.
- Distinguish progress from completion status.
- Do not animate progress continuously; animate only when the value changes.
- Keep color, stroke, height, and radius consistent.

### 6.5 Badges, chips, and tags

- Use soft semantic tints.
- Keep labels short.
- Avoid stacking many chips in one row.
- Differentiate category, status, priority, and relationship chips.
- Never rely on color alone to convey meaning.

### 6.6 Inputs and pickers

Design a consistent family for:

- Search.
- Quick Capture.
- Text input and textarea.
- Date and Jalali calendar picker.
- Time picker.
- Duration input.
- Select / combobox.
- Tag and Life Area selection.
- Image selection for Vision cards.

Include focus, error, disabled, helper-text, and loading states. Inputs should be quiet, clear, and comfortable.

### 6.7 Icons

Use one consistent line-icon family (Lucide or equivalent).

- Prefer simple 1.75–2px stroke icons.
- Keep icon sizes consistent by context.
- Use filled icons only for selected states or where meaning requires it.
- Do not mix unrelated icon styles.
- Use emojis only as optional user content, not as the core navigation or component iconography.

### 6.8 Empty, loading, and error states

Design these intentionally:

- Empty states should explain the next useful action.
- Use small, tasteful botanical illustrations only when they clarify or encourage.
- Skeletons should match the final component geometry.
- Errors should explain what happened and how to recover.
- Never show fake progress or pretend that data has been saved.

---

## 7. Screen-Level Visual Specifications

The following sections define visual behavior, not permission to change domain rules. Follow the existing product requirements for entities, relationships, and calculations.

### 7.1 Today — Daily Execution Workspace

Purpose: help the user understand and execute today's plan quickly.

Suggested hierarchy:

1. Compact greeting/date header and quick capture.
2. A concise daily summary (not a huge hero).
3. Scheduled activities / time blocks.
4. Unscheduled My Day to-dos.
5. Today's habit check-ins.
6. Optional focus or daily reflection module.

Use a shallow botanical header and a compact row of summary cards on desktop, following image 2. On mobile, put the date or week strip and next useful action near the top. Arrange the summary cards around available space and real data. Use one primary quick-capture entry per layout.

Scheduled activities:

- Use a clean timeline or time-block layout.
- Show start/end time clearly.
- Use subtle category colors.
- Include a current-time marker only when relevant.
- Avoid excessive grid lines.

To-dos:

- Use clean, spacious rows or compact cards.
- Make completion the easiest action.
- Show due/scheduled context and a small number of relevant relationships.
- Avoid repeating the same metadata in multiple places.

Habits:

- Use a dedicated but compact habit card.
- Show today's check-in state, target/unit if applicable, and useful history.
- A habit should feel encouraging, not punitive.
- Do not imply that missing a check-in erases previous progress.

### 7.2 Vision Board

Purpose: make personal aspirations tangible and emotionally meaningful.

Visual direction:

- A curated gallery or flexible visual canvas.
- Large image-led Vision cards with restrained text overlays or clean text sections.
- Soft rounded image corners.
- Balanced image/text proportions.
- Warm, natural, optimistic imagery.
- Generous whitespace; avoid a dense Pinterest clone.

A Vision may be independent or connected to one or more Goals according to the product's relationship rules. Make connections visible but never force a connection simply to fill the UI.

Each Vision card may show:

- Image / cover.
- Vision title.
- Short description or “why”.
- Optional linked Goal(s).
- A subtle status or focus marker.

Creation flow should feel simple and inspiring:

1. Add an image or choose a visual.
2. Give the Vision a title.
3. Optionally add a description / reason.
4. Optionally connect it to a Goal.
5. Save without requiring unnecessary fields.

### 7.3 Goals

Purpose: show meaningful outcomes and the paths that lead toward them.

Goal cards should show:

- Goal title.
- Optional motivation / why.
- A clear progress indicator.
- Connected Vision(s), when present.
- Life Area and a small amount of metadata.
- Number of active Roadmaps or next meaningful checkpoint where useful.

Avoid turning Goal cards into dense property tables.

A Goal can have multiple parallel Roadmaps. Show these as separate, understandable paths—not as one forced linear sequence.

### 7.4 Roadmaps & Milestones

Purpose: translate a Goal into visible paths and checkpoints.

The default structured Roadmap view should show:

- Roadmap title and identity.
- Progress.
- Ordered milestones.
- Current / next milestone.
- Projects linked to milestones.
- Completed and upcoming states.

Parallel Roadmaps must be visually distinct but belong to the same Goal. Do not merge independent routes into one confusing line.

On the goal detail screen, use a common header and a view switch for **نمای سرزمین / نمای مسیر / جزئیات** when all three views are available. Preserve the selected goal and route across views. Show parallel routes as separate rows in the structured view, with a labelled checkpoint sequence and the next relevant action. Use a vertical sequence on narrow screens. Show route name and marker shape as well as color.

Milestone design:

- Completed: filled, calm growth-green marker with check.
- Current: emphasized marker with restrained focus ring.
- Upcoming: neutral outlined marker.
- Delayed / attention: subtle warning state, never an alarm-like visual by default.

A milestone may connect to multiple Projects where allowed by the product model. Make these relationships visible without implying a false one-to-one structure.

### 7.5 Projects

Projects are practical execution containers and are also represented as important landmarks / flags in the Living World.

Project cards should show:

- Project name.
- Status (active, on hold, completed).
- Progress.
- Connected Goal / Roadmap / Milestone relationships where applicable.
- Next activity or next action.
- Optional due date.

Do not show team avatars or collaboration controls unless the product explicitly supports them.

Project progress must be grounded in its actual linked work and the approved domain calculation. Do not invent a decorative percentage.

### 7.6 Planner / Calendar

Start with Day and Week in Phase 2. Apply the same navigation and selection rules to Month when that view is in scope.

- Jalali calendar by default.
- Clear date navigation.
- Readable time labels.
- Soft time blocks.
- Subtle current-time indicator.
- Clear distinction between scheduled and unscheduled activities.
- Separate the all-day row, timed grid and unscheduled queue. Show a due date as a label and a TimeBlock as a start/end range. A selected My Day date is an independent planning field.
- Keep the date and Day/Week controls above the grid. In the Persian week view, Saturday starts at inline start. Use the desktop grid for placement and the mobile agenda for straightforward reading and editing.
- Drag-and-drop may be represented visually only if supported by the implementation.
- Avoid dense calendar grids on mobile; use an agenda/list alternative.

### 7.7 Habits

Habits should feel positive and sustainable.

Design:

- Clear habit title and optional icon.
- Target and unit where relevant.
- Use one tap for a boolean check-in. For quantity or duration, show the target and unit and let the user record a value through a compact editor.
- Calendar / heatmap history.
- Optional streak and consistency summaries.
- Gentle missed-day presentation.

Do not make a routine a separate required entity in the UI. A habit may have suggested preferred timing or routine guidance, but the important interaction is recording whether the habit was completed. A completed habit remains completed even if it was done outside its suggested time.

The UI reads the day's result from the check-in. Distinguish unrecorded today, completed and missed with text and an icon or shape. A scheduled past day can show a derived missed result after the habit's local day ends. Future and unscheduled cells have their own legend treatment. Pending and failed saves keep their own feedback and a failed save offers retry. Present historical entry as a date-specific action with the selected occurrence date visible.

### 7.7.1 Focus Timer

Use a readable timer and one primary session action, with an optional quiet growth illustration. Preserve a visible way to end the session. In summary cards, distinguish logged focus time from the session target and from scheduled TimeBlocks. Provide progress feedback without animation when reduced motion is active.

### 7.8 Notes & Inbox

Use a clean card grid or list depending on content density.

Support clear visual distinctions for:

- Inbox captures.
- Ideas.
- Notes.
- Journal entries.

Use restrained tints, pinning, tags, and a clear conversion action when an item can become an Activity. Avoid making every note card a different bright color.

### 7.9 Analytics & Reflection

Use calm, readable charts:

- Pill-shaped bars.
- Light grid lines.
- Clear axes and labels.
- One primary accent per chart.
- Useful summaries before detailed charts.

Show only metrics that can be calculated from actual records. Make date ranges and measurement units explicit. Avoid vanity metrics and excessive dashboards.

### 7.10 AI Coach

AI-generated suggestions must be visually distinguishable from committed user data.

Suggested state:

- Soft tinted background.
- Dashed border.
- Small “پیشنهاد هوش مصنوعی” label.
- Clear Accept / Edit / Dismiss actions.

Never make an AI suggestion look like a saved Goal, Project, or Activity before user approval. Do not let the AI visual treatment overwhelm the core product.

### 7.11 Settings

Use grouped settings sections and simple forms. Avoid a dense enterprise administration layout.

---

## 8. Signature Experience — Living World

This is RobeFarda's distinctive visual feature. It should be visually memorable while remaining understandable and useful.

### 8.1 Core concept

The Living World is a visual representation of the user's real progress through Goals, parallel Roadmaps, Milestones, Projects, and Activities.

It is not a generic game map and not a decorative wallpaper.

The world should communicate:

- Where the user wants to go.
- Which paths are being followed.
- Which Projects are the meaningful landmarks.
- Which milestones have been reached.
- How consistent work gradually changes the environment.

### 8.2 Landscape art direction

Target style:

- Premium stylized 3D illustration.
- Soft, rounded terrain forms.
- Lush green hills and valleys.
- Natural winding paths.
- Small forests, individual trees, shrubs, flowers, rocks, bridges, and occasional water features.
- Gentle sunlight and atmospheric depth.
- Soft ambient shadows and restrained material detail.
- Rich but harmonious natural greens.
- A peaceful, hopeful sense of exploration.

The landscape should look polished and tactile, like a carefully art-directed miniature world. It must not look like a childish mobile game, low-poly placeholder scene, realistic satellite map, or generic fantasy battle map.

### 8.3 Visual hierarchy inside the world

1. **Terrain / land:** a daylight landscape with foreground vegetation, a readable middle-ground route and a quieter mountain backdrop.
2. **Roadmap paths:** the primary navigation through the landscape.
3. **Project flags:** important landmarks representing Projects.
4. **Milestone checkpoints:** progress stations along a Roadmap.
5. **Environmental growth:** visual feedback derived from real completion.
6. **Context overlays:** small cards and controls that reveal useful details.

The landscape must remain visually legible. Do not place too many labels directly on the terrain.

Keep the camera stable across selection and state changes. Use solid or near-opaque card surfaces for labels over busy terrain, with a clear anchor or leader to their marker. At default zoom, prioritize the selected marker and the next checkpoint. Keep other markers discoverable with short accessible names and reveal their details on selection. If paths cross visually, maintain clear route identity and explicit checkpoint order in the structured view.

### 8.4 Roadmap paths

- Each parallel Roadmap receives a distinct but harmonious route identity.
- Use route color as a secondary cue; preserve the shared botanical world palette.
- Paths should be easy to follow visually.
- Completed segments can become richer and greener.
- Upcoming segments remain visible but quieter.
- Avoid a maze of intersecting paths.
- Provide a clear selected-route state.
- Keep a structured Roadmap/List view available at all times.

### 8.5 Project flags — important semantic rule

**A Project is represented by a flag/landmark in the world.** The flag is not a separate project entity and must not introduce a new domain concept.

Flag design:

- Elegant small flag marker anchored to a physical location on the route.
- A stable visual identity for each Project.
- Project title shown in a nearby popover/card, not permanently printed across the landscape.
- Show the canonical project status in its card, including on hold or cancelled where applicable. An active project with some progress can have a visual emphasis without changing its recorded status.
- Completed flags should appear planted, filled, or confidently active.
- Active flags may have a subtle highlight.
- Not-started flags remain quieter.
- Avoid constant waving or pulsing animations.

Selecting a flag opens a compact Project detail card with progress, status, linked milestone, and next action.

### 8.6 Milestone checkpoints

Milestones are checkpoints on a Roadmap, visually distinct from Project flags.

- Use a clear station / marker / waypoint shape.
- Completed checkpoints show a check and a filled state.
- The current checkpoint is gently emphasized.
- Upcoming checkpoints are outlined and low-emphasis.
- Do not make every milestone look like a Project flag.

### 8.7 Environmental growth states

Environmental changes must be tied to real progress, not random animation.

Use gradual visual stages:

| Progress stage             | Landscape response                                                          |
| -------------------------- | --------------------------------------------------------------------------- |
| Dormant / not started      | Quiet natural terrain, earthy path, sparse vegetation                       |
| Early progress             | Small sprouts and a few fresh plants near completed areas                   |
| Growing                    | More grass, shrubs, and young trees around completed route sections         |
| Thriving                   | Fuller vegetation and richer greenery around completed milestones           |
| Mature / highly progressed | Lush, balanced greenery and a few tasteful flowers or environmental details |

Do not use a single arbitrary percentage to transform the entire world if the underlying data represents separate Roadmaps. Growth should be local and explainable: completed work improves the relevant route area.

The landscape should never become visually noisy at high progress. Keep a stable composition and visual hierarchy.

### 8.8 Progress semantics

- Activity completion contributes only according to the approved project/goal progress rules.
- Project flags reflect the actual Project status/progress.
- Milestone states reflect their real completion rules.
- Roadmap progress reflects its own approved calculation.
- Goal progress must not double-count the same work when Projects or Activities are linked through multiple relationships.

The visual layer must display the canonical progress values supplied by the product. Do not invent a separate UI-only progress calculation.

### 8.9 Living World interaction model

Desktop:

- Pan / zoom only if it remains intuitive.
- Clear zoom controls and a reset-to-fit action.
- Hover can reveal a short label.
- Click selects a flag, checkpoint, or route.
- Selected item opens a contextual card or inspector.
- Provide a visible switch to Roadmap / List mode.

Mobile:

- Use a simplified, touch-friendly world canvas.
- Support intuitive pan and pinch zoom if implemented.
- Use tap-to-select rather than hover-dependent behavior.
- Keep selected-item details in a bottom sheet.
- Avoid placing small controls over important terrain.
- Keep the structured Roadmap usable with the keyboard and whenever the landscape asset fails to load. Make the view switch available independently of the canvas.

### 8.10 Illustration and implementation separation

Treat the landscape illustration as a visual asset/canvas layer and the controls, flags, labels, cards, and navigation as real UI components layered above it.

Do not bake text, buttons, labels, progress values, or interactive controls into a generated background image.

If a generated landscape is used:

- Keep it free of text and UI.
- Ensure there is enough visual space for route overlays and markers.
- Use a consistent camera angle, lighting, palette, and terrain style across related scenes.
- Do not generate a completely different art style for each Goal.
- Prefer a reusable visual world with data-driven markers and state overlays.

If the implementation cannot support a truly dynamic 3D scene, use a carefully composed illustrated 2.5D / isometric landscape with real HTML/SVG interaction layers. Do not fake interactivity inside a static screenshot.

---

## 9. Motion & Interaction Design

Motion should make the interface feel responsive and alive, not animated for its own sake.

### 9.1 Timing

- Micro feedback: 120–180ms.
- Standard hover / selection: 160–220ms.
- Drawer / bottom sheet: 220–280ms.
- Larger page transitions: 220–320ms.
- Use a smooth ease-out curve, for example `cubic-bezier(0.22, 1, 0.36, 1)`.

### 9.2 Meaningful motion

Allowed:

- Checkbox fill and checkmark draw.
- Progress bar update after a real completion.
- Small leaf/ripple feedback once after completing an Activity or Habit.
- Gentle card elevation on hover.
- Drawer and bottom-sheet transitions.
- Subtle flag state change after Project progress changes.
- Gradual local environmental growth when new progress is recorded.

Avoid:

- Infinite animations.
- Repeated bouncing.
- Flashing and pulsing on ordinary controls.
- Long celebratory animations that interrupt work.
- Automatic camera movement that removes user control.
- Motion that delays a click or completion.

### 9.3 Reduced motion

Respect `prefers-reduced-motion`. Provide a reduced-motion experience that removes nonessential movement while preserving state feedback and usability.

---

## 10. Accessibility, Readability & Long-Term Comfort

RobeFarda is intended for daily and long-term use.

- Target WCAG 2.2 AA. Verify at least 4.5:1 for normal text and 3:1 for large text. Verify at least 3:1 against adjacent colors for visual information needed to identify controls and their states.
- Pair each action, status and category foreground with a surface in both themes. A decorative border or a pale tint does not replace the focus indicator. Use the neutral surface and a labelled accent until a decorative dark-mode pairing is verified.
- Never use low-contrast muted text for important information.
- Do not rely on color alone for status.
- Provide visible keyboard focus.
- Keep touch targets approximately 44×44px or larger.
- Use readable Persian font sizes and generous line-height.
- Avoid long sessions on highly saturated backgrounds.
- Keep the main workspace predominantly neutral and light in Light Mode.
- Avoid excessive card density and unnecessary visual separators.
- Ensure charts have labels and meaningful units.
- Ensure dialogs, drawers, and bottom sheets are keyboard and screen-reader accessible.

The interface should still feel calm after several hours of use.

---

## 11. Responsive Quality Checklist

Before considering a screen complete, inspect at least:

- Desktop wide (approximately 1440px).
- Desktop compact (approximately 1280px).
- Tablet portrait / landscape.
- Mobile narrow (approximately 375px).
- Mobile standard (approximately 390–430px).

Check:

- No horizontal overflow unless the component is intentionally horizontally scrollable.
- Persian text does not clip or wrap awkwardly.
- Main actions remain visible and reachable.
- Cards reflow naturally.
- Navigation changes appropriately.
- Context panels become drawers / bottom sheets.
- Timelines and charts remain readable.
- Living World markers remain tappable.
- No essential information exists only on hover.

---

## 12. Design Consistency & Component Governance

These rules are mandatory:

1. Reuse established components and tokens.
2. Do not introduce new colors without a semantic reason.
3. Do not invent new radius, shadow, or spacing values for isolated screens.
4. Do not create a new navigation pattern for every section.
5. Keep the same typography scale across the product.
6. Keep category and status colors semantically consistent.
7. Keep completion interactions consistent everywhere.
8. Keep the desktop and mobile versions recognizably related.
9. Keep Living World visual assets separate from functional UI.
10. Make every visible control's purpose clear.
11. Do not render fake controls that appear interactive but do nothing.
12. Do not invent data or progress values to make a screen look full.
13. Use realistic Persian sample content when mock data is necessary.
14. Do not add team avatars, enterprise analytics, or collaboration patterns unless explicitly required.
15. When unsure, choose the simpler and calmer solution.

Use the Today desktop and mobile layouts as the first shared UI acceptance examples. Include a task inspector, a habit in each meaningful check-in state, a narrow week strip and examples of loading, empty and error states. Compare light and dark themes in the browser. Apply accepted patterns through the shared components and CSS tokens before repeating them on other screens. Evaluate the Living World separately using a goal with two parallel routes and a populated structured view in Phase 3.

---

## 13. AI Design Agent Workflow

When an AI agent is asked to design or redesign RobeFarda, it must follow this workflow.

### Step 1 — Inspect before changing

- Read this entire `DESIGN.md`.
- Inspect the existing project context and product requirements.
- Inspect all supplied reference images.
- Inspect existing screens and components.
- Identify the page being changed and its real user workflow.
- Do not assume that a screenshot contains the complete product behavior.

### Step 2 — Plan the screen

Before generating UI, identify:

- Primary user goal for the screen.
- Main action.
- Secondary actions.
- Required information.
- Relevant entities and relationships.
- Empty, loading, error, and completed states.
- Desktop and mobile behavior.

Do not add unnecessary content merely to make the page visually busy.

### Step 3 — Apply the system

- Use the canonical tokens and component patterns.
- Preserve the established application shell.
- Use Persian RTL and Vazirmatn for Persian screens.
- Use real UI elements for text, cards, buttons, charts, and controls.
- Use image assets only for visual content such as Vision covers and Living World terrain.

### Step 4 — Work iteratively

- Design one coherent screen or tightly related screen group at a time.
- Compare the result against the supplied reference images and this document.
- Correct deviations before moving to the next screen.
- Reuse improvements across other screens.
- Do not redesign the entire application with unrelated styles in one unreviewed pass.

### Step 5 — Validate

Check:

- Visual consistency with the reference direction.
- Information hierarchy.
- Persian RTL correctness.
- Responsive behavior.
- Component reuse.
- Interaction clarity.
- Long-term comfort.
- Realistic content.
- No fake controls or misleading progress.

### Required agent behavior

If a product rule or domain relationship is unclear, inspect the project documentation or ask for clarification. Do not silently invent a rule.

If the design tool cannot implement a behavior, represent the intended state clearly and document the limitation rather than pretending the interaction works.

---

## 14. Definition of Done

A RobeFarda screen is not complete merely because it looks attractive.

It is complete when:

- It clearly belongs to the RobeFarda visual family.
- It follows the palette, typography, spacing, and component rules.
- The main task is obvious.
- The interface is calm and uncluttered.
- Persian RTL is correct.
- Desktop and mobile layouts are intentionally designed.
- All controls have meaningful states.
- Progress and status are grounded in actual product data.
- Empty and error states are considered.
- The design remains comfortable for repeated daily use.

---

## 15. Final Art Direction Statement

**RobeFarda should feel like a beautiful, calm place where a person gradually builds the life they envision.**

The everyday workspace should be as clear and effortless as a premium productivity application. The Vision Board should make aspirations tangible. Goals and Roadmaps should make the journey understandable. Projects should become meaningful flags along the way. Activities and habits should create satisfying moments of progress. The Living World should gradually become greener and more alive as real progress is made.

The result must be modern, minimal, elegant, emotionally positive, and genuinely useful—not merely a beautiful concept screen.

**Signature:** Morning Mist & Canopy · Premium Botanical Minimalism · Living World Progress.
