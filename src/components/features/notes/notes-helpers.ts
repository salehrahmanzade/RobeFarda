"use client";

import * as React from "react";
import { ApiClientError, type NoteRecord } from "@/components/lib/api-client";
import type { NoteKindDto } from "@/shared/contracts";
import {
  DEFAULT_TIMEZONE,
  formatJalaliDate,
  formatLocalIsoDate,
  toPersianDigits,
} from "@/shared/date-time";

export type NotesTabKey = "all" | NoteKindDto | "archived_deleted";

export interface NoteKindMeta {
  readonly label: string;
  readonly badgeVariant: "default" | "sage" | "sky" | "sand" | "lavender";
}

export const NOTE_KIND_META: Readonly<Record<NoteKindDto, NoteKindMeta>> = {
  inbox: { label: "اینباکس", badgeVariant: "sky" },
  note: { label: "یادداشت", badgeVariant: "sage" },
  idea: { label: "ایده", badgeVariant: "sand" },
  journal: { label: "روزنگار", badgeVariant: "lavender" },
};

export interface NoteColorSwatch {
  readonly value: string | null;
  readonly label: string;
  readonly previewHex: string;
  readonly cardBgClass: string;
  readonly borderAccentClass: string;
}

export const NOTE_COLOR_SWATCHES: readonly NoteColorSwatch[] = [
  {
    value: null,
    label: "سفید پیش‌فرض",
    previewHex: "#FFFFFF",
    cardBgClass: "bg-[var(--bg-surface)]",
    borderAccentClass: "border-[var(--border-subtle)]",
  },
  {
    value: "#E3F5EA",
    label: "سبز مریم‌گلی",
    previewHex: "#E3F5EA",
    cardBgClass: "bg-[var(--pill-sage-bg)]/65",
    borderAccentClass: "border-[var(--pill-sage-bar)]/45",
  },
  {
    value: "#E2F1F8",
    label: "آبی آسمانی",
    previewHex: "#E2F1F8",
    cardBgClass: "bg-[var(--pill-sky-bg)]/65",
    borderAccentClass: "border-[var(--pill-sky-bar)]/45",
  },
  {
    value: "#FDF0D5",
    label: "ماسه‌ای گرم",
    previewHex: "#FDF0D5",
    cardBgClass: "bg-[var(--pill-sand-bg)]/70",
    borderAccentClass: "border-[var(--pill-sand-bar)]/45",
  },
  {
    value: "#EFE9FA",
    label: "اسطوخودوسی",
    previewHex: "#EFE9FA",
    cardBgClass: "bg-[var(--pill-lavender-bg)]/65",
    borderAccentClass: "border-[var(--pill-lavender-bar)]/45",
  },
  {
    value: "#FCE8E2",
    label: "سفالین ملایم",
    previewHex: "#FCE8E2",
    cardBgClass: "bg-[var(--pill-clay-bg)]/65",
    borderAccentClass: "border-[var(--pill-clay-bar)]/45",
  },
];

export function resolveNoteSwatch(color: string | null): NoteColorSwatch {
  if (!color) {
    return NOTE_COLOR_SWATCHES[0]!;
  }
  const normalized = color.trim().toUpperCase();
  return (
    NOTE_COLOR_SWATCHES.find(
      (swatch) => swatch.value?.toUpperCase() === normalized,
    ) ?? NOTE_COLOR_SWATCHES[0]!
  );
}

function subscribeDateMinute(): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const timer = window.setInterval(() => {
    // Periodic tick for long-running sessions.
  }, 60_000);
  return () => window.clearInterval(timer);
}

function getClientTodayIso(): string {
  return formatLocalIsoDate(new Date(), DEFAULT_TIMEZONE);
}

function getServerTodayIso(): string | null {
  return null;
}

export function useTodayIso(): string | null {
  return React.useSyncExternalStore(
    subscribeDateMinute,
    getClientTodayIso,
    getServerTodayIso,
  );
}

export function isActiveNote(note: NoteRecord): boolean {
  return note.archivedAt === null && note.deletedAt === null;
}

export function sortNotesPinnedFirst(
  notes: readonly NoteRecord[],
): readonly NoteRecord[] {
  return [...notes].sort((a, b) => {
    if (a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    if (a.sortKey !== b.sortKey) {
      return a.sortKey < b.sortKey ? -1 : 1;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function getNoteTabCounts(
  notes: readonly NoteRecord[],
): Record<NotesTabKey, number> {
  const counts: Record<NotesTabKey, number> = {
    all: 0,
    inbox: 0,
    note: 0,
    idea: 0,
    journal: 0,
    archived_deleted: 0,
  };

  for (const item of notes) {
    if (!isActiveNote(item)) {
      counts.archived_deleted += 1;
      continue;
    }
    counts.all += 1;
    counts[item.noteKind] += 1;
  }

  return counts;
}

export function formatNoteUpdatedAt(isoTimestamp: string): string {
  return formatJalaliDate(isoTimestamp, DEFAULT_TIMEZONE, {
    style: "medium",
    includeTime: true,
    includeYear: false,
  });
}

export function formatNumberFa(value: number): string {
  return toPersianDigits(value);
}

export function derivePreviewTitle(note: NoteRecord): string {
  if (note.title && note.title.trim().length > 0) {
    return note.title.trim();
  }
  const firstLine = note.content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (firstLine) {
    return firstLine.slice(0, 60);
  }
  return NOTE_KIND_META[note.noteKind].label;
}

export function translateNoteApiError(error: unknown): {
  readonly title: string;
  readonly description: string;
  readonly shouldRefresh?: boolean;
} {
  if (error instanceof ApiClientError) {
    switch (error.code) {
      case "REVISION_CONFLICT":
        return {
          title: "تضاد نسخه رخ داد",
          description:
            "این یادداشت پیش‌تر ویرایش شده است. فهرست با آخرین نسخه همگام‌سازی می‌شود.",
          shouldRefresh: true,
        };
      case "CONFLICT":
        return {
          title: "پیش‌تر تبدیل شده است",
          description:
            "این یادداشت قبلاً به یک فعالیت تبدیل شده و دوباره قابل تبدیل نیست.",
          shouldRefresh: true,
        };
      case "VALIDATION_ERROR":
        return {
          title: "اطلاعات یادداشت نامعتبر است",
          description: "لطفاً عنوان یا متن یادداشت را بررسی کنید.",
        };
      case "NOT_FOUND":
        return {
          title: "یادداشت پیدا نشد",
          description: "ممکن است این یادداشت حذف شده باشد.",
          shouldRefresh: true,
        };
      case "NETWORK_ERROR":
        return {
          title: "خطای ارتباط با سرور",
          description: "دسترسی به سرور برقرار نشد. دوباره تلاش کنید.",
        };
      default:
        return {
          title: "خطا در عملیات یادداشت",
          description: error.message || "درخواست با خطا مواجه شد.",
        };
    }
  }

  return {
    title: "خطای غیرمنتظره",
    description:
      error instanceof Error ? error.message : "عملیات با خطا مواجه شد.",
  };
}
