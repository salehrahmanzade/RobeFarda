"use client";

import * as React from "react";
import { Check, Pin, Plus } from "lucide-react";
import { Button, Input, Textarea } from "@/components/ui";
import type { NoteKindDto } from "@/shared/contracts";
import { inputDir } from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import {
  NOTE_COLOR_SWATCHES,
  NOTE_KIND_META,
  resolveNoteSwatch,
} from "./notes-helpers";

export interface NotesQuickCaptureProps {
  readonly defaultKind: NoteKindDto;
  readonly isSubmitting: boolean;
  readonly onCreate: (input: {
    readonly title: string | null;
    readonly content: string;
    readonly noteKind: NoteKindDto;
    readonly color: string | null;
    readonly isPinned: boolean;
  }) => Promise<boolean>;
}

const NOTE_KINDS: readonly NoteKindDto[] = ["inbox", "note", "idea", "journal"];

export function NotesQuickCapture({
  defaultKind,
  isSubmitting,
  onCreate,
}: NotesQuickCaptureProps) {
  const [expanded, setExpanded] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [selectedKind, setSelectedKind] = React.useState<NoteKindDto | null>(
    null,
  );
  const [color, setColor] = React.useState<string | null>(null);
  const [isPinned, setIsPinned] = React.useState(false);

  const noteKind = selectedKind ?? defaultKind;
  const swatch = resolveNoteSwatch(color);
  const hasContent = title.trim().length > 0 || content.trim().length > 0;

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    if (!hasContent || isSubmitting) return;

    const ok = await onCreate({
      title: title.trim().length > 0 ? title.trim() : null,
      content,
      noteKind,
      color,
      isPinned,
    });

    if (ok) {
      setTitle("");
      setContent("");
      setSelectedKind(null);
      setColor(null);
      setIsPinned(false);
      setExpanded(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        "forest-transition rounded-[20px] border p-4",
        swatch.cardBgClass,
        swatch.borderAccentClass,
      )}
    >
      <div className="space-y-3">
        {expanded ? (
          <div className="flex items-center gap-2">
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              dir={inputDir(title, "fa")}
              placeholder="عنوان یادداشت (اختیاری)..."
              aria-label="عنوان یادداشت"
              maxLength={240}
              disabled={isSubmitting}
              className="border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 font-semibold"
            />
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setIsPinned((prev) => !prev)}
              aria-label={isPinned ? "برداشتن سنجاق" : "سنجاق کردن یادداشت"}
              title={isPinned ? "برداشتن سنجاق" : "سنجاق کردن یادداشت"}
              className={cn(
                "forest-transition flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[14px] border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]",
                isPinned
                  ? "border-[var(--accent-sun)] bg-[var(--pill-sand-bg)] text-[var(--pill-sand-text)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              <Pin
                className={cn("h-4 w-4", isPinned && "fill-current")}
                aria-hidden="true"
              />
            </button>
          </div>
        ) : null}

        <Textarea
          value={content}
          onFocus={() => setExpanded(true)}
          onChange={(event) => {
            if (!expanded) setExpanded(true);
            setContent(event.target.value);
          }}
          dir={inputDir(content, "fa")}
          placeholder="ثبت سریع ایده، یادداشت یا مطلب اینباکس..."
          aria-label="متن یادداشت"
          rows={expanded ? 3 : 1}
          disabled={isSubmitting}
          className={cn(
            "resize-y border-[var(--border-subtle)] bg-[var(--bg-surface)]/85",
            !expanded && "min-h-[44px]",
          )}
        />

        {expanded ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              {/* Kind Selector */}
              <div
                role="radiogroup"
                aria-label="نوع یادداشت"
                className="inline-flex flex-wrap items-center gap-1 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-1"
              >
                {NOTE_KINDS.map((kind) => {
                  const selected = noteKind === kind;
                  return (
                    <button
                      key={kind}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isSubmitting}
                      onClick={() => setSelectedKind(kind)}
                      className={cn(
                        "forest-transition cursor-pointer rounded-[10px] px-2.5 py-1 text-xs font-medium",
                        selected
                          ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      {NOTE_KIND_META[kind].label}
                    </button>
                  );
                })}
              </div>

              {/* Botanical Pastel Color Swatches */}
              <div
                role="radiogroup"
                aria-label="رنگ پس‌زمینه یادداشت"
                className="flex items-center gap-1.5"
              >
                {NOTE_COLOR_SWATCHES.map((item) => {
                  const selected =
                    (color?.toUpperCase() ?? null) ===
                    (item.value?.toUpperCase() ?? null);
                  return (
                    <button
                      key={item.label}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={item.label}
                      title={item.label}
                      disabled={isSubmitting}
                      onClick={() => setColor(item.value)}
                      style={{ backgroundColor: item.previewHex }}
                      className={cn(
                        "forest-transition flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]",
                        selected
                          ? "scale-110 border-[#1B4332] ring-2 ring-[var(--accent-sprout)]/35"
                          : "border-[var(--border-subtle)] hover:scale-105",
                      )}
                    >
                      {selected ? (
                        <Check
                          className="h-3.5 w-3.5 text-[#1B4332]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSubmitting}
                onClick={() => setExpanded(false)}
              >
                <span>بستن</span>
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting || !hasContent}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{isSubmitting ? "در حال ثبت..." : "ذخیره یادداشت"}</span>
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </form>
  );
}
