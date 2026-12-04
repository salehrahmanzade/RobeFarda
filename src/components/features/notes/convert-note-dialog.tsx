"use client";

import * as React from "react";
import { ArrowUpRight, Sun } from "lucide-react";
import type { NoteRecord } from "@/components/lib/api-client";
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui";
import type { ActivityTypeDto } from "@/shared/contracts";
import { inputDir } from "@/shared/date-time";
import { derivePreviewTitle } from "./notes-helpers";

export interface ConvertNoteDialogProps {
  readonly note: NoteRecord | null;
  readonly todayIso: string | null;
  readonly isSubmitting: boolean;
  readonly onClose: () => void;
  readonly onConfirm: (params: {
    readonly note: NoteRecord;
    readonly type: ActivityTypeDto;
    readonly title: string;
    readonly addToToday: boolean;
    readonly priority: number;
  }) => Promise<void>;
}

interface ConvertFormBodyProps {
  readonly note: NoteRecord;
  readonly todayIso: string | null;
  readonly isSubmitting: boolean;
  readonly onClose: () => void;
  readonly onConfirm: ConvertNoteDialogProps["onConfirm"];
}

function ConvertFormBody({
  note,
  todayIso,
  isSubmitting,
  onClose,
  onConfirm,
}: ConvertFormBodyProps) {
  const [title, setTitle] = React.useState(() => derivePreviewTitle(note));
  const [type, setType] = React.useState<ActivityTypeDto>("todo");
  const [addToToday, setAddToToday] = React.useState(true);
  const [priority, setPriority] = React.useState<number>(0);

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    const trimmed = title.trim();
    if (trimmed.length === 0 || isSubmitting) return;
    await onConfirm({
      note,
      type,
      title: trimmed,
      addToToday,
      priority,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <div className="space-y-1.5">
        <label
          htmlFor="convert-activity-title"
          className="block text-xs font-medium text-[var(--text-secondary)]"
        >
          عنوان فعالیت جدید
        </label>
        <Input
          id="convert-activity-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          dir={inputDir(title, "fa")}
          maxLength={240}
          disabled={isSubmitting}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            نوع فعالیت
          </label>
          <Select
            value={type}
            disabled={isSubmitting}
            onValueChange={(value) => setType(value as ActivityTypeDto)}
          >
            <SelectTrigger aria-label="نوع فعالیت مقصد">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todo">اقدام سریع (Todo)</SelectItem>
              <SelectItem value="task">کار زمان‌دار (Task)</SelectItem>
              <SelectItem value="habit">عادت (Habit)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            اولویت
          </label>
          <Select
            value={String(priority)}
            disabled={isSubmitting}
            onValueChange={(value) => setPriority(Number(value))}
          >
            <SelectTrigger aria-label="اولویت فعالیت جدید">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">عادی</SelectItem>
              <SelectItem value="1">متوسط</SelectItem>
              <SelectItem value="2">بالا</SelectItem>
              <SelectItem value="3">فوری</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {todayIso !== null ? (
        <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
          <Checkbox
            checked={addToToday}
            disabled={isSubmitting}
            onCheckedChange={(checked) => setAddToToday(checked === true)}
          />
          <Sun
            className="h-4 w-4 text-[var(--accent-sprout)]"
            aria-hidden="true"
          />
          <span className="text-xs font-medium text-[var(--text-primary)]">
            افزودن خودکار به برنامه «امروز من»
          </span>
        </label>
      ) : null}

      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          disabled={isSubmitting}
          onClick={onClose}
        >
          <span>انصراف</span>
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting || title.trim().length === 0}
        >
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          <span>{isSubmitting ? "در حال تبدیل..." : "ایجاد فعالیت"}</span>
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ConvertNoteDialog({
  note,
  todayIso,
  isSubmitting,
  onClose,
  onConfirm,
}: ConvertNoteDialogProps) {
  return (
    <Dialog
      open={note !== null}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) {
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>تبدیل یادداشت به فعالیت</DialogTitle>
          <DialogDescription>
            یادداشت اصلی بدون حذف شدن باقی می‌ماند و شناسه فعالیت جدید به آن
            متصل می‌شود.
          </DialogDescription>
        </DialogHeader>

        {note ? (
          <ConvertFormBody
            key={note.id}
            note={note}
            todayIso={todayIso}
            isSubmitting={isSubmitting}
            onClose={onClose}
            onConfirm={onConfirm}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
