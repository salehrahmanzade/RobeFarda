# ADR-001: Modular Monolith Stack (Next.js App Router + PostgreSQL 18 + Drizzle ORM + Zod)

**Status:** Accepted  
**Date:** 2026-12-01  
**Context:** [`AGENTS.md`](../../AGENTS.md) §3–§4, [`docs/schema-reference-v0.2.0.sql`](../schema-reference-v0.2.0.sql)

## Context
LifeOS requires a single cohesive TypeScript codebase supporting Persian-first RTL web UX, strict relational integrity across 36 core tables (and 42 with Phase 4 AI), PostgreSQL-specific constraints (`btree_gist` `EXCLUDE USING gist`, partial unique indexes `WHERE deleted_at IS NULL`, composite tenant foreign keys), offline sync endpoints, and SSE streaming for AI — while keeping MVP velocity high and avoiding premature infrastructure complexity.

## Decision
1. **Modular Monolith on Next.js (App Router) + Strict TypeScript (`strict: true`, zero `any`):**
   - Route Handlers (`src/app/api/**`) act strictly as HTTP/Zod boundaries calling `src/application/` Use Cases.
   - `src/domain/`, `src/application/`, and `src/shared/` contain zero `next/*` or `react` dependencies.
2. **PostgreSQL 18 + Drizzle ORM (`src/infrastructure/db/`):**
   - PostgreSQL is the single source of truth (`pgcrypto` + `btree_gist`).
   - Drizzle provides end-to-end TypeScript inference alongside SQL migrations that retain exact PostgreSQL constraints (GiST exclusion, 51 core `CHECK`s, partial unique indexes, `ON DELETE RESTRICT`, and PG15+ column-scoped `ON DELETE SET NULL (<col>)` for Phase 4 AI tables).
3. **UI & Validation:** React + Tailwind CSS + `shadcn/ui` (Radix + Lucide + `@fontsource/vazirmatn` + `@fontsource/inter`) aligned to [`DESIGN.md`](../../DESIGN.md), with Zod at API, Tool Call, and Domain boundaries.
4. **Transport Simplicity:** Next.js SSE (`text/event-stream`) for AI & Living World streaming; HTTP Push/Pull (`change_log.seq`) for offline sync.

## Rejected Alternatives
- **Separate NestJS backend / Microservices / Kubernetes / Redis / BullMQ:** Unnecessary operational overhead for a personal-first MVP; slows vertical-slice delivery.
- **Markdown/Git file store (from `synapse-os/`):** Cannot enforce multi-table transactions, `EXCLUDE USING gist`, or composite tenant foreign keys.
- **Heavy WebSockets across the whole app:** Superseded per `AGENTS.md` §2–§3 in favor of SSE + Polling/Cursor.

## Consequences
- **Positive:** One deployable artifact, strict compile-time safety, pure unit-testable `domain/` + `shared/` layers, and easy future extraction if scale demands it.
- **Negative:** Requires discipline to uphold import boundaries (documented in `src/*/README.md`) so `next/*` or Drizzle never leaks into `domain/` or `application/`.
