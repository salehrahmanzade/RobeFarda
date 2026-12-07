import Link from "next/link";
import { apiClient } from "@/shared/api/client";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Flag, Link2, Sprout } from "lucide-react";
import type { KnowledgeNode } from "@/shared/contracts/knowledge";
import {
  fa,
  growth,
  modes,
  names,
  percent,
  states,
  type WorldIndex,
} from "./world-model";

export function NodeDetails({
  node,
  index,
  inspect,
  refresh,
}: {
  node: KnowledgeNode;
  index: WorldIndex;
  inspect: (n: KnowledgeNode) => void;
  refresh: () => void;
}) {
  const related = index.neighbors(node.key);
  const [slide, setSlide] = useState(0);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  async function complete() {
    if (saving) return;
    setSaving(true);
    try {
      await apiClient.activities.update(node.key.slice("activity:".length), {
        completionState: "completed",
        baseServerRevision: node.revision,
      });
      setFeedback("فعالیت تکمیل شد.");
    } catch {
      setFeedback(
        "تکمیل فعالیت ثبت نشد. آخرین وضعیت را بررسی کن و دوباره تلاش کن.",
      );
    } finally {
      await refresh();
      setSaving(false);
    }
  }
  const pos = slide % (related.length || 1),
    card = related[pos];
  const next = index
    .children(node.key, "activity")
    .find((n) => !n.archived && n.status === "open");
  return (
    <div className="hub-details">
      <div className="hub-cover">
        <span>{names[node.kind]}</span>
      </div>
      <div className="hub-detail-body">
        <h2>{node.title}</h2>
        {(node.status || node.archived) && (
          <p className="hub-status">
            {[node.status && states[node.status], node.archived && "آرشیوشده"]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        {node.kind === "goal" && node.description && node.description !== node.detail && (
          <p className="hub-description">{node.description}</p>
        )}
        {node.detail && <p className="hub-description">{node.detail}</p>}
        {node.progress !== null && (
          <div className="hub-stat">
            <div>
              <Sprout size={18} />
              {growth(node.progress).label}
              <strong>{percent(node)}</strong>
            </div>
            <progress
              value={node.progress}
              max={100}
              aria-label="پیشرفت ثبت‌شده"
            />
            <small>روش محاسبه · {modes[node.mode ?? ""]}</small>
          </div>
        )}
        {node.issue && (
          <p role="status">
            {node.issue === "INVALID_WEIGHT_SUM"
              ? "برای محاسبهٔ پیشرفت، وزن‌های مسیر را بررسی کن."
              : "برای محاسبهٔ پیشرفت، رابطهٔ دوری را اصلاح کن."}
          </p>
        )}
        {card && (
          <section aria-label="کارت‌های مرتبط">
            <h3>
              <Link2 size={16} />
              ارتباط‌ها{" "}
              <small>
                {fa.format(pos + 1)} از {fa.format(related.length)}
              </small>
            </h3>
            <div className="hub-slide" key={card.key}>
              <button onClick={() => inspect(card)}>
                <small>{names[card.kind]}</small>
                <strong>{card.title}</strong>
              </button>
              {related.length > 1 && (
                <div className="hub-slide-nav">
                  <button
                    aria-label="رابطهٔ قبلی"
                    onClick={() =>
                      setSlide((pos + related.length - 1) % related.length)
                    }
                  >
                    <ArrowRight size={16} />
                  </button>
                  <button
                    aria-label="رابطهٔ بعدی"
                    onClick={() => setSlide(pos + 1)}
                  >
                    <ArrowLeft size={16} />
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
        {next && (
          <section>
            <h3>
              <Flag size={16} />
              قدم بعدی
            </h3>
            <button className="hub-next" onClick={() => inspect(next)}>
              {next.title} ‹
            </button>
          </section>
        )}
        {node.kind === "activity" &&
          !node.archived &&
          node.status === "open" && (
            <Link
              className="hub-action"
              href={"/focus?activityId=" + node.key.slice("activity:".length)}
            >
              تمرکز روی این فعالیت
            </Link>
          )}
        {node.kind === "activity" &&
          !node.archived &&
          node.status === "open" &&
          (node.activityType === "task" || node.activityType === "todo") && (
            <button className="hub-action" disabled={saving} onClick={complete}>
              {saving ? "در حال ثبت…" : "تکمیل فعالیت"}
            </button>
          )}
        {feedback && <p role="status">{feedback}</p>}
      </div>
    </div>
  );
}
