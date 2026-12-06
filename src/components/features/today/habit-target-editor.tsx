"use client";

import { useEffect, useState, type FormEvent } from "react";
import { apiClient, type ActivityRecord, type HabitTargetVersionRecord } from "@/components/lib/api-client";
import { Button, Input } from "@/components/ui";
import { isValidHabitRecordedValue, type HabitMeasurementDto } from "@/shared/contracts";
import { formatJalaliDate, toPersianDigits } from "@/shared/date-time";

const measurements = { boolean: "انجام یا عدم انجام", quantity: "تعداد یا مقدار", duration: "مدت" } as const;

function describeTarget(version: Pick<HabitTargetVersionRecord, "measurement" | "targetValue" | "unit">) {
  return version.measurement === "boolean" || version.targetValue === null
    ? measurements[version.measurement]
    : `${toPersianDigits(version.targetValue)} ${version.unit ?? ""}`.trim();
}

export function HabitTargetEditor({ activity, selectedDate, timezone, readOnly, onSaved }: {
  readonly activity: ActivityRecord;
  readonly selectedDate: string;
  readonly timezone: string;
  readonly readOnly: boolean;
  readonly onSaved: () => void;
}) {
  const [measurement, setMeasurement] = useState<HabitMeasurementDto>(activity.habitMeasurement ?? "boolean");
  const [value, setValue] = useState(activity.habitTargetValue?.toString() ?? "");
  const [unit, setUnit] = useState(activity.habitTargetUnit ?? "");
  const [history, setHistory] = useState<readonly HabitTargetVersionRecord[]>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  const [revision, setRevision] = useState(activity.serverRevision);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiClient.activities.habitTargets(activity.id, { signal: controller.signal }).then(
      (versions) => { if (!controller.signal.aborted) setHistory(versions); },
      () => { if (!controller.signal.aborted) setError("تاریخچهٔ هدف دریافت نشد."); },
    );
    return () => controller.abort();
  }, [activity.id, reload]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly || saving) return;
    setNotice("");
    setError("");
    const number = measurement === "boolean" ? null : Number(value);
    if (number !== null && (!value.trim() || number <= 0 || !isValidHabitRecordedValue(number) || !unit.trim())) {
      setError("مقدار مثبت با حداکثر سه رقم اعشار و واحد هدف را وارد کنید.");
      return;
    }
    setSaving(true);
    try {
      const saved = await apiClient.activities.update(activity.id, {
        habitMeasurement: measurement, habitTargetValue: number,
        habitTargetUnit: measurement === "boolean" ? null : unit.trim(),
        baseServerRevision: revision,
      });
      setRevision(saved.serverRevision);
      setReload((value) => value + 1);
      setNotice("هدف ذخیره شد.");
      onSaved();
    } catch {
      setError("هدف ذخیره نشد. برای دریافت وضعیت تازه، جزئیات عادت را دوباره باز کنید.");
    } finally {
      setSaving(false);
    }
  }

  const historicalTarget = history?.find((version) => version.effectiveFrom <= selectedDate &&
    (version.effectiveTo === null || selectedDate < version.effectiveTo));
  return <details className="space-y-3 rounded-xl border border-[var(--border-subtle)] p-3 text-sm">
    <summary className="cursor-pointer font-medium">هدف و تاریخچهٔ عادت</summary>
    {historicalTarget && <p className="text-xs text-[var(--text-secondary)]">
      هدف در {formatJalaliDate(selectedDate, timezone, { style: "medium" })} · {describeTarget(historicalTarget)}
    </p>}
    {!readOnly && <form onSubmit={save} className="space-y-2">
      <label className="grid gap-1">نوع اندازه‌گیری
        <select value={measurement} onChange={(event) => setMeasurement(event.target.value as HabitMeasurementDto)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
          {Object.entries(measurements).map(([mode, label]) => <option key={mode} value={mode}>{label}</option>)}
        </select>
      </label>
      {measurement !== "boolean" && <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1">مقدار هدف
          <Input required type="number" min={0.001} max={999999999.999} step={0.001} value={value} onChange={(event) => setValue(event.target.value)} />
        </label>
        <label className="grid gap-1">واحد
          <Input required maxLength={32} value={unit} onChange={(event) => setUnit(event.target.value)} />
        </label>
      </div>}
      <Button type="submit" size="sm" disabled={saving}>ذخیرهٔ هدف از امروز</Button>
    </form>}
    {error && <p role="alert" className="text-xs text-[var(--pill-clay-text)]">{error}</p>}
    {notice && <p role="status" className="text-xs">{notice}</p>}
    <ul className="space-y-1.5">
      {history?.map((version) => <li key={version.id} className="rounded-lg bg-[var(--bg-subtle)] p-2 text-xs">
        <p className="font-medium">{describeTarget(version)}</p>
        <p className="text-[var(--text-secondary)]">
          از {formatJalaliDate(version.effectiveFrom, timezone, { style: "medium" })}
          {version.effectiveTo ? ` تا پیش از ${formatJalaliDate(version.effectiveTo, timezone, { style: "medium" })}` : " · نسخهٔ جاری"}
        </p>
      </li>)}
    </ul>
  </details>;
}
