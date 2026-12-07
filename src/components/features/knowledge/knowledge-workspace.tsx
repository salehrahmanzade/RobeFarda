"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  Flag,
  ListTree,
  MapPin,
  Mountain,
  Network,
  RefreshCw,
  Route,
  Sprout,
} from "lucide-react";
import { apiClient } from "@/shared/api/client";
import type {
  KnowledgeKey,
  KnowledgeNode,
  KnowledgeWorld,
} from "@/shared/contracts/knowledge";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DomainGraph } from "./domain-graph";
import { Landscape, routeColor } from "./landscape";
import { GoalOverview } from "./goal-overview";
import { NodeDetails } from "./node-details";
import {
  fa,
  growth,
  indexWorld,
  names,
  percent,
  routeStops,
} from "./world-model";
import "./world.css";
import "./journey.css";

const views = [
  { id: "world", label: "نمای سرزمین", Icon: Mountain },
  { id: "route", label: "نمای مسیر", Icon: ListTree },
  { id: "graph", label: "شبکهٔ دانش", Icon: Network },
] as const;

export function KnowledgeWorkspace({ initialGoal, initialNode, timeZone }: {
  initialGoal?: string; initialNode?: string; timeZone: string;
}) {
  const [world, setWorld] = useState<KnowledgeWorld | null>(null);
  const [error, setError] = useState(false);
  const revision = useRef<string | undefined>(undefined);
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(async (force = false) => {
    if (request.current && !force) return;
    request.current?.abort();
    const active = new AbortController();
    request.current = active;
    try {
      const updated = await apiClient.knowledge(revision.current, {
        signal: active.signal,
      });
      if (active.signal.aborted) return;
      if (updated) {
        revision.current = updated.revision;
        setWorld(updated);
      }
      setError(false);
    } catch {
      if (!active.signal.aborted) setError(true);
    } finally {
      if (request.current === active) request.current = null;
    }
  }, []);
  useEffect(() => {
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    void refresh();
    const timer = window.setInterval(visible, 30000);
    window.addEventListener("focus", visible);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", visible);
      document.removeEventListener("visibilitychange", visible);
      request.current?.abort();
      request.current = null;
    };
  }, [refresh]);
  return (
    <div className="hub">
      {error && (
        <p className="hub-panel" role="alert">
          دریافت آخرین وضعیت سرزمین ممکن نشد.{" "}
          <button onClick={() => refresh(true)}>تلاش دوباره</button>
        </p>
      )}
      {world ? (
        <WorldViews
          world={world}
          initialGoal={initialGoal}
          initialNode={initialNode}
          timeZone={timeZone}
          refresh={() => refresh(true)}
        />
      ) : (
        !error && <p role="status">در حال خواندن مسیرها و پیشرفت…</p>
      )}
    </div>
  );
}

function WorldViews({
  world,
  initialGoal,
  initialNode,
  timeZone,
  refresh,
}: {
  world: KnowledgeWorld;
  initialGoal?: string;
  initialNode?: string;
  timeZone: string;
  refresh: () => void;
}) {
  const index = useMemo(() => indexWorld(world), [world]);
  const goals = world.nodes.filter((n) => n.kind === "goal");
  const [goalKey, setGoal] = useState<KnowledgeKey | undefined>(
    initialGoal ? `goal:${initialGoal}` : undefined,
  );
  const goal =
    goals.find((n) => n.key === goalKey) ??
    goals.find((n) => !n.archived && n.status === "active") ??
    goals[0];
  const [view, setView] = useState<(typeof views)[number]["id"]>("world");
  const [routeKey, setRoute] = useState<KnowledgeKey>();
  const initialDetail = world.nodes.find((node) => node.key === initialNode);
  const [picked, setPicked] = useState<KnowledgeKey | undefined>(initialDetail?.key);
  const [sheet, setSheet] = useState(Boolean(initialDetail));
  const lastTrigger = useRef<HTMLElement | null>(null);
  const routes = goal ? index.children(goal.key, "roadmap") : [];
  const routeIndex = Math.max(
      0,
      routes.findIndex((n) => n.key === routeKey),
    ),
    route = routes[routeIndex];
  const detail = (picked && index.byKey.get(picked)) || goal;
  const terrainView = view === "world" && goal;
  const stations = routes.flatMap((roadmap) => index.children(roadmap.key, "milestone"));
  function inspect(node: KnowledgeNode, restoreFocusTo?: HTMLElement) {
    setPicked(node.key);
    if (view === "world" || window.matchMedia("(max-width: 1023px)").matches) {
      if (!sheet)
        lastTrigger.current = restoreFocusTo ??
          (document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null);
      setSheet(true);
    }
  }
  function selectGoal(key: KnowledgeKey) {
    setGoal(key);
    setPicked(key);
    setRoute(undefined);
  }
  const toolbar = (
      <header className="hub-toolbar">
        <div>
          {!terrainView && <h1>سرزمین من</h1>}
          <div className="hub-select">
            {goals.length > 0 && (
              <>
                <Mountain size={17} />
                <select
                  aria-label="انتخاب هدف"
                  value={goal?.key}
                  onChange={(e) => selectGoal(e.target.value as KnowledgeKey)}
                >
                  {goals.map((n) => (
                    <option key={n.key} value={n.key}>
                      {n.title}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>
        <div className="hub-tabs">
          {views.map(({ id, label, Icon }) => (
            <button
              key={id}
              aria-pressed={view === id}
              onClick={() => setView(id)}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
        <button
          className="hub-refresh"
          aria-label="تازه‌سازی سرزمین"
          title="تازه‌سازی"
          onClick={refresh}
        >
          <RefreshCw size={17} />
        </button>
      </header>
  );
  const viewSwitcher = (
    <div className="journey-view-switcher" role="group" aria-label="تغییر نمای سرزمین">
      {views.map(({ id, label, Icon }) => (
        <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>
          <Icon size={14} aria-hidden="true" />{label}
        </button>
      ))}
    </div>
  );
  return (
    <>
      {terrainView ? (
        <div className="journey-layout">
          <Landscape goal={goal} goals={goals} routes={routes} routeIndex={routeIndex}
            index={index} selected={picked} onSelect={inspect} selectGoal={selectGoal} timeZone={timeZone}
            stations={stations} refresh={refresh}
          />
          <GoalOverview key={goal.key} goal={goal} index={index} routes={routes} selectedRoute={route?.key}
            chooseRoute={(roadmap) => {
              setRoute(roadmap.key);
              setPicked(roadmap.key);
            }}
            inspect={inspect}
            viewSwitcher={viewSwitcher}
          />
        </div>
      ) : (
      <div className="hub-structured">
        {toolbar}
        <div className="hub-layout">
        <div className="hub-main">
          {view === "graph" ? (
            <DomainGraph
              key={goal?.key}
              world={world}
              index={index}
              initial={goal?.key}
              inspect={inspect}
            />
          ) : !goal ? (
            <div className="hub-empty">
              <Mountain size={36} />
              <h2>قلهٔ تو کجاست؟</h2>
              <p>یک هدف بساز تا مسیر و پروژه‌هایش در سرزمینت دیده شوند.</p>
              <Link className="hub-action" href="/goals">
                ساخت اولین هدف
              </Link>
            </div>
          ) : (
            <>
              {routes.length ? (
                <section className="hub-panel">
                  <h2>
                    <Route size={19} />
                    مسیرهای این هدف
                  </h2>
                  <div className="hub-route-cards">
                    {routes.map((r, i) => (
                      <button
                        key={r.key}
                        aria-pressed={route?.key === r.key}
                        onClick={() => {
                          setRoute(r.key);
                          inspect(r);
                        }}
                      >
                        <div>
                          <strong>{r.title}</strong>
                          <b>{percent(r)}</b>
                        </div>
                        <progress
                          value={r.progress ?? undefined}
                          max={100}
                          aria-label={r.title}
                          style={
                            {
                              "--progress-color": routeColor(i),
                            } as React.CSSProperties
                          }
                        />
                        <small>
                          <Sprout size={14} />
                          {growth(r.progress).label} ·{" "}
                          {fa.format(index.children(r.key, "milestone").length)}{" "}
                          ایستگاه
                        </small>
                      </button>
                    ))}
                  </div>
                </section>
              ) : (
                <p className="hub-panel">
                  برای این هدف هنوز مسیری ثبت نشده است.{" "}
                  <Link href="/goals">مدیریت مسیرها</Link>
                </p>
              )}
              {view === "route" && (
                <section className="hub-panel">
                  <h2>
                    <ListTree size={19} />
                    {route?.title ?? goal.title}
                  </h2>
                  {route && !routeStops(index, route).length && (
                    <p>این مسیر در انتظار اولین ایستگاه است.</p>
                  )}
                  <ol className="hub-list">
                    {(route ? routeStops(index, route) : []).map((n, i) => (
                      <li key={n.key + i}>
                        <button onClick={() => inspect(n)}>
                          {n.kind === "project" ? (
                            <Flag />
                          ) : n.status === "completed" ? (
                            <Check />
                          ) : (
                            <MapPin />
                          )}
                          <span>
                            <small>{names[n.kind]}</small>
                            {n.title}
                          </span>
                          <b>{percent(n)}</b>
                          <ChevronLeft size={16} />
                        </button>
                      </li>
                    ))}
                  </ol>
                  {index
                    .children(goal.key)
                    .filter((n) => n.kind !== "roadmap")
                    .map((n) => (
                      <button
                        className="hub-linked"
                        key={n.key}
                        onClick={() => inspect(n)}
                      >
                        {names[n.kind]} · {n.title}
                      </button>
                    ))}
                </section>
              )}
            </>
          )}
        </div>
        {detail && (
          <aside className="hub-aside">
            <NodeDetails
              key={detail.key}
              node={detail}
              index={index}
              inspect={inspect}
              refresh={refresh}
            />
          </aside>
        )}
        </div>
      </div>
      )}
      {detail && (
        <Dialog open={sheet} onOpenChange={setSheet}>
          <DialogContent
            className="hub-sheet"
            aria-describedby={undefined}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              lastTrigger.current?.focus();
            }}
          >
            <DialogTitle className="sr-only">{detail.title}</DialogTitle>
            <NodeDetails
              key={detail.key}
              node={detail}
              index={index}
              inspect={inspect}
              refresh={refresh}
            />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
