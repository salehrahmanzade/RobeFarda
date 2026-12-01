# `src/components/` — Canopy & Clarity React UI

Reusable RTL-first React components implementing `DESIGN.md` (`shadcn/ui` + Radix + Lucide + Forest Botanical tokens) for Web, Electron, and cleanroom WXT.

## Allowed Imports
- `react`, `src/shared/*` (types, Zod schemas, `date-time/` formatting, RTL helpers)
- `lucide-react`, `@radix-ui/*`, `clsx`, `tailwind-merge`, `class-variance-authority`
- Thin Next-only router/link wrappers kept isolated inside `src/app/` or `web/` adapters

## Forbidden Imports
- `src/domain/*` calculations, `src/application/*` use cases, `src/infrastructure/*`, `drizzle-orm`, `pg`
- Physical Tailwind direction classes (`ml-*`, `mr-*`, `left-*`, `right-*` -> use `ms-*`, `me-*`, `start-*`, `end-*`)
- **ANY** code, CSS, font, icon, or asset from proprietary `widgetify-extension/`

## Naming Conventions
- Primitives: `src/components/ui/<component>.tsx` (`button.tsx`, `dialog.tsx`, `badge.tsx`)
- Features: `src/components/<feature>/<ComponentName>.tsx` or `kebab-case.tsx` (follow project convention consistently)
- Always use `tabular-nums` for timers, progress percentages, and Jalali calendar grids.
