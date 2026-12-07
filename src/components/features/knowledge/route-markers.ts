type Anchor = readonly [x: number, y: number, order: number];

// First three anchors keep the familiar composition. Additional anchors follow
// the stone roads and use opposite ends of the bridge for the two routes.
const lanes: readonly Anchor[][] = [
  [[17, 62, 0], [44, 49, 7], [67, 35, 11], [35, 60, 4], [24, 59, 1], [53, 45, 8],
    [29, 57, 2], [62, 39, 10], [39, 62, 5], [57, 42, 9], [33, 56, 3], [48, 47, 7.5]],
  [[30, 90, 0], [56, 81, 7], [77, 72, 11], [47, 65, 3], [42, 88, 1], [66, 77, 9],
    [51, 67, 4], [49, 85, 6], [82, 68, 12], [73, 74, 10], [62, 79, 8], [87, 63, 13]],
];

export function placeRouteMarkers<T>(items: readonly T[], lane: number) {
  const anchors = lanes[lane]!;
  const positions = items.length === 1 ? [anchors[1]!]
    : items.length === 2 ? [anchors[0]!, anchors[2]!]
    : anchors.slice(0, items.length).sort((a, b) => a[2] - b[2]);

  return positions.map(([x, y], index) => ({
    x, y,
    items: items.slice(
      Math.floor(index * items.length / positions.length),
      Math.floor((index + 1) * items.length / positions.length),
    ),
  }));
}
