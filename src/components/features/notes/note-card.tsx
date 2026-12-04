"use client";

import * as React from "react";
import {
  ArchiveRestore,
  ArrowUpRight,
  CheckCircle2,
  Pin,
  RotateCcw,
} from "lucide-react";
import type { NoteRecord } from "@/components/lib/api-client";
import { Badge, Button } from "@/components/ui";
import { cn } from "@/shared/utils/cn";
import {
  NOTE_KIND_META,
  formatNoteUpdatedAt,
  resolveNoteSwatch,
} from "./notes-helpers";

export interface NoteCardProps {
  readonly note: NoteRecord;
  readonly isSelected: boolean;
  readonly isBusy: boolean;
  readonly onSelect: (note: NoteRecord) => void;
  readonly onTogglePin: (note: NoteRecord) => void;
  readonly onOpenConvertDialog: (note: NoteRecord) => void;
  readonly onUnarchive: (note: NoteRecord) => void;
  readonly onRestore: (note: NoteRecord) => void;
}

export function NoteCard({
  note,
  isSelected,
  isBusy,
  onSelect,
  onTogglePin,
  onOpenConvertDialog,
  onUnarchive,
  onRestore,
}: NoteCardProps) {
  const kindMeta = NOTE_KIND_META[note.noteKind];
  const swatch = resolveNoteSwatch(note.color);
  const isArchived = note.archivedAt !== null;
  const isDeleted = note.deletedAt !== null;
  const isReadOnlyLifecycle = isArchived || isDeleted;
  const isConverted = note.convertedActivityId !== null;

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onSelect(note)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(note);
        }
      }}
      aria-pressed={isSelected}
      className={cn(
        "forest-transition flex cursor-pointer flex-col justify-between gap-3 rounded-[20px] border p-4 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]",
        swatch.cardBgClass,
        isSelected
          ? "border-[var(--accent-sprout)] ring-2 ring-[var(--accent-sprout)]/20"
          : `${swatch.borderAccentClass} hover:-translate-y-0.5 hover:border-[var(--accent-sprout)]/60`,
        isReadOnlyLifecycle && "opacity-85",
      )}
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={kindMeta.badgeVariant}>{kindMeta.label}</Badge>
            {isConverted ? (
              <Badge
                variant="forest"
                title={`شناسه فعالیت: ${note.convertedActivityId ?? ""}`}
              >
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>تبدیل‌شده به فعالیت</span>
              </Badge>
            ) : null}
            {isDeleted ? <Badge variant="clay">حذف‌شده</Badge> : null}
            {!isDeleted && isArchived ? (
              <Badge variant="sand">آرشیوشده</Badge>
            ) : null}
          </div>

          {!isReadOnlyLifecycle ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={(event) => {
                event.stopPropagation();
                onTogglePin(note);
              }}
              aria-label={note.isPinned ? "برداشتن سنجاق" : "سنجاق کردن"}
              title={note.isPinned ? "برداشتن سنجاق" : "سنجاق کردن"}
              className={cn(
                "forest-transition flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]",
                note.isPinned
                  ? "bg-[var(--pill-sand-bg)] text-[var(--pill-sand-text)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
              )}
            >
              <Pin
                className={cn("h-3.5 w-3.5", note.isPinned && "fill-current")}
                aria-hidden="true"
              />
            </button>
          ) : null}
        </div>

        {note.title ? (
          <h3 className="line-clamp-2 text-sm font-bold leading-snug text-[var(--text-primary)]">
            {note.title}
          </h3>
        ) : null}

        {note.content.trim().length > 0 ? (
          <p className="line-clamp-4 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
            {note.content}
          </p>
        ) : (
          <p className="text-xs italic text-[var(--text-muted)]">
            بدون متن اضافی
          </p>
        )}
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)]/70 pt-2.5"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
          {formatNoteUpdatedAt(note.updatedAt)}
        </span>

        {isDeleted ? (
          <Button
            variant="moss"
            size="sm"
            disabled={isBusy}
            onClick={() => onRestore(note)}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>بازیابی</span>
          </Button>
        ) : isArchived ? (
          <Button
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => onUnarchive(note)}
          >
            <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
            <span>خروج از آرشیو</span>
          </Button>
        ) : !isConverted ? (
          <Button
            variant="moss"
            size="sm"
            disabled={isBusy}
            onClick={() => onOpenConvertDialog(note)}
          >
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تبدیل به فعالیت</span>
          </Button>
        ) : null}
      </div>
    </article>
  );
}
