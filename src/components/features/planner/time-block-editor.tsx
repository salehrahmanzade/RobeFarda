"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PlannerTimeBlockRecord } from "@/shared/api/client";
import type { CreateTimeBlockInput } from "@/shared/contracts";
import { addDaysToIsoDate, formatLocalIsoDate, inputDir } from "@/shared/date-time";
import { blockInstant, jalaliDateInput, localTime, parseJalaliDateInput } from "./planner-helpers";

export type ActivityChoice = { readonly id: string; readonly title: string };

export type BlockEditorTarget = {
  readonly date: string;
  readonly block?: PlannerTimeBlockRecord;
  readonly activity?: ActivityChoice;
};

export function TimeBlockEditor({ target, timezone, choices, busy, onSave, onClose }: {
  readonly target: BlockEditorTarget;
  readonly timezone: string;
  readonly choices: readonly ActivityChoice[];
  readonly busy: boolean;
  readonly onSave: (data: CreateTimeBlockInput) => Promise<void>;
  readonly onClose: () => void;
}) {
  const { block, date, activity } = target;
  const zone = block?.timezone ?? timezone;
  const [title, setTitle] = useState(block?.title ?? "");
  const [activityId, setActivityId] = useState(block?.activityId ?? activity?.id ?? "");
  const [allDay, setAllDay] = useState(block?.isAllDay ?? false);
  const [start, setStart] = useState(jalaliDateInput(block ? formatLocalIsoDate(block.startsAt, zone) : date));
  const [end, setEnd] = useState(jalaliDateInput(block
    ? addDaysToIsoDate(formatLocalIsoDate(block.endsAt, zone), block.isAllDay ? -1 : 0)
    : date));
  const [from, setFrom] = useState(block && !block.isAllDay ? localTime(block.startsAt, zone) : "09:00");
  const [to, setTo] = useState(block && !block.isAllDay ? localTime(block.endsAt, zone) : "10:00");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const startDate = parseJalaliDateInput(start);
    const endDate = parseJalaliDateInput(end);
    if (!startDate || !endDate) return setError("هر دو تاریخ را به شکل ۱۴۰۵/۰۹/۱۵ وارد کنید.");
    if (!title.trim() && !activityId) return setError("عنوان وارد کنید یا یک فعالیت انتخاب کنید.");
    try {
      // Preserve the exact UTC instant of unchanged fields, including the later
      // occurrence of an ambiguous wall-clock time on a fall-back day.
      const resolve = (day: string, time: string, previous: string | undefined) => {
        if (previous && block?.isAllDay === allDay &&
          formatLocalIsoDate(previous, zone) === day && (allDay || localTime(previous, zone) === time)) {
          return new Date(previous);
        }
        return blockInstant(day, time, zone, allDay);
      };
      const startsAt = resolve(startDate, from, block?.startsAt);
      const endsAt = resolve(allDay ? addDaysToIsoDate(endDate, 1) : endDate, to, block?.endsAt);
      if (endsAt <= startsAt) return setError("پایان بازه باید بعد از شروع باشد.");
      setError("");
      await onSave({
        title: title.trim() || null, activityId: activityId || null,
        startsAt, endsAt, isAllDay: allDay, timezone: zone,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت بازه انجام نشد.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{block ? "ویرایش بازهٔ رزروشده" : "رزرو بازهٔ زمانی"}</h2>
        <span dir="ltr" className="text-xs text-[var(--text-secondary)]">{zone}</span>
      </div>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm">عنوان بازه
          <Input value={title} maxLength={200} dir={inputDir(title)} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm">فعالیت مرتبط
          <select className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2"
            value={activityId} onChange={(event) => setActivityId(event.target.value)}>
            <option value="">بازهٔ مستقل</option>
            {choices.map((choice) => <option key={choice.id} value={choice.id}>{choice.title}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={allDay} onChange={(event) => setAllDay(event.target.checked)} /> تمام‌روز
        </label>
        <label className="grid gap-1.5 text-sm">تاریخ شروع شمسی
          <Input required dir="ltr" inputMode="text" value={start} onChange={(event) => setStart(event.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm">{allDay ? "آخرین روز شمسی" : "تاریخ پایان شمسی"}
          <Input required dir="ltr" inputMode="text" value={end} onChange={(event) => setEnd(event.target.value)} />
        </label>
        {!allDay && <>
          <label className="grid gap-1.5 text-sm">ساعت شروع
            <Input required type="time" dir="ltr" value={from} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm">ساعت پایان
            <Input required type="time" dir="ltr" value={to} onChange={(event) => setTo(event.target.value)} />
          </label>
        </>}
      </fieldset>
      {error && <p role="alert" className="text-sm text-[var(--pill-clay-text)]">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>{busy ? "در حال ذخیره…" : "ذخیرهٔ بازه"}</Button>
        <Button variant="ghost" onClick={onClose} disabled={busy}>بستن</Button>
      </div>
    </form>
  );
}
