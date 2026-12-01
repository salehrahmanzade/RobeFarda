# ADR-004: Pure Progress Engine, Multi-Path Deduplication & Lifecycle Independence

**Status:** Accepted  
**Date:** 2026-12-01  
**Context:** [`AGENTS.md`](../../AGENTS.md) §5.3, [`docs/05-recurrence-progress.md`](../05-recurrence-progress.md), [`docs/lifeos_v0_2_0.md`](../lifeos_v0_2_0.md) §1.3 & §2

## Context
In LifeOS's graph (`Goal → Roadmap → Milestone ← Project ← Activity`, plus direct `Activity ↔ Milestone` and `Activity ↔ Goal`), a single `Activity` can reach a `Goal` through multiple paths, and parallel `Roadmaps` can have unequal numbers of `Milestones`. Naive tree aggregation either double-counts shared activities or conflicts mathematically with user-assigned branch weights.

## Decision
1. **Single Pure Domain Service (`src/domain/progress-engine.ts`):**
   - Computes `0..100` purely from domain snapshots with zero DB/React dependencies, plus explicit DAG cycle detection across `Project ↔ Milestone` and parent links.
   - `Progress`, `Status`, and `completion_state` are strictly independent (`Progress = 100` does NOT auto-set `status = 'completed'`).
2. **Three Calculation Modes:**
   - **`automatic` (Flat Deduplicated):** Collects `SELECT DISTINCT activity_id` (equivalent set deduplication in pure TS) across the parent's entire reachable subgraph. Each qualifying `Activity` counts **at most once**, eliminating double-counting and unequal-roadmap distortion.
   - **`weighted_automatic` (Hierarchical Weighted):** Multiplies each direct child's progress by its explicit `weight` (`roadmaps.weight`, `project_goals.weight`, `activity_goals.weight`, etc.) without cross-branch deduplication, because the user explicitly assigned branch shares. Domain/Zod validates that weights in scope sum to `100%` (raw SQL only checks `weight > 0`).
   - **`hybrid` (`milestones` only):** Uses explicit `manual_weight` ($w_m \in [0, 100]$, defaulting to `50` in Domain/Zod if omitted):
     $$P = \frac{w_m}{100} P_{\text{manual}} + \frac{100 - w_m}{100} P_{\text{automatic}}$$
   - **`manual`:** User-supplied `manual_progress` (`0..100`), never overwritten as cache.
3. **Lifecycle Filtering Rules:**
   - **Excluded from current Progress:** `completion_state = 'cancelled'`, `deleted_at IS NOT NULL`, and `Open + Archived` (`completion_state = 'open' AND archived_at IS NOT NULL`).
   - **Retained in Progress:** `Completed + Archived` (`completion_state = 'completed' AND archived_at IS NOT NULL`) stays in historical/goal completion math so archiving finished work never drops progress.

## Consequences
- **Positive:** Eliminates Double Counting, prevents AI hallucinations (AI must call `get_progress_breakdown`), and remains 100% deterministic and unit-testable.
- **Negative:** Weighted mode requires UI/Zod validation to enforce `100%` scope sums before persistence; Habit period-to-parent % contribution rules must be explicitly codified in Phase 2/3 domain specs.
