"use client";

import { useId, useRef, useState } from "react";
import { Check, Flag, GraduationCap, MapPin, Minus, Plus, RefreshCw, Target } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import type { KnowledgeKey, KnowledgeNode } from "@/shared/contracts/knowledge";
import { formatJalaliDate } from "@/shared/date-time";
import { JourneyMetrics, JourneySummary } from "./journey-summary";
import { placeRouteMarkers } from "./route-markers";
import { fa, growth, percent, routeStops, type WorldIndex } from "./world-model";

const lanes = [
  {
    path: "M16 62 C22 59 23 59 29 57 S35 54 40 51 S47 47 52 46 S60 42 65 36 S74 34 70 31",
    plants: [[20, 60], [28, 61], [38, 50], [51, 48], [59, 39], [65, 38]],
    label: [36, 27],
  },
  {
    path: "M20 87 C26 91 34 93 43 88 S51 82 64 77 S71 76 76 72 S88 65 83 62",
    plants: [[25, 87], [34, 90], [43, 86], [59, 79], [66, 76], [81, 69]],
    label: [85, 55],
  },
];
const colors = ["#248753", "#6745a6", "#28699a", "#966331"];
const lights = ["#a1e065", "#d5a2ff", "#91dfff", "#ffd081"];
export const routeColor = (index: number) => colors[index % colors.length]!;
const position = ([x, y]: readonly number[]) => ({ left: x + "%", top: y + "%" });
type Inspect = (node: KnowledgeNode, restoreFocusTo?: HTMLElement) => void;

function Trail({
  route, lane, order, index, timeZone, selected, onSelect,
}: {
  route: KnowledgeNode;
  lane: number;
  order: number;
  index: WorldIndex;
  timeZone: string;
  selected?: KnowledgeKey;
  onSelect: Inspect;
}) {
  const stops = routeStops(index, route);
  const markers = placeRouteMarkers(stops, lane);
  const geometry = lanes[lane]!;
  const color = routeColor(order);
  const light = lights[order % lights.length];
  const level = growth(route.progress).level;
  const journeyStyle = { "--flag-color": color, "--flag-light": light } as React.CSSProperties;

  return (
    <>
      <svg className="world-ink" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={journeyStyle}>
        {route.progress !== null && <path d={geometry.path} pathLength="100"
          strokeDasharray={`${route.progress} 100`} vectorEffect="non-scaling-stroke" />}
      </svg>
      {geometry.plants.slice(0, level * 2).map((anchor, index) => (
        <span key={index} className={`journey-plant growth-${level}`} style={position(anchor)} aria-hidden="true" />
      ))}
      <button className="journey-route" type="button" data-lane={lane} style={{ ...position(geometry.label), ...journeyStyle }}
        onClick={() => onSelect(route)}>
        <GraduationCap size={23} />
        <span><strong>{route.title}</strong><span className="journey-route-score">{percent(route)}
          <progress max={100} value={route.progress ?? undefined} aria-label={route.title} />
        </span></span>
      </button>
      {markers.map(({ x, y, items }, stopIndex) => {
        const markerStyle = { ...position([x, y]), ...journeyStyle };
        if (items.length > 1) {
          return <MarkerGroup key={`${x}:${y}`} route={route} nodes={items} style={markerStyle} onSelect={onSelect} />;
        }
        const node = items[0]!;
        const done = node.status === "completed";
        const Icon = done ? Check : node.kind === "project" ? Flag : MapPin;
        const betweenLabels = markers.length > 3 && ![0, Math.floor(markers.length / 2), markers.length - 1].includes(stopIndex);
        const belowRouteCard = lane === 1 && markers.length > 1 && stopIndex === markers.length - 1;
        return (
          <button key={node.key + stopIndex} className="journey-marker" type="button"
            aria-label={node.title + "، " + percent(node)}
            aria-pressed={selected === node.key} data-done={done} data-kind={node.kind}
            data-dense={markers.length > 6}
            data-compact={betweenLabels || belowRouteCard}
            style={markerStyle} onClick={() => onSelect(node)}>
            <span className="journey-pedestal" aria-hidden="true" />
            <span className="journey-pole" aria-hidden="true"><span className="journey-cloth"><Icon size={18} /></span></span>
            <span className="journey-bubble" dir="rtl">
              <span className="journey-symbol"><Icon size={18} /></span>
              <span><strong>{node.title}</strong>
                <small>{node.targetAt ? formatJalaliDate(node.targetAt, timeZone, { style: "medium" }) : percent(node)}</small>
              </span>
            </span>
          </button>
        );
      })}
    </>
  );
}

function MarkerGroup({ route, nodes, style, onSelect }: {
  route: KnowledgeNode;
  nodes: KnowledgeNode[];
  style: React.CSSProperties;
  onSelect: Inspect;
}) {
  const [open, setOpen] = useState(false);
  const choosing = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button ref={trigger} className="journey-marker journey-marker-group" type="button" style={style}
          aria-label={`${fa.format(nodes.length)} نشانگر در ${route.title}`}>
          <span className="journey-pedestal" aria-hidden="true" />
          <span className="journey-group-count" aria-hidden="true">{fa.format(nodes.length)}</span>
        </button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} onCloseAutoFocus={(event) => {
        if (choosing.current) event.preventDefault();
        choosing.current = false;
      }}>
        <DialogTitle>{route.title}</DialogTitle>
        <ul className="hub-list">
          {nodes.map((node, index) => <li key={node.key + index}>
            <button type="button" onClick={() => {
              choosing.current = true;
              setOpen(false);
              onSelect(node, trigger.current ?? undefined);
            }}>
              {node.kind === "project" ? <Flag size={17} /> : <MapPin size={17} />}
              <span>{node.title}</span><b>{percent(node)}</b>
            </button>
          </li>)}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

export function Landscape({
  goal, goals, routes, routeIndex, index, selected, onSelect, selectGoal, timeZone, stations, refresh,
}: {
  goal: KnowledgeNode;
  goals: KnowledgeNode[];
  routes: KnowledgeNode[];
  routeIndex: number;
  index: WorldIndex;
  selected?: KnowledgeKey;
  onSelect: Inspect;
  selectGoal: (key: KnowledgeKey) => void;
  timeZone: string;
  stations: KnowledgeNode[];
  refresh: () => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [showStats, setShowStats] = useState(false);
  const metricsId = useId();
  const summaryId = useId();
  const pan = useRef<HTMLDivElement>(null);
  const firstLane = Math.floor(routeIndex / 2) * 2;
  const visible = routes.slice(firstLane, firstLane + 2);
  const plants = index.neighbors(goal.key).find((node) => node.kind === "vision");

  function changeZoom(next: number) {
    setZoom(next);
    if (next === 1) pan.current?.scrollTo({ left: 0, top: 0 });
  }

  return (
    <section className="world-frame" aria-label="سرزمین تعاملی هدف">
      <div className="journey-heading">
        <h1>
          {goals.length > 1 ? (
            <Select dir="rtl" value={goal.key} onValueChange={(key) => selectGoal(key as KnowledgeKey)}>
              <SelectTrigger className="journey-goal-trigger" aria-label={`انتخاب هدف، ${goal.title}`}>
                <Target size={25} aria-hidden="true" /><span>{goal.title}</span>
              </SelectTrigger>
              <SelectContent align="start" className="journey-goal-options">
                {goals.map((option) => <SelectItem key={option.key} value={option.key}>{option.title}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : <><Target size={25} />{goal.title}</>}
        </h1>
        {goal.description && <p>{goal.description}</p>}
      </div>
      <div className="journey-scene" data-stats-open={showStats}>
        <div ref={pan} className="world-pan" data-zoomed={zoom > 1} tabIndex={0} aria-label="نقشه؛ در نمای بزرگ برای جابه‌جایی پیمایش کنید">
          <div className="world-art" style={{ "--world-zoom": zoom } as React.CSSProperties}>
            <div className="world-mist" />
            {visible.map((route, lane) => <Trail key={route.key} route={route} lane={lane}
              order={firstLane + lane} index={index} timeZone={timeZone} selected={selected} onSelect={onSelect} />)}
            <button className="journey-summit" data-done={goal.status === "completed"} type="button"
              aria-label={`قلهٔ ${goal.title}، ${percent(goal)}`} onClick={() => onSelect(goal)}>
              <span className="journey-pedestal" aria-hidden="true" />
              <span className="journey-pole" aria-hidden="true"><span className="journey-cloth"><Flag size={17} /></span></span>
            </button>
          </div>
        </div>
        <JourneyMetrics goal={goal} stations={stations} timeZone={timeZone} open={showStats}
          metricsId={metricsId} summaryId={summaryId} toggle={() => setShowStats(!showStats)} />
        <div id={summaryId} className="journey-summary-overlay" inert={!showStats} aria-hidden={!showStats}>
          <JourneySummary goal={goal} stations={stations} />
        </div>
        <div className="journey-tools">
          {plants && <button className="journey-vision-link" onClick={() => onSelect(plants)}>{plants.title}</button>}
          <div className="journey-zoom" aria-label="بزرگ‌نمایی سرزمین">
            <button aria-label="بزرگ‌نمایی" disabled={zoom >= 2} onClick={() => changeZoom(zoom + .5)}><Plus size={17} /></button>
            <button aria-label="بازگشت به اندازهٔ اصلی" onClick={() => changeZoom(1)}>{fa.format(zoom)}×</button>
            <button aria-label="کوچک‌نمایی" disabled={zoom <= 1} onClick={() => changeZoom(zoom - .5)}><Minus size={17} /></button>
            <button aria-label="تازه‌سازی سرزمین" onClick={refresh}><RefreshCw size={15} /></button>
          </div>
        </div>
      </div>
    </section>
  );
}
