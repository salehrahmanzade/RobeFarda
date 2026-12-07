import { Flag, Leaf, Sprout, Star, Trophy } from "lucide-react";
import type { KnowledgeNode } from "@/shared/contracts/knowledge";
import { formatJalaliDate, getLocalDateParts, gregorianToJdn } from "@/shared/date-time";
import { fa, growth, percent } from "./world-model";

export function JourneyMetrics({ goal, stations, timeZone, open, metricsId, summaryId, toggle }: {
  goal: KnowledgeNode;
  stations: KnowledgeNode[];
  timeZone: string;
  open: boolean;
  metricsId: string;
  summaryId: string;
  toggle: () => void;
}) {
  const completed = stations.filter((station) => station.status === "completed").length;
  const daysRemaining = goal.targetAt ? localDay(goal.targetAt, timeZone) - localDay(new Date(), timeZone) : null;
  return (
    <div className="journey-metrics">
      <button className="journey-ring" type="button" aria-expanded={open}
        aria-controls={`${metricsId} ${summaryId}`}
        aria-label={`آمار پیشرفت هدف، ${percent(goal)}`} onClick={toggle}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="51" />
          <circle cx="60" cy="60" r="51" pathLength="100" transform="rotate(-90 60 60)"
            strokeDasharray={`${goal.progress ?? 0} 100`} />
        </svg>
        <strong>{percent(goal)}</strong>
      </button>
      <div id={metricsId} className="journey-metric-details" inert={!open} aria-hidden={!open}>
        <div className="journey-metric">
          <Star size={23} className="journey-gold" />
          <div>
            <strong title={goal.targetAt ? formatJalaliDate(goal.targetAt, timeZone) : undefined}>{daysRemaining === null ? "—" : fa.format(Math.abs(daysRemaining))}</strong>
            <small>{daysRemaining !== null && daysRemaining < 0 ? "روز از موعد گذشته" : "روز تا موعد نهایی"}</small>
          </div>
        </div>
        <div className="journey-metric">
          <Flag size={23} className="journey-green" />
          <div><strong>{fa.format(completed)} از {fa.format(stations.length)}</strong><small>ایستگاه تکمیل‌شده</small></div>
        </div>
      </div>
    </div>
  );
}

function localDay(instant: Date | string, timeZone: string) {
  const { year, month, day } = getLocalDateParts(instant, timeZone);
  return gregorianToJdn(year, month, day);
}

export function JourneySummary({ goal, stations }: { goal: KnowledgeNode; stations: KnowledgeNode[] }) {
  const completed = stations.filter((station) => station.status === "completed").length;
  const samples = stations.filter((station) => station.progress !== null).map((station) => station.progress!);
  const points = samples.map((value, index) => ({
    x: 10 + 220 * index / Math.max(1, samples.length - 1),
    y: 73 - .6 * value,
  }));
  const line = points.map(({ x, y }) => `${x} ${y}`).join(" ");
  return (
    <footer className="journey-summary">
      <section className="journey-feedback">
        <Leaf className="journey-green" size={25} aria-hidden="true" />
        <div>
          <h2>{goal.status === "completed" ? "آفرین!" : growth(goal.progress).label}</h2>
          <p>{goal.status === "completed" ? "به مقصد رسیدی." : goal.progress === null || goal.progress === 0 ? "هر قدم از همین‌جا شروع می‌شود." : "یک قدم دیگر به هدفت نزدیک‌تر شدی."}</p>
        </div>
      </section>
      <div className="journey-summary-sheet">
        <section className="journey-count">
          <h2><Trophy className="journey-gold" size={23} />خلاصهٔ پیشرفت</h2>
          <p>{fa.format(completed)} از {fa.format(stations.length)} ایستگاه تکمیل شده است</p>
        </section>
        <section className="journey-growth">
          <Sprout size={41} className="journey-green" aria-hidden="true" />
          <div><h2>رشد مسیر شما</h2><strong>{percent(goal)}</strong></div>
          {!!points.length && <svg viewBox="0 0 240 82" role="img" aria-label="پیشرفت ایستگاه‌ها به ترتیب مسیر">
            <path d="M10 74H230" className="journey-spark-baseline" />
            {points.length > 1 && <polygon points={`10 74 ${line} 230 74`} />}
            <polyline points={line} />
            {points.map(({ x, y }, index) => <circle key={index} cx={x} cy={y} r="3" />)}
          </svg>}
        </section>
      </div>
    </footer>
  );
}
