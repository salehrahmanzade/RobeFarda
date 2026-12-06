"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Clock3, Plus, Repeat } from "lucide-react";
import { WorkspacePageHeader } from "@/components/layout/workspace-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient, ApiClientError, type PlannerRecord, type PlannerTimeBlockRecord, type TimeBlockRecord } from "@/shared/api/client";
import type { CreateTimeBlockInput } from "@/shared/contracts";
import { addDaysToIsoDate, formatJalaliDate, formatLocalIsoDate, toPersianDigits } from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import {
  jalaliDateInput, localTime, parseJalaliDateInput, placeTimelineEntries, timelineEntries,
  type PlannerDay, type TimelineEntry,
} from "./planner-helpers";
import { TimeBlockEditor, type ActivityChoice, type BlockEditorTarget } from "./time-block-editor";

type OpenEditor = (target: BlockEditorTarget) => void;
const HOUR_MS = 60 * 60_000;
const timeLabel = (instant: string | Date, zone: string) => toPersianDigits(localTime(instant, zone));
const blockTitle = (block: PlannerTimeBlockRecord) => block.title ?? block.activityTitle ?? "بازهٔ رزروشده";

function plannerError(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.code === "REVISION_CONFLICT") return "این بازه تغییر کرده است. نمای برنامه را تازه کنید و دوباره تلاش کنید.";
    if (error.code === "INVALID_TIME_RANGE") return "بازهٔ زمانی معتبر نیست.";
    if (error.status === 401) return "برای ادامه دوباره وارد حساب کاربری شوید.";
    if (error.status === 404) return "بازه یا فعالیت مرتبط دیگر در دسترس نیست.";
  }
  return "ارتباط با برنامه‌ریز برقرار نشد. دوباره تلاش کنید.";
}

function ActivityItems({ items, date, onOpen }: {
  readonly items: PlannerDay["myDay"];
  readonly date: string;
  readonly onOpen: OpenEditor;
}) {
  return <ul className="space-y-1">
    {items.map((activity) => <li key={activity.id}>
      <button type="button" onClick={() => onOpen({ date, activity })}
        className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-start text-xs hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-[var(--accent-sprout)]">
        {activity.recurringGroupId && <Repeat size={12} aria-label="نوبت تکرارشونده" />}
        <bdi className={cn("min-w-0 break-words", activity.completionState === "completed" && "line-through")}>{activity.title}</bdi>
      </button>
    </li>)}
  </ul>;
}

function DaySummary({ day, onOpen }: { readonly day: PlannerDay; readonly onOpen: OpenEditor }) {
  const allDayBlocks = day.blocks.filter((block) => block.isAllDay && block.state === "planned");
  return <div className="space-y-2 px-2 pb-2 text-sm">
    <details open className="rounded-lg bg-[var(--bg-subtle)]/70 p-1.5">
      <summary className="cursor-pointer px-1 text-xs text-[var(--text-secondary)]">تمام‌روز</summary>
      {allDayBlocks.length === 0 && day.allDayActivities.length === 0 &&
        <p className="px-1 pt-1 text-xs text-[var(--text-muted)]">خالی</p>}
      <ActivityItems items={day.allDayActivities} date={day.date} onOpen={onOpen} />
      {allDayBlocks.map((block) => <button type="button" key={block.id} onClick={() => onOpen({ date: day.date, block })}
        className="mb-1 block w-full break-words rounded-lg bg-[var(--tint-moss)] px-2 py-1.5 text-start text-xs text-[var(--text-primary)] hover:opacity-80">
        {blockTitle(block)}
      </button>)}
    </details>
    {day.deadlines.length > 0 && <details className="rounded-lg border border-[var(--border-subtle)] p-1.5">
      <summary className="cursor-pointer px-1 text-xs">مهلت‌ها · {toPersianDigits(day.deadlines.length)}</summary>
      <ActivityItems items={day.deadlines} date={day.date} onOpen={onOpen} />
    </details>}
    {day.myDay.length > 0 && <details className="rounded-lg border border-[var(--border-subtle)] p-1.5">
      <summary className="cursor-pointer px-1 text-xs">روز من · {toPersianDigits(day.myDay.length)}</summary>
      <ActivityItems items={day.myDay} date={day.date} onOpen={onOpen} />
    </details>}
  </div>;
}

function TimelineItem({ entry, date, zone, onOpen, style }: {
  readonly entry: TimelineEntry;
  readonly date: string;
  readonly zone: string;
  readonly onOpen: OpenEditor;
  readonly style?: React.CSSProperties;
}) {
  const block = entry.kind === "block" ? entry.block : null;
  const activity = entry.kind === "activity" ? entry.activity : null;
  const label = block ? blockTitle(block) : activity?.title;
  const time = block ? `${timeLabel(new Date(entry.start), zone)} – ${timeLabel(new Date(entry.end), zone)}` :
    timeLabel(new Date(entry.start), zone);
  return <button
    type="button"
    title={`${label} · ${time}`}
    style={style}
    onClick={() => onOpen(block ? { date, block } : { date, activity: activity ?? undefined })}
    className={cn(
      "min-w-0 overflow-hidden rounded-lg border p-1.5 text-start text-xs text-[var(--text-primary)] hover:brightness-95 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-[var(--accent-sprout)]",
      style && "absolute",
      block ? "border-[var(--border-subtle)] bg-[var(--tint-moss)]" : "border-dashed border-[var(--accent-sprout)] bg-[var(--bg-surface)]",
    )}>
    <span className="flex items-center gap-1">
      {activity?.recurringGroupId && <Repeat className="shrink-0" size={11} aria-label="نوبت تکرارشونده" />}
      <bdi className={cn("truncate font-medium", activity?.completionState === "completed" && "line-through")}>{label}</bdi>
    </span>
    <span className="block truncate tabular-nums text-[var(--text-secondary)]">
      {block ? "رزرو" : "فعالیت"} <bdi>{time}</bdi>
    </span>
  </button>;
}

function DayTimeline({ day, zone, onOpen, now, firstHour, hours, week }: {
  readonly day: PlannerDay; readonly zone: string; readonly onOpen: OpenEditor; readonly now: number;
  readonly firstHour: number; readonly hours: number; readonly week: boolean;
}) {
  const entries = timelineEntries(day);
  const dayStart = Date.parse(day.startsAt);
  const dayEnd = Date.parse(day.endsAt);
  const startHour = dayStart + firstHour * HOUR_MS;
  const pixel = (time: number) => (time - startHour) * 64 / HOUR_MS;
  const placed = placeTimelineEntries(entries);
  const lanes = Math.max(1, ...placed.map((item) => item.lane + 1));
  const crowded = week && lanes > 2;
  const entryKey = (entry: TimelineEntry) => entry.kind === "block" ? entry.block.id : entry.activity.id;
  return <>
    <div className={cn("space-y-1.5 px-3 pb-3", !crowded && "xl:hidden")}>
      {entries.length === 0 && <p className="text-xs text-[var(--text-muted)]">زمان‌بندی ندارد.</p>}
      {entries.map((entry) => <div key={entryKey(entry)} className="grid">
        <TimelineItem entry={entry} date={day.date} zone={zone} onOpen={onOpen} />
      </div>)}
    </div>
    {!crowded && <div className="hidden xl:block">
      <div className="relative border-t border-[var(--border-subtle)]" style={{ height: hours * 64 }}>
        {Array.from({ length: hours }, (_, hour) => {
          const tick = startHour + hour * HOUR_MS;
          if (tick >= dayEnd) return null;
          return <div key={tick} className="absolute inset-x-0 border-t border-[var(--border-subtle)] px-1 text-[10px] tabular-nums text-[var(--text-muted)]"
            style={{ top: hour * 64 }} aria-hidden="true">{timeLabel(new Date(tick), zone)}</div>;
        })}
        {placed.map(({ entry, lane }) => <TimelineItem key={entryKey(entry)} entry={entry} date={day.date} zone={zone} onOpen={onOpen} style={{
          top: pixel(entry.start) + 14,
          height: Math.max(32, pixel(entry.end) - pixel(entry.start) - 14),
          insetInlineStart: `calc(${lane * 100 / lanes}% + 2px)`,
          inlineSize: `calc(${100 / lanes}% - 4px)`,
        }} />)}
        {now >= startHour && now < startHour + hours * HOUR_MS && now < dayEnd &&
          <span aria-label="زمان فعلی" className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-[var(--accent-sun)]" style={{ top: pixel(now) }} />}
      </div>
    </div>}
  </>;
}

export function PlannerWorkspace({ initialDate, timezone }: { readonly initialDate: string; readonly timezone: string }) {
  const [date, setDate] = useState(initialDate);
  const [view, setView] = useState<"day" | "week">("week");
  const [dateInput, setDateInput] = useState(jalaliDateInput(initialDate));
  const [queueCursors, setQueueCursors] = useState<readonly string[]>([]);
  const [refresh, setRefresh] = useState(0);
  const [load, setLoad] = useState<{ key: string; data?: PlannerRecord; error?: string }>();
  const [editor, setEditor] = useState<BlockEditorTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [mutationError, setMutationError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState<TimeBlockRecord | null>(null);
  const [now, setNow] = useState(0);
  const queueAfter = queueCursors.at(-1);
  const loadKey = `${date}/${view}/${queueAfter ?? ""}/${refresh}`;
  const result = load?.key === loadKey ? load : undefined;
  const data = result?.data;

  useEffect(() => {
    const controller = new AbortController();
    apiClient.planner.get({ date, view, queueAfter }, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setLoad({ key: loadKey, data }); },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoad({ key: loadKey, error: plannerError(error) });
      },
    );
    return () => controller.abort();
  }, [date, view, queueAfter, loadKey]);

  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 30_000);
    window.addEventListener("focus", update);
    update();
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);

  function changeDate(value: string) {
    setDate(value);
    setDateInput(jalaliDateInput(value));
    setMutationError("");
  }

  function jumpToDate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = parseJalaliDateInput(dateInput);
    if (value) changeDate(value);
    else setMutationError("تاریخ شمسی را به شکل ۱۴۰۵/۰۹/۱۵ وارد کنید.");
  }

  const openEditor: OpenEditor = (target) => {
    if (busy) return;
    setMutationError("");
    setDeleting(false);
    setEditor(target);
    requestAnimationFrame(() => {
      const form = document.getElementById("planner-editor");
      form?.focus({ preventScroll: true });
      form?.scrollIntoView({ block: "nearest" });
    });
  };

  async function mutate(action: () => Promise<unknown>, message: string) {
    if (busy) return;
    setBusy(true);
    setMutationError("");
    setNotice("");
    try {
      await action();
      setEditor(null);
      setDeleting(false);
      setNotice(message);
      setRefresh((value) => value + 1);
    } catch (error) {
      setMutationError(plannerError(error));
    } finally {
      setBusy(false);
    }
  }

  const choices = new Map<string, ActivityChoice>();
  for (const activity of data?.queue ?? []) choices.set(activity.id, activity);
  for (const day of data?.days ?? []) {
    for (const activity of [...day.allDayActivities, ...day.timedActivities, ...day.deadlines, ...day.myDay]) {
      choices.set(activity.id, activity);
    }
  }
  if (editor?.activity) choices.set(editor.activity.id, editor.activity);
  if (editor?.block?.activityId && !choices.has(editor.block.activityId)) {
    choices.set(editor.block.activityId, { id: editor.block.activityId, title: editor.block.activityTitle ?? "فعالیت مرتبط" });
  }
  const cancelled = new Map(data?.days.flatMap((day) => day.blocks)
    .filter((block) => block.state === "cancelled").map((block) => [block.id, block]));
  const editingBlock = editor?.block;
  const today = now ? formatLocalIsoDate(new Date(now), timezone) : initialDate;
  const dateStep = view === "day" ? 1 : 7;
  const dates = data?.days ?? [];
  let firstHour = 8;
  let lastHour = 20;
  for (const day of dates) {
    const dayStart = Date.parse(day.startsAt);
    for (const entry of timelineEntries(day)) {
      firstHour = Math.min(firstHour, Math.floor((entry.start - dayStart) / HOUR_MS));
      lastHour = Math.max(lastHour, Math.ceil((entry.end - dayStart) / HOUR_MS));
    }
    if (day.date === today && now) {
      const currentHour = Math.floor((now - dayStart) / HOUR_MS);
      firstHour = Math.min(firstHour, currentHour);
      lastHour = Math.max(lastHour, currentHour + 1);
    }
  }

  return <div className="space-y-4 pb-6">
    <WorkspacePageHeader title="برنامه‌ریز" actions={<Button onClick={() => openEditor({ date })} disabled={busy}>
      <Plus size={16} aria-hidden="true" /> بازهٔ جدید
    </Button>} />
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button variant="ghost" size="icon" aria-label={view === "day" ? "روز قبل" : "هفتهٔ قبل"}
          onClick={() => changeDate(addDaysToIsoDate(date, -dateStep))}><ChevronRight size={18} /></Button>
        <Button variant="outline" size="sm" onClick={() => changeDate(today)}>امروز</Button>
        <Button variant="ghost" size="icon" aria-label={view === "day" ? "روز بعد" : "هفتهٔ بعد"}
          onClick={() => changeDate(addDaysToIsoDate(date, dateStep))}><ChevronLeft size={18} /></Button>
        <span className="px-1 text-sm font-medium tabular-nums">
          {dates.length === 7 ? `${formatJalaliDate(dates[0]!.date, timezone, { style: "medium" })} تا ${formatJalaliDate(dates[6]!.date, timezone, { style: "medium" })}` : formatJalaliDate(date, timezone, { style: "medium" })}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div aria-label="نمای برنامه‌ریز" role="group" className="flex gap-1">
          <Button size="sm" variant={view === "day" ? "default" : "ghost"} aria-pressed={view === "day"} onClick={() => setView("day")}>روز</Button>
          <Button size="sm" variant={view === "week" ? "default" : "ghost"} aria-pressed={view === "week"} onClick={() => setView("week")}>هفته</Button>
        </div>
        <form onSubmit={jumpToDate} className="flex gap-1.5">
          <Input aria-label="رفتن به تاریخ شمسی" dir="ltr" className="h-9 w-32 text-center tabular-nums"
            value={dateInput} onChange={(event) => setDateInput(event.target.value)} />
          <Button type="submit" size="sm" variant="outline">برو</Button>
        </form>
      </div>
    </div>

    <div id="planner-editor" tabIndex={-1} aria-label="ویرایشگر بازهٔ زمانی" className="space-y-2">
      {editor && <TimeBlockEditor key={editor.block?.id ?? `${editor.date}/${editor.activity?.id ?? ""}`}
        target={editor} timezone={timezone} choices={[...choices.values()]} busy={busy}
        onClose={() => { setEditor(null); setDeleting(false); setMutationError(""); }}
        onSave={(input: CreateTimeBlockInput) => mutate(
          () => editingBlock
            ? apiClient.timeBlocks.update(editingBlock.id, { ...input, baseServerRevision: editingBlock.serverRevision })
            : apiClient.timeBlocks.create(input),
          "بازه ذخیره شد.",
        )} />}
      {editingBlock && <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" disabled={busy} onClick={() => void mutate(
          () => apiClient.timeBlocks.update(editingBlock.id, {
            state: editingBlock.state === "planned" ? "cancelled" : "planned",
            baseServerRevision: editingBlock.serverRevision,
          }),
          editingBlock.state === "planned" ? "رزرو لغو شد." : "رزرو دوباره فعال شد.",
        )}>{editingBlock.state === "planned" ? "لغو رزرو" : "فعال‌سازی رزرو"}</Button>
        {deleting && <span className="text-xs">بازه حذف شود؟</span>}
        <Button variant="danger" size="sm" disabled={busy} onClick={() => {
          if (!deleting) return setDeleting(true);
          void mutate(async () => {
            setDeleted(await apiClient.timeBlocks.softDelete(editingBlock.id, { baseServerRevision: editingBlock.serverRevision }));
          }, "بازه حذف شد.");
        }}>{deleting ? "تأیید حذف" : "حذف"}</Button>
        {deleting && <Button variant="ghost" size="sm" onClick={() => setDeleting(false)}>انصراف</Button>}
      </div>}
      {mutationError && <div className="flex flex-wrap items-center gap-2">
        <p role="alert" className="text-sm text-[var(--pill-clay-text)]">{mutationError}</p>
        {editor && <Button size="sm" variant="outline" onClick={() => {
          setEditor(null);
          setMutationError("");
          setRefresh((value) => value + 1);
        }}>دریافت نسخهٔ تازه</Button>}
      </div>}
      {notice && <p role="status" className="text-sm text-[var(--text-secondary)]">{notice}</p>}
      {deleted && <Button size="sm" variant="outline" disabled={busy} onClick={() => void mutate(async () => {
        await apiClient.timeBlocks.restore(deleted.id, { baseServerRevision: deleted.serverRevision });
        setDeleted(null);
      }, "بازه بازیابی شد.")}>بازیابی آخرین بازهٔ حذف‌شده</Button>}
    </div>

    {!result && <p role="status" className="p-4 text-sm text-[var(--text-secondary)]">در حال دریافت برنامه…</p>}
    {result?.error && <div role="alert" className="flex items-center gap-2 p-4 text-sm">
      {result.error}
      <Button variant="outline" size="sm" onClick={() => setRefresh((value) => value + 1)}>تلاش دوباره</Button>
    </div>}
    {data && <>
      <div className={cn("grid gap-2", view === "week" && "xl:grid-cols-7 xl:gap-y-0")}>
        {dates.map((day) => <section key={day.date}
          className={cn("min-w-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]",
            view === "week" && "xl:row-span-3 xl:grid xl:grid-rows-subgrid")}>
          <header className={cn("flex items-center justify-between gap-1 rounded-t-2xl px-2 py-2",
            day.date === today && "bg-[var(--tint-moss)]")}>
            <button type="button" className="break-words text-start text-xs font-semibold hover:underline" onClick={() => {
              changeDate(day.date);
              setView("day");
            }} aria-current={day.date === today ? "date" : undefined}>
              {formatJalaliDate(day.date, timezone, { style: "long", includeYear: false })}
            </button>
            <Button size="icon-sm" variant="ghost" aria-label="افزودن بازه برای این روز" disabled={busy} onClick={() => openEditor({ date: day.date })}>
              <Plus size={15} aria-hidden="true" />
            </Button>
          </header>
          <DaySummary day={day} onOpen={openEditor} />
          <div><DayTimeline day={day} zone={data.timezone} onOpen={openEditor} now={now}
            firstHour={firstHour} hours={lastHour - firstHour} week={view === "week"} /></div>
        </section>)}
      </div>
      {cancelled.size > 0 && <details className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <summary className="cursor-pointer text-sm font-medium">رزروهای لغوشده · {toPersianDigits(cancelled.size)}</summary>
        {[...cancelled.values()].map((block) => <Button key={block.id} variant="ghost" size="sm"
          onClick={() => openEditor({ date, block })}>{blockTitle(block)}</Button>)}
      </details>}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Clock3 size={16} aria-hidden="true" /> کارهای بدون زمان‌بندی</h2>
        {data.queue.length ? <ActivityItems items={data.queue} date={date} onOpen={openEditor} /> :
          <p className="text-sm text-[var(--text-muted)]">کاری در این فهرست نیست.</p>}
        {(queueAfter || data.nextQueueAfter) && <div className="mt-2 flex gap-2">
          <Button size="sm" variant="outline" disabled={!queueAfter} onClick={() => setQueueCursors((previous) => previous.slice(0, -1))}>صفحهٔ قبل</Button>
          <Button size="sm" variant="outline" disabled={!data.nextQueueAfter}
            onClick={() => { if (data.nextQueueAfter) setQueueCursors([...queueCursors, data.nextQueueAfter]); }}>صفحهٔ بعد</Button>
        </div>}
      </section>
    </>}
  </div>;
}
