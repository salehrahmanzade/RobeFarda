import { describe, expect, it } from "vitest";
import { growth } from "./world-model";

describe("local landscape growth", () => {
  it.each([
    [null, 0],
    [0, 0],
    [0.01, 1],
    [39.99, 1],
    [40, 2],
    [84.99, 2],
    [85, 3],
    [100, 3],
  ] as const)("maps canonical score %s to tier %s", (score, tier) =>
    expect(growth(score).level).toBe(tier),
  );
});
