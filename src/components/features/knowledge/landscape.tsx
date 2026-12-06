"use client";
import { useState } from "react";
import { Check, Flag, MapPin, Mountain } from "lucide-react";
import type { KnowledgeKey, KnowledgeNode } from "@/shared/contracts/knowledge";
import {
  fa,
  growth,
  percent,
  routeStops,
  type WorldIndex,
} from "./world-model";

const terrain = [
  [
    [8, 78],
    [27, 68],
    [22, 58],
    [49, 50],
    [51, 40],
    [68, 32],
    [79, 17],
  ],
  [
    [20, 91],
    [47, 81],
    [62, 71],
    [55, 61],
    [76, 51],
    [85, 34],
    [79, 17],
  ],
];
// A single Catmull–Rom curve drives both the painted road and all landmark positions.
function sample(points: number[][], fraction: number) {
  const v = fraction * (points.length - 1);
  const i = Math.min(Math.floor(v), points.length - 2),
    t = v - i;
  const a = points[Math.max(0, i - 1)]!,
    b = points[i]!,
    c = points[i + 1]!,
    d = points[Math.min(points.length - 1, i + 2)]!;
  return [0, 1].map((axis) => {
    const p = a[axis]!,
      q = b[axis]!,
      r = c[axis]!,
      s = d[axis]!;
    return (
      q +
      0.5 *
        t *
        (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * q - p - 3 * r + s)))
    );
  });
}
function path(points: number[][], fraction = 1) {
  const steps = Math.ceil(80 * fraction);
  if (!steps) return "";
  return Array.from(
    { length: steps + 1 },
    (_, i) =>
      (i === 0 ? "M" : "L") +
      sample(points, (fraction * i) / steps)
        .map((n) => n.toFixed(2))
        .join(" "),
  ).join(" ");
}
function position(points: number[][], fraction: number) {
  const [x, y] = sample(points, fraction);
  return { left: x + "%", top: y + "%" };
}
const colors = ["#23684e", "#624888", "#285d85", "#86572c"];
export function routeColor(index: number) {
  return colors[index % colors.length]!;
}

function Trail({
  route,
  lane,
  index,
  color,
  selected,
  onSelect,
}: {
  route: KnowledgeNode;
  lane: number;
  index: WorldIndex;
  color: string;
  selected: KnowledgeKey;
  onSelect: (n: KnowledgeNode) => void;
}) {
  const stops = routeStops(index, route);
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(stops.length / 3)),
    activePage = Math.min(page, pages - 1);
  const visible = stops.slice(activePage * 3, activePage * 3 + 3);
  const points = terrain[lane]!,
    d = path(points);
  const { level } = growth(route.progress);
  const next = visible.find(
    (n) => n.kind === "milestone" && n.status !== "completed",
  );

  return (
    <>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="world-ink"
        aria-hidden="true"
      >
        <path
          d={d}
          fill="none"
          stroke="#58452d"
          strokeOpacity=".65"
          strokeWidth="8"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={d}
          fill="none"
          stroke="#f8e7bb"
          strokeWidth="5.5"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={path(points, (route.progress ?? 0) / 100)}
          fill="none"
          stroke={color}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {Array.from({ length: level * 2 }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={"world-plant growth-" + level}
          style={position(
            points,
            0.06 +
              (((i + 0.5) / (level * 2)) * 0.83 * (route.progress ?? 0)) / 100,
          )}
        />
      ))}
      {visible.map((n, i) => {
        const Icon =
          n.kind === "project"
            ? Flag
            : n.status === "completed"
              ? Check
              : MapPin;
        return (
          <button
            key={n.key + "-" + i}
            type="button"
            className="world-marker"
            data-kind={n.kind}
            data-picked={selected === n.key}
            data-done={n.status === "completed"}
            style={{
              ...position(points, 0.16 + ((i + 0.5) * 0.59) / visible.length),
              color,
            }}
            aria-label={n.title + "، " + percent(n)}
            title={n.title}
            onClick={() => onSelect(n)}
          >
            <span className="world-pin">
              <Icon
                size={19}
                fill={
                  n.kind === "project" && n.status === "completed"
                    ? "currentColor"
                    : "none"
                }
              />
            </span>
            {(selected === n.key || n.key === next?.key) && (
              <span className="world-label">{n.title}</span>
            )}
          </button>
        );
      })}
      {pages > 1 && (
        <button
          className={"world-page lane-" + lane}
          onClick={() => setPage((activePage + 1) % pages)}
          aria-label={"ایستگاه‌های بعدی " + route.title}
        >
          {route.title} · {fa.format(activePage + 1)} / {fa.format(pages)} ‹
        </button>
      )}
    </>
  );
}

export function Landscape({
  goal,
  routes,
  routeIndex,
  index,
  selected,
  onSelect,
}: {
  goal: KnowledgeNode;
  routes: KnowledgeNode[];
  routeIndex: number;
  index: WorldIndex;
  selected: KnowledgeKey;
  onSelect: (n: KnowledgeNode) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const firstLane = Math.floor(routeIndex / 2) * 2;
  const visible = routes.slice(firstLane, firstLane + 2);
  const directProjects = index.children(goal.key, "project");
  const stations = routes.flatMap((route) =>
    index.children(route.key, "milestone"),
  );
  const flags = new Set(
    [
      ...directProjects,
      ...stations.flatMap((station) => index.children(station.key, "project")),
    ].map((project) => project.key),
  );
  const horizon = index.neighbors(goal.key).find((n) => n.kind === "vision");
  const [flagPage, setFlagPage] = useState(0);
  const directFlag = directProjects[flagPage % (directProjects.length || 1)];
  return (
    <section className="world-frame" aria-label="سرزمین تعاملی هدف">
      <div
        className="world-pan"
        tabIndex={0}
        aria-label="نقشه، برای جابه‌جایی از پیمایش استفاده کنید"
      >
        <div
          className="world-art"
          style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}
        >
          <div className="world-mist" />
          <div className="world-heading">
            <Mountain size={19} />
            <div>
              <strong>{goal.title}</strong>
              <small>
                {fa.format(
                  stations.filter((station) => station.status === "completed")
                    .length,
                )}{" "}
                از {fa.format(stations.length)} ایستگاه تکمیل‌شده ·{" "}
                {fa.format(flags.size)} پرچم پروژه
              </small>
            </div>
          </div>
          {horizon && (
            <button className="world-horizon" onClick={() => onSelect(horizon)}>
              چشم‌انداز · {horizon.title}
            </button>
          )}
          {visible.map((r, lane) => (
            <Trail
              key={r.key}
              route={r}
              lane={lane}
              index={index}
              color={routeColor(routes.indexOf(r))}
              selected={selected}
              onSelect={onSelect}
            />
          ))}
          <button
            className="world-summit"
            aria-label={"قلهٔ " + goal.title + "، " + percent(goal)}
            onClick={() => onSelect(goal)}
          >
            <span>
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  fill="none"
                  stroke="#d8d2b6"
                  strokeWidth="3"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  fill="none"
                  stroke="#3e754c"
                  strokeWidth="3"
                  pathLength="100"
                  strokeDasharray={`${goal.progress ?? 0} 100`}
                  transform="rotate(-90 12 12)"
                />
              </svg>
              {percent(goal)}
            </span>
            <small>قلهٔ هدف</small>
          </button>
          {directFlag && (
            <div className="world-base">
              <button onClick={() => onSelect(directFlag)}>
                <Flag size={17} />
                {directFlag.title}
              </button>
              {directProjects.length > 1 && (
                <button
                  aria-label="پرچم بعدی هدف"
                  onClick={() => setFlagPage(flagPage + 1)}
                >
                  ‹
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="world-zoom">
        <button
          aria-label="بزرگ‌نمایی"
          disabled={zoom >= 2}
          onClick={() => setZoom(zoom + 0.5)}
        >
          ＋
        </button>
        <button aria-label="بازگشت به اندازهٔ اصلی" onClick={() => setZoom(1)}>
          {fa.format(zoom)}×
        </button>
        <button
          aria-label="کوچک‌نمایی"
          disabled={zoom <= 1}
          onClick={() => setZoom(zoom - 0.5)}
        >
          −
        </button>
      </div>
    </section>
  );
}
