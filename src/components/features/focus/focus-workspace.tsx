"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Sprout, Square, Timer } from "lucide-react";
import { WorkspacePageHeader } from "@/components/layout/workspace-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient, ApiClientError, type ActivityRecord, type TimeEntriesRecord, type TimeEntryRecord } from "@/components/lib/api-client";
import { formatJalaliDate, inputDir, toPersianDigits } from "@/shared/date-time";

type EntryKind = TimeEntryRecord["entryKind"];
const kindLabels: Record<EntryKind, string> = { focus_session: "تمرکز", timer: "کرنومتر", manual: "ثبت دستی" };
const card = "space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5";

function durationText(seconds: number) {
  return toPersianDigits([
    Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60,
  ].map((value) => String(value).padStart(2, "0")).join(":"));
}

function errorMessage(error: unknown) {
  if (error instanceof ApiClientError && error.status === 409) return "جلسه در جای دیگری تغییر کرده یا تایمر دیگری فعال است. وضعیت تازه را بررسی کنید.";
  if (error instanceof ApiClientError && error.status === 422) return "این عملیات برای وضعیت فعلی جلسه معتبر نیست.";
  return "ثبت یا دریافت زمان انجام نشد. دوباره تلاش کنید.";
}

export function FocusWorkspace({ timezone, initialActivityId }: {
  readonly timezone: string;
  readonly initialActivityId?: string;
}) {
  const [data, setData] = useState<TimeEntriesRecord>();
  const [activities, setActivities] = useState<readonly ActivityRecord[]>([]);
  const [activitiesError, setActivitiesError] = useState("");
  const [activityId, setActivityId] = useState(initialActivityId ?? "");
  const [historyActivity, setHistoryActivity] = useState(initialActivityId ?? "");
  const [kind, setKind] = useState<EntryKind>("focus_session");
  const [minutes, setMinutes] = useState("25");
  const [manualMinutes, setManualMinutes] = useState("15");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [before, setBefore] = useState<readonly string[]>([]);
  const [clockElapsed, setClockElapsed] = useState(0);
  const [receivedAt, setReceivedAt] = useState(0);
  const [deleteId, setDeleteId] = useState<string>();
  const [deleted, setDeleted] = useState<TimeEntryRecord>();
  const [edit, setEdit] = useState<{ entry: TimeEntryRecord; note: string; seconds: string }>();
  const pendingStart = useRef<{ signature: string; id: string }>(null);
  const mutationInFlight = useRef(false);
  const cursor = before.at(-1);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([
      apiClient.activities.list({ limit: 200 }, options),
      initialActivityId ? apiClient.activities.get(initialActivityId, options).catch(() => null) : null,
    ]).then(([list, selected]) => {
      if (controller.signal.aborted) return;
      setActivities(selected && !list.some((activity) => activity.id === selected.id) ? [selected, ...list] : list);
      setActivitiesError("");
    }, () => { if (!controller.signal.aborted) setActivitiesError("فهرست فعالیت‌ها دریافت نشد."); });
    return () => controller.abort();
  }, [initialActivityId, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    apiClient.timeEntries.list({ activityId: historyActivity || undefined, before: cursor }, { signal: controller.signal }).then(
      (result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setReceivedAt(performance.now());
        setClockElapsed(0);
        setHistoryError("");
      },
      (err) => { if (!controller.signal.aborted) setHistoryError(errorMessage(err)); },
    );
    return () => controller.abort();
  }, [historyActivity, cursor, refresh]);

  useEffect(() => {
    const onFocus = () => setRefresh((value) => value + 1);
    const onVisibility = () => { if (document.visibilityState === "visible") onFocus(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!data?.active) return;
    const timer = window.setInterval(() => setClockElapsed(performance.now() - receivedAt), 250);
    return () => window.clearInterval(timer);
  }, [data?.active, receivedAt]);

  async function mutate(action: () => Promise<unknown>) {
    if (mutationInFlight.current) return;
    mutationInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setRefresh((value) => value + 1);
      mutationInFlight.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activityId) return;
    const signature = JSON.stringify([activityId, kind, minutes, manualMinutes, note]);
    const id = pendingStart.current?.signature === signature ? pendingStart.current.id : crypto.randomUUID();
    pendingStart.current = { signature, id };
    void mutate(async () => {
      await apiClient.timeEntries.create(kind === "focus_session"
        ? { entryKind: kind, id, activityId, targetDurationSeconds: Number(minutes) * 60 }
        : kind === "manual"
          ? { entryKind: kind, id, activityId, durationSeconds: Number(manualMinutes) * 60, note: note.trim() || null }
          : { entryKind: kind, id, activityId });
      pendingStart.current = null;
      setNote("");
      setBefore([]);
    });
  }

  const active = data?.active;
  const elapsed = active?.startedAt && data
    ? Math.max(0, Math.floor((Date.parse(data.serverTime) - Date.parse(active.startedAt) + clockElapsed) / 1000))
    : 0;
  const target = active?.targetDurationSeconds ?? null;
  const selected = activities.find((activity) => activity.id === activityId);

  return <div className="mx-auto grid max-w-5xl gap-4 pb-6">
    <WorkspacePageHeader title="تمرکز و زمان واقعی" />
    <section className={card} aria-label="تایمر">
      {active ? <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-sm text-[var(--text-secondary)]">{kindLabels[active.entryKind]}</p>
            <h2 className="mt-1 break-words text-lg font-semibold">{active.activityTitle}</h2></div>
          {target !== null && <Sprout aria-hidden="true" size={36} className="text-[var(--accent-sprout)]" />}
        </div>
        <p dir="ltr" className="text-center text-5xl font-semibold tabular-nums" aria-label={target === null ? "زمان سپری‌شده" : "زمان باقی‌مانده"}>
          {durationText(target === null ? elapsed : Math.max(0, target - elapsed))}
        </p>
        {target !== null && <>
          <progress aria-label="پیشرفت جلسهٔ تمرکز" className="block w-full accent-[var(--accent-sprout)]" max={target} value={Math.min(elapsed, target)} />
          <p className="text-sm text-[var(--text-secondary)]">زمان واقعی <bdi dir="ltr">{durationText(elapsed)}</bdi> · هدف {toPersianDigits(target / 60)} دقیقه</p>
          {elapsed >= target && <p role="status" className="text-sm font-medium">به هدف جلسه رسیدی. برای ثبت زمان واقعی، جلسه را پایان بده.</p>}
        </>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void mutate(() =>
            apiClient.timeEntries.action(active.id, { action: "stop", baseServerRevision: active.serverRevision }))}>
            <Square size={16} aria-hidden="true" /> پایان و ثبت جلسه
          </Button>
          {target !== null && <Button variant="outline" disabled={busy} onClick={() => void mutate(() =>
            apiClient.timeEntries.action(active.id, { action: "distraction", baseServerRevision: active.serverRevision }))}>
            ثبت حواس‌پرتی ({toPersianDigits(active.distractionCount)})
          </Button>}
        </div>
      </> : <form onSubmit={submit} className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Timer size={21} aria-hidden="true" /> ثبت زمان</h2>
        <div role="group" aria-label="شیوهٔ ثبت" className="flex flex-wrap gap-2">
          {(["focus_session", "timer", "manual"] as const).map((mode) => <Button key={mode} size="sm"
            variant={kind === mode ? "default" : "outline"} aria-pressed={kind === mode} disabled={busy}
            onClick={() => setKind(mode)}>{kindLabels[mode]}</Button>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm">فعالیت
            <select required className="h-10 min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2"
              value={activityId} onChange={(event) => setActivityId(event.target.value)}>
              <option value="">انتخاب فعالیت</option>
              {activities.map((activity) => <option key={activity.id} value={activity.id}>{activity.title}</option>)}
            </select>
          </label>
          {kind !== "timer" && <label className="grid gap-1.5 text-sm">{kind === "manual" ? "زمان صرف‌شده (دقیقه)" : "هدف تمرکز (دقیقه)"}
            <Input required type="number" min={1} max={kind === "focus_session" ? 240 : 35791394}
              value={kind === "manual" ? manualMinutes : minutes} onChange={(event) =>
                kind === "manual" ? setManualMinutes(event.target.value) : setMinutes(event.target.value)} />
          </label>}
        </div>
        {kind === "manual" && <label className="grid gap-1.5 text-sm">یادداشت
          <Input maxLength={2000} dir={inputDir(note)} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>}
        {activitiesError && <p role="alert" className="text-sm text-[var(--pill-clay-text)]">{activitiesError}</p>}
        <Button type="submit" disabled={busy || !data || !selected || (kind !== "manual" && selected.completionState === "cancelled")}>
          {kind === "manual" ? "ذخیرهٔ زمان" : "شروع جلسه"}
        </Button>
      </form>}
      {error && <p role="alert" className="text-sm text-[var(--pill-clay-text)]">{error}</p>}
    </section>

    <section className={card} aria-label="تاریخچه">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">زمان ثبت‌شده {data && <bdi dir="ltr" className="ms-2 tabular-nums">{durationText(data.totalSeconds)}</bdi>}</h2>
        <label className="flex items-center gap-2 text-sm">فعالیت
          <select className="max-w-52 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2"
            value={historyActivity} onChange={(event) => { setHistoryActivity(event.target.value); setBefore([]); }}>
            <option value="">همهٔ فعالیت‌ها</option>
            {activities.map((activity) => <option value={activity.id} key={activity.id}>{activity.title}</option>)}
          </select>
        </label>
      </div>
      {historyError && <div className="flex flex-wrap items-center gap-2">
        <p role="alert" className="text-sm text-[var(--pill-clay-text)]">{historyError}</p>
        <Button size="sm" variant="outline" onClick={() => setRefresh((value) => value + 1)}>تلاش دوباره</Button>
      </div>}
      {!data && !historyError && <p role="status">در حال دریافت تاریخچه…</p>}
      {data?.entries.length === 0 && <p className="text-sm text-[var(--text-secondary)]">هنوز زمانی ثبت نشده است.</p>}
      <ul className="divide-y divide-[var(--border-subtle)]">
        {data?.entries.map((entry) => <li key={entry.id} className="py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold">{entry.activityTitle}</p>
              <p className="text-xs text-[var(--text-secondary)]">
                {kindLabels[entry.entryKind]} · {formatJalaliDate(entry.endedAt ?? entry.createdAt, timezone, { style: "medium" })}
                {entry.focusStatus === "completed" ? " · هدف محقق شد" : entry.focusStatus === "abandoned" ? " · پایان پیش از هدف" : ""}
              </p>
              {entry.note && <p className="break-words text-sm">{entry.note}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <bdi dir="ltr" className="tabular-nums">{durationText(entry.durationSeconds)}</bdi>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() =>
                setEdit({ entry, note: entry.note ?? "", seconds: String(entry.durationSeconds) })}>ویرایش</Button>
              <Button size="sm" variant="danger" disabled={busy} onClick={() => {
                if (deleteId !== entry.id) return setDeleteId(entry.id);
                void mutate(async () => {
                  setDeleted(await apiClient.timeEntries.softDelete(entry.id, { baseServerRevision: entry.serverRevision }));
                  setDeleteId(undefined);
                  if (edit?.entry.id === entry.id) setEdit(undefined);
                });
              }}>{deleteId === entry.id ? "تأیید حذف" : "حذف"}</Button>
              {deleteId === entry.id && <Button size="sm" variant="ghost" onClick={() => setDeleteId(undefined)}>انصراف</Button>}
            </div>
          </div>
          {edit?.entry.id === entry.id && <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => {
            event.preventDefault();
            void mutate(async () => {
              await apiClient.timeEntries.action(entry.id, {
                action: "edit", baseServerRevision: edit.entry.serverRevision, note: edit.note.trim() || null,
                ...(entry.entryKind === "manual" ? { durationSeconds: Number(edit.seconds) } : {}),
              });
              setEdit(undefined);
            });
          }}>
            {entry.entryKind === "manual" && <label className="grid gap-1 text-sm">زمان (ثانیه)
              <Input required type="number" min={1} max={2147483647} value={edit.seconds} onChange={(event) => setEdit({ ...edit, seconds: event.target.value })} />
            </label>}
            <label className="grid gap-1 text-sm">یادداشت
              <Input maxLength={2000} value={edit.note} onChange={(event) => setEdit({ ...edit, note: event.target.value })} />
            </label>
            <Button size="sm" type="submit" disabled={busy}>ذخیره</Button>
            <Button size="sm" variant="ghost" onClick={() => setEdit(undefined)}>انصراف</Button>
          </form>}
        </li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        {before.length > 0 && <Button variant="outline" size="sm" onClick={() => setBefore(before.slice(0, -1))}>صفحهٔ قبل</Button>}
        {data?.nextBefore && <Button variant="outline" size="sm" onClick={() => {
          if (data.nextBefore) setBefore([...before, data.nextBefore]);
        }}>صفحهٔ بعد</Button>}
        {deleted && <Button variant="outline" size="sm" disabled={busy} onClick={() => void mutate(async () => {
          await apiClient.timeEntries.restore(deleted.id, { baseServerRevision: deleted.serverRevision });
          setDeleted(undefined);
        })}>بازیابی آخرین ثبت حذف‌شده</Button>}
      </div>
    </section>
  </div>;
}
