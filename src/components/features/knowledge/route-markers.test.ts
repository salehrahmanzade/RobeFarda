import { describe, expect, it } from "vitest";
import { placeRouteMarkers } from "./route-markers";

describe("positions on the landscape's stone roads", () => {
  it("keeps small routes in their designed positions and adds the bridge for either busy route", () => {
    expect(placeRouteMarkers(["A", "B", "C"], 0).map(({ x, y }) => [x, y]))
      .toEqual([[17, 62], [44, 49], [67, 35]]);
    expect(placeRouteMarkers(["A", "B", "C", "D"], 0)).toContainEqual({ x: 35, y: 60, items: ["B"] });
    expect(placeRouteMarkers(["A", "B", "C", "D"], 1)).toContainEqual({ x: 47, y: 65, items: ["B"] });
  });

  it("keeps every stop in route order, grouping only when the authored anchors are full", () => {
    const stops = Array.from({ length: 41 }, (_, index) => index);
    const positions = placeRouteMarkers(stops, 1);
    expect(positions).toHaveLength(12);
    expect(new Set(positions.map(({ x, y }) => `${x},${y}`)).size).toBe(12);
    expect(positions.flatMap(({ items }) => items)).toEqual(stops);
    expect(placeRouteMarkers([], 0)).toEqual([]);
  });
});
