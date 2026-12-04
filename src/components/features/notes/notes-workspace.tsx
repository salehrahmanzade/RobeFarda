"use client";

import * as React from "react";
import { RefreshCw, Search } from "lucide-react";
import { WorkspacePageHeader, useInspector } from "@/components/layout";
import {
  type NoteRecord,
  apiClient,
} from "@/components/lib/api-client";
import {
  Badge,
  Button,
  EmptyState,
  Input,
  useToast,
} from "@/components/ui";
import type {
  ActivityTypeDto,
  NoteKindDto,
  UpdateNoteInput,
} from "@/shared/contracts";
import { inputDir } from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import { ConvertNoteDialog } from "./convert-note-dialog";
import { NoteCard } from "./note-card";
import {
  NoteInspector,
  type NoteRelationCatalog,
} from "./note-inspector";
import {
  NOTE_KIND_META,
  type NotesTabKey,
  derivePreviewTitle,
  formatNumberFa,
  getNoteTabCounts,
  isActiveNote,
  sortNotesPinnedFirst,
  translateNoteApiError,
  useTodayIso,
} from "./notes-helpers";
import { NotesQuickCapture } from "./notes-quick-capture";

const NOTE_TABS: readonly {
  readonly key: NotesTabKey;
  readonly label: string;
}[] = [
  { key: "all", label: "همه" },
  { key: "inbox", label: "اینباکس" },
  { key: "note", label: "یادداشت" },
  { key: "idea", label: "ایده" },
  { key: "journal", label: "روزنگار" },
  { key: "archived_deleted", label: "آرشیو و حذف‌شده" },
];

export function NotesWorkspace() {
  const { toast } = useToast();
  const { openInspector, updateInspector, closeInspector, isOpen } =
    useInspector();
  const todayIso = useTodayIso();

  const [notes, setNotes] = React.useState<readonly NoteRecord[]>([]);
  const [catalog, setCatalog] = React.useState<NoteRelationCatalog>({
    tags: [],
    projects: [],
    goals: [],
    lifeAreas: [],
  });
  const [activeTab, setActiveTab] = React.useState<NotesTabKey>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedNoteId, setSelectedNoteId] = React.useState<string | null>(
    null,
  );
  const [convertDialogNote, setConvertDialogNote] =
    React.useState<NoteRecord | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isCreating, setIsCreating] = React.useState(false);
  const [isConverting, setIsConverting] = React.useState(false);
  const [busyNoteId, setBusyNoteId] = React.useState<string | null>(null);

  const fetchNotesData = React.useCallback(async () => {
    const [noteList, tagList, projectList, goalList, lifeAreaList] =
      await Promise.all([
        apiClient.notes.list({
          includeArchived: true,
          includeDeleted: true,
        }),
        apiClient.tags.list({ includeDeleted: false }),
        apiClient.projects.list({
          includeArchived: false,
          includeDeleted: false,
        }),
        apiClient.goals.list({
          includeArchived: false,
          includeDeleted: false,
        }),
        apiClient.lifeAreas.list({
          includeArchived: false,
          includeDeleted: false,
        }),
      ]);

    return {
      noteList,
      catalog: {
        tags: tagList,
        projects: projectList,
        goals: goalList,
        lifeAreas: lifeAreaList,
      } satisfies NoteRelationCatalog,
    };
  }, []);

  const loadNotesData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchNotesData();
      setNotes(data.noteList);
      setCatalog(data.catalog);
    } catch (error) {
      const msg = translateNoteApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
    } finally {
      setIsLoading(false);
    }
  }, [fetchNotesData, toast]);

  React.useEffect(() => {
    let cancelled = false;
    void fetchNotesData()
      .then((data) => {
        if (cancelled) return;
        setNotes(data.noteList);
        setCatalog(data.catalog);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const msg = translateNoteApiError(error);
        toast({
          title: msg.title,
          description: msg.description,
          variant: "error",
        });
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchNotesData, toast]);

  React.useEffect(() => {
    return () => {
      closeInspector();
    };
  }, [closeInspector]);

  const upsertNote = React.useCallback((updated: NoteRecord) => {
    setNotes((prev) => {
      const exists = prev.some((item) => item.id === updated.id);
      return exists
        ? prev.map((item) => (item.id === updated.id ? updated : item))
        : [updated, ...prev];
    });
  }, []);

  const handleApiFailure = React.useCallback(
    (error: unknown) => {
      const msg = translateNoteApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
      if (msg.shouldRefresh) {
        void loadNotesData();
      }
    },
    [loadNotesData, toast],
  );

  const handleCreateNote = React.useCallback(
    async (input: {
      readonly title: string | null;
      readonly content: string;
      readonly noteKind: NoteKindDto;
      readonly color: string | null;
      readonly isPinned: boolean;
    }): Promise<boolean> => {
      setIsCreating(true);
      try {
        const created = await apiClient.notes.create(input);
        setNotes((prev) => [created, ...prev]);
        if (activeTab === "archived_deleted") {
          setActiveTab("all");
        }
        toast({
          title: "یادداشت ذخیره شد",
          variant: "success",
        });
        return true;
      } catch (error) {
        handleApiFailure(error);
        return false;
      } finally {
        setIsCreating(false);
      }
    },
    [activeTab, handleApiFailure, toast],
  );

  const handleUpdateNote = React.useCallback(
    async (
      note: NoteRecord,
      patch: Omit<UpdateNoteInput, "baseServerRevision">,
    ) => {
      setBusyNoteId(note.id);
      try {
        const updated = await apiClient.notes.update(note.id, {
          ...patch,
          baseServerRevision: note.serverRevision,
        });
        upsertNote(updated);
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyNoteId(null);
      }
    },
    [handleApiFailure, upsertNote],
  );

  const handleTogglePin = React.useCallback(
    (note: NoteRecord) => {
      void handleUpdateNote(note, { isPinned: !note.isPinned });
    },
    [handleUpdateNote],
  );

  const handleConvertToActivity = React.useCallback(
    async (params: {
      readonly note: NoteRecord;
      readonly type: ActivityTypeDto;
      readonly title?: string;
      readonly addToToday: boolean;
      readonly priority?: number;
    }) => {
      setIsConverting(true);
      setBusyNoteId(params.note.id);
      try {
        const result = await apiClient.notes.convertToActivity(params.note.id, {
          type: params.type,
          ...(params.title !== undefined ? { title: params.title } : {}),
          plannedForDate:
            params.addToToday && todayIso !== null ? todayIso : null,
          ...(params.priority !== undefined
            ? { priority: params.priority }
            : {}),
          baseServerRevision: params.note.serverRevision,
        });
        upsertNote(result.note);
        setConvertDialogNote(null);
        toast({
          title: "یادداشت به فعالیت تبدیل شد",
          description: `فعالیت «${result.activity.title}» ایجاد و به این یادداشت متصل شد.`,
          variant: "success",
        });
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setIsConverting(false);
        setBusyNoteId(null);
      }
    },
    [handleApiFailure, toast, todayIso, upsertNote],
  );

  const handleArchiveToggle = React.useCallback(
    async (note: NoteRecord) => {
      setBusyNoteId(note.id);
      try {
        const updated =
          note.archivedAt !== null
            ? await apiClient.notes.unarchive(note.id, {
                baseServerRevision: note.serverRevision,
              })
            : await apiClient.notes.archive(note.id, {
                baseServerRevision: note.serverRevision,
              });
        upsertNote(updated);
        toast({
          title:
            updated.archivedAt !== null
              ? "یادداشت آرشیو شد"
              : "یادداشت از آرشیو خارج شد",
          variant: "info",
        });
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyNoteId(null);
      }
    },
    [handleApiFailure, toast, upsertNote],
  );

  const handleSoftDelete = React.useCallback(
    async (note: NoteRecord) => {
      setBusyNoteId(note.id);
      try {
        const deleted = await apiClient.notes.delete(note.id, {
          baseServerRevision: note.serverRevision,
        });
        upsertNote(deleted);
        if (activeTab !== "archived_deleted") {
          setSelectedNoteId(null);
          closeInspector();
        }
        toast({
          title: "یادداشت به سطل حذف منتقل شد",
          description: "از تب «آرشیو و حذف‌شده» قابل بازیابی است.",
          variant: "info",
        });
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyNoteId(null);
      }
    },
    [activeTab, closeInspector, handleApiFailure, toast, upsertNote],
  );

  const handleRestore = React.useCallback(
    async (note: NoteRecord) => {
      setBusyNoteId(note.id);
      try {
        const restored = await apiClient.notes.restore(note.id, {
          baseServerRevision: note.serverRevision,
        });
        upsertNote(restored);
        toast({
          title: "یادداشت بازیابی شد",
          variant: "success",
        });
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyNoteId(null);
      }
    },
    [handleApiFailure, toast, upsertNote],
  );

  const selectedNote = React.useMemo(
    () =>
      selectedNoteId
        ? (notes.find((item) => item.id === selectedNoteId) ?? null)
        : null,
    [notes, selectedNoteId],
  );

  const buildInspectorPayload = React.useCallback(
    (note: NoteRecord) => {
      const kindMeta = NOTE_KIND_META[note.noteKind];
      return {
        id: note.id,
        title: derivePreviewTitle(note),
        subtitle: `نسخه ${formatNumberFa(note.serverRevision)}`,
        badge: (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={kindMeta.badgeVariant}>{kindMeta.label}</Badge>
            {note.isPinned ? <Badge variant="sun">سنجاق‌شده</Badge> : null}
            {note.deletedAt !== null ? (
              <Badge variant="clay">حذف‌شده</Badge>
            ) : note.archivedAt !== null ? (
              <Badge variant="sand">آرشیوشده</Badge>
            ) : null}
          </div>
        ),
        content: (
          <NoteInspector
            key={note.id}
            note={note}
            todayIso={todayIso}
            catalog={catalog}
            isMutating={busyNoteId === note.id}
            onUpdateNote={handleUpdateNote}
            onConvertToActivity={({ note: targetNote, type, addToToday }) =>
              handleConvertToActivity({
                note: targetNote,
                type,
                addToToday,
              })
            }
            onArchiveToggle={handleArchiveToggle}
            onSoftDelete={handleSoftDelete}
            onRestore={handleRestore}
            onNeedRefresh={() => void loadNotesData()}
          />
        ),
      };
    },
    [
      busyNoteId,
      catalog,
      handleArchiveToggle,
      handleConvertToActivity,
      handleRestore,
      handleSoftDelete,
      handleUpdateNote,
      loadNotesData,
      todayIso,
    ],
  );

  const handleSelectNote = React.useCallback(
    (note: NoteRecord) => {
      setSelectedNoteId(note.id);
      openInspector(buildInspectorPayload(note));
    },
    [buildInspectorPayload, openInspector],
  );

  React.useEffect(() => {
    if (!selectedNote) return;
    updateInspector(buildInspectorPayload(selectedNote));
  }, [buildInspectorPayload, selectedNote, updateInspector]);

  const counts = React.useMemo(() => getNoteTabCounts(notes), [notes]);

  const visibleNotes = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = notes.filter((item) => {
      if (activeTab === "archived_deleted") {
        if (isActiveNote(item)) return false;
      } else {
        if (!isActiveNote(item)) return false;
        if (activeTab !== "all" && item.noteKind !== activeTab) {
          return false;
        }
      }
      if (query.length > 0) {
        const hay = `${item.title ?? ""} ${item.content}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    return sortNotesPinnedFirst(filtered);
  }, [activeTab, notes, searchQuery]);

  const defaultCaptureKind: NoteKindDto =
    activeTab === "inbox" ||
    activeTab === "note" ||
    activeTab === "idea" ||
    activeTab === "journal"
      ? activeTab
      : "inbox";

  return (
    <div className="space-y-5">
      <WorkspacePageHeader
        title="یادداشت‌ها و صندوق ورودی"
        subtitle="ثبت سریع اندیشه‌ها و تبدیل مستقیم به اقدام اجرایی"
        actions={
          <Button
            variant="outline"
            size="sm"
            disabled={isLoading}
            onClick={() => void loadNotesData()}
          >
            <RefreshCw
              className={isLoading ? "h-4 w-4 animate-spin" : "h-4 w-4"}
              aria-hidden="true"
            />
            <span>به‌روزرسانی</span>
          </Button>
        }
      />

      <NotesQuickCapture
        defaultKind={defaultCaptureKind}
        isSubmitting={isCreating}
        onCreate={handleCreateNote}
      />

      {/* Filter Tabs & Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="فیلتر نوع یادداشت‌ها"
          className="flex flex-wrap items-center gap-1.5 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1"
        >
          {NOTE_TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  "forest-transition inline-flex cursor-pointer items-center gap-1.5 rounded-[12px] px-3 py-1.5 text-xs font-medium",
                  active
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "tabular-nums rounded-full px-1.5 py-0.5 text-[11px]",
                    active
                      ? "bg-[var(--tint-moss)] text-[#102A1E] dark:text-[#ECF5F0]"
                      : "bg-[var(--bg-surface)]/70 text-[var(--text-secondary)]",
                  )}
                >
                  {formatNumberFa(counts[tab.key])}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            dir={inputDir(searchQuery, "fa")}
            placeholder="جست‌وجو در یادداشت‌ها..."
            aria-label="جست‌وجو در یادداشت‌ها"
            className="ps-9"
          />
        </div>
      </div>

      {/* Notes Grid */}
      {isLoading && notes.length === 0 ? (
        <div
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
          aria-busy="true"
        >
          {[1, 2, 3].map((card) => (
            <div
              key={card}
              className="h-44 animate-pulse rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
          ))}
        </div>
      ) : visibleNotes.length === 0 ? (
        <EmptyState
          title={
            searchQuery.trim().length > 0
              ? "یادداشتی مطابق جست‌وجوی شما پیدا نشد"
              : activeTab === "archived_deleted"
                ? "یادداشت آرشیو یا حذف‌شده‌ای وجود ندارد"
                : "هنوز یادداشتی در این بخش ثبت نشده است"
          }
          description={
            searchQuery.trim().length > 0
              ? "عبارت جست‌وجو را تغییر دهید یا فیلتر تب‌ها را بررسی کنید."
              : "از کادر بالای صفحه، فکر یا کار فوری خود را با یک کلیک ثبت کنید."
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibleNotes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              isSelected={isOpen && selectedNoteId === note.id}
              isBusy={busyNoteId === note.id}
              onSelect={handleSelectNote}
              onTogglePin={handleTogglePin}
              onOpenConvertDialog={setConvertDialogNote}
              onUnarchive={handleArchiveToggle}
              onRestore={handleRestore}
            />
          ))}
        </div>
      )}

      <ConvertNoteDialog
        note={convertDialogNote}
        todayIso={todayIso}
        isSubmitting={isConverting}
        onClose={() => setConvertDialogNote(null)}
        onConfirm={handleConvertToActivity}
      />
    </div>
  );
}
