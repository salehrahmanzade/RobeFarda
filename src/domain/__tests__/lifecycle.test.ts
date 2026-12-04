import { describe, expect, it } from "vitest";
import { ConflictError, InvariantViolationError } from "../errors";
import {
  assertCanArchive,
  assertCanRestore,
  assertCanUnarchive,
  assertNotDeleted,
  assertRevisionMatch,
  computeNextRevision,
  isActiveLifecycle,
  isActivityIncludedInProgress,
  isArchived,
  isContainerIncludedInProgress,
  isDeleted,
} from "../policies";

const now = new Date("2026-12-01T10:00:00Z");

describe("Lifecycle 3-way axis & optimistic revision policies", () => {
  it("distinguishes active, archived, and soft-deleted states cleanly", () => {
    const active = { archivedAt: null, deletedAt: null };
    const archived = { archivedAt: now, deletedAt: null };
    const deleted = { archivedAt: null, deletedAt: now };

    expect(isDeleted(active)).toBe(false);
    expect(isArchived(active)).toBe(false);
    expect(isActiveLifecycle(active)).toBe(true);

    expect(isDeleted(archived)).toBe(false);
    expect(isArchived(archived)).toBe(true);
    expect(isActiveLifecycle(archived)).toBe(false);

    expect(isDeleted(deleted)).toBe(true);
    expect(isActiveLifecycle(deleted)).toBe(false);
  });

  it("enforces assertNotDeleted, assertCanArchive, assertCanUnarchive, and assertCanRestore", () => {
    const active = { archivedAt: null, deletedAt: null };
    const archived = { archivedAt: now, deletedAt: null };
    const deleted = { archivedAt: null, deletedAt: now };

    expect(() => assertNotDeleted(active, "goal", "g1")).not.toThrow();
    expect(() => assertCanArchive(active, "goal", "g1")).not.toThrow();
    expect(() => assertCanUnarchive(archived, "goal", "g1")).not.toThrow();
    expect(() => assertCanRestore(deleted, "goal", "g1")).not.toThrow();

    try {
      assertNotDeleted(deleted, "goal", "g1");
      expect.unreachable("Should throw for deleted entity");
    } catch (err) {
      expect(err).toBeInstanceOf(InvariantViolationError);
      expect((err as InvariantViolationError).code).toBe(
        "INVALID_LIFECYCLE_TRANSITION",
      );
    }

    try {
      assertCanArchive(deleted, "goal", "g1");
      expect.unreachable("Should throw when archiving deleted entity");
    } catch (err) {
      expect(err).toBeInstanceOf(InvariantViolationError);
      expect((err as InvariantViolationError).code).toBe(
        "INVALID_LIFECYCLE_TRANSITION",
      );
    }

    try {
      assertCanRestore(active, "goal", "g1");
      expect.unreachable("Should throw when restoring non-deleted entity");
    } catch (err) {
      expect(err).toBeInstanceOf(InvariantViolationError);
      expect((err as InvariantViolationError).code).toBe(
        "INVALID_LIFECYCLE_TRANSITION",
      );
    }
  });

  it("applies exact Progress inclusion matrix (Completed+Archived kept; Open+Archived, Cancelled, Soft Deleted excluded)", () => {
    expect(
      isActivityIncludedInProgress({
        completionState: "open",
        archivedAt: null,
        deletedAt: null,
      }),
    ).toBe(true);

    expect(
      isActivityIncludedInProgress({
        completionState: "completed",
        archivedAt: null,
        deletedAt: null,
      }),
    ).toBe(true);

    // Completed + Archived MUST stay counted
    expect(
      isActivityIncludedInProgress({
        completionState: "completed",
        archivedAt: now,
        deletedAt: null,
      }),
    ).toBe(true);

    // Open + Archived MUST be excluded
    expect(
      isActivityIncludedInProgress({
        completionState: "open",
        archivedAt: now,
        deletedAt: null,
      }),
    ).toBe(false);

    // Cancelled MUST be excluded (even if not archived/deleted)
    expect(
      isActivityIncludedInProgress({
        completionState: "cancelled",
        archivedAt: null,
        deletedAt: null,
      }),
    ).toBe(false);

    // Soft Deleted MUST be excluded (even if completed)
    expect(
      isActivityIncludedInProgress({
        completionState: "completed",
        archivedAt: null,
        deletedAt: now,
      }),
    ).toBe(false);
  });

  it("applies container Progress inclusion rules", () => {
    expect(
      isContainerIncludedInProgress({
        status: "active",
        archivedAt: null,
        deletedAt: null,
      }),
    ).toBe(true);
    expect(
      isContainerIncludedInProgress({
        status: "completed",
        archivedAt: now,
        deletedAt: null,
      }),
    ).toBe(true);
    expect(
      isContainerIncludedInProgress({
        status: "active",
        archivedAt: now,
        deletedAt: null,
      }),
    ).toBe(false);
    expect(
      isContainerIncludedInProgress({
        status: "cancelled",
        archivedAt: null,
        deletedAt: null,
      }),
    ).toBe(false);
    expect(
      isContainerIncludedInProgress({
        status: "completed",
        archivedAt: null,
        deletedAt: now,
      }),
    ).toBe(false);
  });

  it("computes next serverRevision and detects revision conflicts", () => {
    expect(computeNextRevision(1)).toBe(2);
    expect(computeNextRevision(41)).toBe(42);
    expect(() => computeNextRevision(0)).toThrow(InvariantViolationError);
    expect(() => computeNextRevision(1.5)).toThrow(InvariantViolationError);

    expect(() => assertRevisionMatch(undefined, 3)).not.toThrow();
    expect(() => assertRevisionMatch(3, 3)).not.toThrow();

    try {
      assertRevisionMatch(2, 3, { entityType: "goal", id: "g1" });
      expect.unreachable("Should throw ConflictError");
    } catch (err) {
      expect(err).toBeInstanceOf(ConflictError);
      expect((err as ConflictError).code).toBe("REVISION_CONFLICT");
      expect((err as ConflictError).httpStatus).toBe(409);
    }
  });
});
