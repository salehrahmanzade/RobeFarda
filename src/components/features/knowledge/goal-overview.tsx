import Link from "next/link";
import { ArrowLeft, Lightbulb, NotebookPen, Pencil, Route, Tag } from "lucide-react";
import { useState } from "react";
import type { KnowledgeNode } from "@/shared/contracts/knowledge";
import { routeColor } from "./landscape";
import { percent, states, type WorldIndex } from "./world-model";

export function GoalOverview({
  goal, index, routes, selectedRoute, chooseRoute, inspect, viewSwitcher,
}: {
  goal: KnowledgeNode;
  index: WorldIndex;
  routes: KnowledgeNode[];
  selectedRoute?: string;
  chooseRoute: (node: KnowledgeNode) => void;
  inspect: (node: KnowledgeNode) => void;
  viewSwitcher: React.ReactNode;
}) {
  const [tab, setTab] = useState<"detail" | "about">("detail");
  const [projectIndex, setProjectIndex] = useState(0);
  const neighbors = index.neighbors(goal.key);
  const categories = neighbors.filter((node) => ["area", "vision"].includes(node.kind));
  const projects = Array.from(new Map([
    ...index.children(goal.key, "project"),
    ...routes.flatMap((route) => index.children(route.key, "milestone")
      .flatMap((station) => index.children(station.key, "project"))),
  ].map((project) => [project.key, project])).values());
  const project = projects[projectIndex % (projects.length || 1)];
  const editUrl = "/goals?goalId=" + goal.key.slice(5);
  const narrative = tab === "about" ? goal.description ?? goal.detail : goal.detail;

  return (
    <aside className="goal-overview" aria-label="جزئیات هدف">
      <div className="goal-overview-cover">
        <Link href={editUrl} aria-label="ویرایش هدف"><Pencil size={16} /></Link>
        {viewSwitcher}
      </div>
      <div className="goal-overview-body">
        <div className="goal-overview-meta">
          {goal.status && <p className="goal-overview-status"><i />{goal.archived ? "هدف آرشیوشده" : "هدف " + (states[goal.status] ?? goal.status)}</p>}
          <div className="goal-overview-tabs" aria-label="اطلاعات هدف">
            <button type="button" aria-pressed={tab === "detail"} onClick={() => setTab("detail")}>جزئیات</button>
            <button type="button" aria-pressed={tab === "about"} onClick={() => setTab("about")}>درباره</button>
          </div>
        </div>
        <section className="goal-overview-section">
          <div className="goal-overview-section-heading">
            <h2><Lightbulb className="goal-overview-light" size={18} />{tab === "about" ? "دربارهٔ هدف" : "چرا این هدف؟"}</h2>
            {narrative && <button type="button" className="goal-overview-text-action" onClick={() => inspect(goal)}>بیشتر</button>}
          </div>
          <p className="goal-overview-narrative">{narrative || "برای این هدف هنوز توضیحی ثبت نشده است."}</p>
        </section>
        {routes.length > 0 && <section className="goal-overview-section">
          <h2><Route size={19} />مسیرهای موازی</h2>
          <div className="goal-overview-routes">{routes.map((route, index) =>
            <button key={route.key} type="button" aria-pressed={selectedRoute === route.key} onClick={() => chooseRoute(route)}
              style={{ "--progress-color": routeColor(index) } as React.CSSProperties}>
              <span><i />{route.title}<b>{percent(route)}</b></span>
              <progress max={100} value={route.progress ?? 0} aria-label={route.title} />
            </button>
          )}</div>
        </section>}
        {categories.length > 0 && <details className="goal-overview-section goal-overview-categories">
          <summary><Tag size={16} />حوزه‌ها و چشم‌اندازها</summary>
          <div className="goal-overview-tags">{categories.map((node) =>
            <button type="button" key={node.key} onClick={() => inspect(node)}>{node.title}</button>
          )}</div>
        </details>}
        {project && <section className="goal-overview-section" aria-label="پروژه‌های مرتبط">
          <div className="goal-overview-project">
            <button type="button" key={project.key} onClick={() => inspect(project)}>
              <NotebookPen size={22} className="goal-overview-project-icon" />
              <span className="goal-overview-project-copy"><strong>{project.title}</strong><span>
                <progress max={100} value={project.progress ?? undefined} aria-label={project.title} /><b>{percent(project)}</b>
              </span></span>
            </button>
            {projects.length > 1 && <button type="button" aria-label="پروژهٔ مرتبط بعدی" onClick={() => setProjectIndex(projectIndex + 1)}><ArrowLeft size={17} /></button>}
          </div>
        </section>}
      </div>
    </aside>
  );
}
