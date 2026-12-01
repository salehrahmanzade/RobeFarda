# ADR-005: Multi-Client Strategy & Reference Codebase Reuse / IP Boundaries

**Status:** Accepted  
**Date:** 2026-12-01  
**Context:** [`synapse-os/LICENSE`](../../synapse-os/LICENSE), [`btime-desktop/LICENSE`](../../btime-desktop/LICENSE), [`widgetify-extension/LICENSE`](../../widgetify-extension/LICENSE), [`AGENTS.md`](../../AGENTS.md) §2–§3

## Context
Three reference repositories sit inside the workspace root (`synapse-os/`, `btime-desktop/`, `widgetify-extension/`). Originally `AGENTS.md` mentioned `Tauri + SQLite` for Windows Desktop and lacked explicit licensing/cleanroom boundaries for the extension and desktop codebases. Auditing revealed critical license and engineering differences across all three.

## Decision

### 1. `synapse-os/` (`MIT` License — Mahdi-Ai-Agent) → Selective Pattern Inspiration Only
- **Reuse / Adapt (with MIT notice if code snippets adapted):**
  - Index-first Context pattern (`<2.5k` tokens summary before tool-based entity reads).
  - Multi-provider adapter interface, skill catalog (`capture`, `goal-coach`, `roadmap-architect`, `daily-weekly-planner`, `reviewer`), and single-flight per-user execution queue.
  - Interactive Living Visualization graph read/write lighting patterns (delivered over SSE, not Synapse's WebSocket server).
  - RTL/Persian formatting patterns (`Intl.DateTimeFormat('fa-IR', { hourCycle: 'h23' })`, comma `،`, `dominantDir()` / `inputDir()`, bundled `@fontsource/vazirmatn` + `@fontsource/inter`).
- **Do NOT Copy:** Markdown/YAML file vault source of truth, cosmic node-graph metaphor, or Git-commit persistence.

### 2. `btime-desktop/` (`MIT` License — sajjad isvand) → Windows Electron Shell (Replaces Tauri)
- **Adopt:** Replace Phase 5 `Tauri + SQLite` with **Electron (`^37.3.0`) + `electron-builder` + Vite + SQLite** so Windows Desktop shares the React/TypeScript ecosystem (`src/shared/` + `src/components/`) and reuses proven MIT Electron shell patterns (single-instance lock, system tray, window state persistence, IPC bridge, auto-updater), retaining MIT attribution where shell code is adapted.
- **Strictly Reject:**
  - `btime-desktop`'s `tsconfig.json` (`strict: false`), `@material-tailwind/react` v3 UI, and 4 overlapping Moment/Jalali dependencies (`jalali-moment`, `moment-hijri`, `moment-jalaali`, `moment-jalali`).
  - **Explicit Ban on Date Hack:** `btime-desktop/src/time/jalali/utils.ts` (`getCurrentDate()`) applies `.utc().add(3.5, 'hours')` — a hardcoded Tehran offset that breaks outside IRST and across DST/IANA timezones. LifeOS uses strictly centralized `src/shared/date-time/`.

### 3. `widgetify-extension/` (`PROPRIETARY / NON-COMMERCIAL` License — Copyright © 2025 Widgetify) → Cleanroom Prohibition
- **Legal Finding:** [`widgetify-extension/LICENSE`](../../widgetify-extension/LICENSE) strictly prohibits commercial use, redistribution (including GitHub, browser extension stores, or mirrors), and publishing modified or derivative versions.
- **Strict Rule:** **ZERO** code, TypeScript/CSS, Tailwind rules, Vazirmatn line-height patches, icon sets, or assets from `widgetify-extension/` may be copied, adapted, or imported into LifeOS.
- **Phase 5 Strategy:** Build the MV3 browser extension **100% cleanroom** using WXT (`wxt` + `@wxt-dev/module-react` + IndexedDB/Dexie) importing LifeOS's own `src/shared/` (`date-time/`, schemas, sync types) and `src/components/` ([`DESIGN.md`](../../DESIGN.md) *Canopy & Clarity*).

## Consequences
- **Positive:** Legal clarity across future commercial/public releases, unified React + TypeScript toolchain across Web/Electron/WXT, and zero legacy Moment/Tauri/offset-hack technical debt.
- **Negative:** Requires keeping `src/shared/` and `src/components/` free of Next.js server coupling from Phase 0 onward.
