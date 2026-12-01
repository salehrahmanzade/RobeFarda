import { describe, expect, it } from "vitest";
import {
  DEFAULT_SORT_KEY,
  generateKeyBetween,
  generateNKeysBetween,
  isValidSortKey,
} from "../sort-key";

describe("sort-key fractional indexing (base-62 LexoRank)", () => {
  it("handles initial, head, tail, and midpoint insertions", () => {
    expect(DEFAULT_SORT_KEY).toBe("a0");
    expect(generateKeyBetween(null, null)).toBe("a0");
    expect(generateKeyBetween("a0", null)).toBe("a1");
    expect(generateKeyBetween(null, "a0")).toBe("Zz");
    expect(generateKeyBetween("a0", "a1")).toBe("a0V");
    expect(generateKeyBetween("a0", "a0V")).toBe("a0G");
  });

  it("preserves strict lexicographical order across 500 consecutive appends", () => {
    const keys: string[] = [generateKeyBetween(null, null)];
    for (let i = 0; i < 500; i += 1) {
      const next = generateKeyBetween(keys[keys.length - 1], null);
      expect(isValidSortKey(next)).toBe(true);
      expect(keys[keys.length - 1]! < next).toBe(true);
      keys.push(next);
    }
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("preserves strict lexicographical order across 500 consecutive prepends", () => {
    const keys: string[] = [generateKeyBetween(null, null)];
    for (let i = 0; i < 500; i += 1) {
      const prev = generateKeyBetween(null, keys[0]);
      expect(isValidSortKey(prev)).toBe(true);
      expect(prev < keys[0]!).toBe(true);
      keys.unshift(prev);
    }
    expect(new Set(keys).size).toBe(keys.length);
    for (let i = 1; i < keys.length; i += 1) {
      expect(keys[i - 1]! < keys[i]!).toBe(true);
    }
  });

  it("preserves strict lexicographical order across 500 consecutive midpoint insertions", () => {
    let lower = "a0";
    let upper = "a1";
    const inserted: string[] = [];

    for (let i = 0; i < 500; i += 1) {
      const mid = generateKeyBetween(lower, upper);
      expect(isValidSortKey(mid)).toBe(true);
      expect(lower < mid).toBe(true);
      expect(mid < upper).toBe(true);
      inserted.push(mid);
      // Alternate narrowing from lower or upper side to stress fractional precision
      if (i % 2 === 0) {
        lower = mid;
      } else {
        upper = mid;
      }
    }

    expect(new Set(inserted).size).toBe(500);
  });

  it("generates balanced batches with generateNKeysBetween", () => {
    expect(generateNKeysBetween("a0", "a1", 0)).toEqual([]);

    const batch = generateNKeysBetween("a0", "a1", 50);
    expect(batch).toHaveLength(50);
    expect("a0" < batch[0]!).toBe(true);
    expect(batch[49]! < "a1").toBe(true);
    for (let i = 1; i < batch.length; i += 1) {
      expect(batch[i - 1]! < batch[i]!).toBe(true);
      expect(isValidSortKey(batch[i]!)).toBe(true);
    }

    const headBatch = generateNKeysBetween(null, "a0", 5);
    expect(headBatch).toHaveLength(5);
    expect(headBatch[4]! < "a0").toBe(true);
    for (let i = 1; i < headBatch.length; i += 1) {
      expect(headBatch[i - 1]! < headBatch[i]!).toBe(true);
    }

    const tailBatch = generateNKeysBetween("a0", null, 5);
    expect(tailBatch).toEqual(["a1", "a2", "a3", "a4", "a5"]);
  });

  it("rejects inverted bounds or invalid sort keys", () => {
    expect(() => generateKeyBetween("a1", "a0")).toThrow(RangeError);
    expect(() => generateKeyBetween("a0", "a0")).toThrow(RangeError);
    expect(() => generateKeyBetween("a00", null)).toThrow(RangeError);
    expect(() => generateKeyBetween("", null)).toThrow(RangeError);
    expect(() => generateNKeysBetween("a0", "a1", -1)).toThrow(RangeError);
  });
});
