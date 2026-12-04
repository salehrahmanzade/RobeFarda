"use client";

import * as React from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  Check,
  CheckCircle2,
  FolderKanban,
  Layers,
  Link2,
  Pin,
  RotateCcw,
  Save,
  Tag,
  Target,
  Trash2,
  X,
} from "lucide-react";
import {
  type GoalWithProgressRecord,
  type LifeAreaRecord,
  type NoteRecord,
  type ProjectWithProgressRecord,
  type RelationLinkRecord,
  type TagRecord,
  apiClient,
} from "@/components/lib/api-client";
import {
  Badge,
  Button,
  buttonVariants,
  Checkbox,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Textarea,
  useToast,
} from "@/components/ui";
import type {
  ActivityTypeDto,
  NoteKindDto,
  RelationKindDto,
  UpdateNoteInput,
} from "@/shared/contracts";
import { inputDir } from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import {
  NOTE_COLOR_SWATCHES,
  NOTE_KIND_META,
  formatNumberFa,
  translateNoteApiError,
} from "./notes-helpers";

export interface NoteRelationCatalog {
  readonly tags: readonly TagRecord[];
  readonly projects: readonly ProjectWithProgressRecord[];
  readonly goals: readonly GoalWithProgressRecord[];
  readonly lifeAreas: readonly LifeAreaRecord[];
}

type NoteRelationKind =
  | "note_tags"
  | "note_projects"
  | "note_goals"
  | "note_life_areas";

interface NoteRelationSpec {
  readonly kind: NoteRelationKind;
  readonly label: string;
  readonly placeholder: string;
  readonly emptyHint: string;
  readonly Icon: React.ComponentType<{ className?: string }>;
}

const NOTE_RELATION_SPECS: readonly NoteRelationSpec[] = [
  {
    kind: "note_tags",
    label: "برچسب‌ها",
    placeholder: "افزودن برچسب...",
    emptyHint: "برچسب فعالی موجود نیست.",
    Icon: Tag,
  },
  {
    kind: "note_projects",
    label: "پروژه‌ها",
    placeholder: "اتصال به پروژه...",
    emptyHint: "پروژه فعالی موجود نیست.",
    Icon: FolderKanban,
  },
  {
    kind: "note_goals",
    label: "اهداف",
    placeholder: "اتصال به هدف...",
    emptyHint: "هدف فعالی موجود نیست.",
    Icon: Target,
  },
  {
    kind: "note_life_areas",
    label: "حوزه‌های زندگی",
    placeholder: "اتصال به حوزه زندگی...",
    emptyHint: "حوزه فعالی موجود نیست.",
    Icon: Layers,
  },
];

function getNoteRelationOptions(
  kind: NoteRelationKind,
  catalog: NoteRelationCatalog,
): readonly { readonly id: string; readonly label: string }[] {
  switch (kind) {
    case "note_tags":
      return catalog.tags.map((item) => ({ id: item.id, label: item.name }));
    case "note_projects":
      return catalog.projects.map((item) => ({ id: item.id, label: item.title }));
    case "note_goals":
      return catalog.goals.map((item) => ({ id: item.id, label: item.title }));
    case "note_life_areas":
      return catalog.lifeAreas.map((item) => ({ id: item.id, label: item.name }));
  }
}

interface NoteTextDraftFormProps {
  readonly note: NoteRecord;
  readonly isBusy: boolean;
  readonly onUpdate: (
    patch: Omit<UpdateNoteInput, "baseServerRevision">,
  ) => Promise<void>;
}

function NoteTextDraftForm({
  note,
  isBusy,
  onUpdate,
}: NoteTextDraftFormProps) {
  const [title, setTitle] = React.useState(note.title ?? "");
  const [content, setContent] = React.useState(note.content);
  const isDeleted = note.deletedAt !== null;

  const normalizedTitle = title.trim().length > 0 ? title.trim() : null;
  const isDirty =
    (normalizedTitle ?? "") !== (note.title ?? "") || content !== note.content;

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    if (!isDirty || isBusy || isDeleted) return;
    await onUpdate({
      title: normalizedTitle,
      content,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="space-y-1.5">
        <label
          htmlFor={`note-title-${note.id}`}
          className="block text-xs font-medium text-[var(--text-secondary)]"
        >
          عنوان
        </label>
        <Input
          id={`note-title-${note.id}`}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          dir={inputDir(title, "fa")}
          placeholder="عنوان یادداشت (اختیاری)..."
          maxLength={240}
          disabled={isBusy || isDeleted}
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={`note-content-${note.id}`}
          className="block text-xs font-medium text-[var(--text-secondary)]"
        >
          متن یادداشت
        </label>
        <Textarea
          id={`note-content-${note.id}`}
          value={content}
          onChange={(event) => setContent(event.target.value)}
          dir={inputDir(content, "fa")}
          placeholder="محتوای یادداشت..."
          rows={6}
          disabled={isBusy || isDeleted}
        />
      </div>

      {isDirty && !isDeleted ? (
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={isBusy}>
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ذخیره تغییرات</span>
          </Button>
        </div>
      ) : null}
    </form>
  );
}

export interface NoteInspectorProps {
  readonly note: NoteRecord;
  readonly todayIso: string | null;
  readonly catalog: NoteRelationCatalog;
  readonly isMutating: boolean;
  readonly onUpdateNote: (
    note: NoteRecord,
    patch: Omit<UpdateNoteInput, "baseServerRevision">,
  ) => Promise<void>;
  readonly onConvertToActivity: (params: {
    readonly note: NoteRecord;
    readonly type: ActivityTypeDto;
    readonly addToToday: boolean;
  }) => Promise<void>;
  readonly onArchiveToggle: (note: NoteRecord) => Promise<void>;
  readonly onSoftDelete: (note: NoteRecord) => Promise<void>;
  readonly onRestore: (note: NoteRecord) => Promise<void>;
  readonly onNeedRefresh: () => void;
}

export function NoteInspector({
  note,
  todayIso,
  catalog,
  isMutating,
  onUpdateNote,
  onConvertToActivity,
  onArchiveToggle,
  onSoftDelete,
  onRestore,
  onNeedRefresh,
}: NoteInspectorProps) {
  const { toast } = useToast();
  const [convertType, setConvertType] = React.useState<ActivityTypeDto>("todo");
  const [addToToday, setAddToToday] = React.useState(true);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const [relationsMap, setRelationsMap] = React.useState<
    Record<NoteRelationKind, readonly RelationLinkRecord[]>
  >({
    note_tags: [],
    note_projects: [],
    note_goals: [],
    note_life_areas: [],
  });
  const [relationsLoading, setRelationsLoading] = React.useState(
    note.deletedAt === null,
  );
  const [relationBusyKey, setRelationBusyKey] = React.useState<string | null>(
    null,
  );

  const isDeleted = note.deletedAt !== null;
  const isArchived = note.archivedAt !== null;
  const isConverted = note.convertedActivityId !== null;

  const fetchRelations = React.useCallback(async () => {
    if (note.deletedAt !== null) {
      return {
        note_tags: [],
        note_projects: [],
        note_goals: [],
        note_life_areas: [],
      } as Record<NoteRelationKind, readonly RelationLinkRecord[]>;
    }

    const [tagLinks, projectLinks, goalLinks, areaLinks] = await Promise.all([
      apiClient.relations.list({
        relationKind: "note_tags",
        sourceId: note.id,
      }),
      apiClient.relations.list({
        relationKind: "note_projects",
        sourceId: note.id,
      }),
      apiClient.relations.list({
        relationKind: "note_goals",
        sourceId: note.id,
      }),
      apiClient.relations.list({
        relationKind: "note_life_areas",
        sourceId: note.id,
      }),
    ]);

    return {
      note_tags: tagLinks,
      note_projects: projectLinks,
      note_goals: goalLinks,
      note_life_areas: areaLinks,
    };
  }, [note.id, note.deletedAt]);

  React.useEffect(() => {
    let cancelled = false;
    void fetchRelations()
      .then((data) => {
        if (!cancelled) {
          setRelationsMap(data);
        }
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
        if (!cancelled) setRelationsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchRelations, toast]);

  const handleLink = async (
    relationKind: NoteRelationKind,
    targetId: string,
  ): Promise<void> => {
    if (isDeleted || relationBusyKey !== null) return;
    setRelationBusyKey(`${relationKind}:${targetId}`);
    try {
      const created = await apiClient.relations.link({
        relationKind,
        sourceId: note.id,
        targetId,
      });
      setRelationsMap((prev) => {
        const current = prev[relationKind];
        const exists = current.some((link) => link.targetId === targetId);
        return {
          ...prev,
          [relationKind]: exists
            ? current.map((link) =>
                link.targetId === targetId ? created : link,
              )
            : [...current, created],
        };
      });
    } catch (error) {
      const msg = translateNoteApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
      if (msg.shouldRefresh) {
        onNeedRefresh();
      }
    } finally {
      setRelationBusyKey(null);
    }
  };

  const handleUnlink = async (
    relationKind: RelationKindDto,
    targetId: string,
  ): Promise<void> => {
    if (isDeleted || relationBusyKey !== null) return;
    setRelationBusyKey(`${relationKind}:${targetId}`);
    try {
      await apiClient.relations.unlink({
        relationKind,
        sourceId: note.id,
        targetId,
      });
      const typedKind = relationKind as NoteRelationKind;
      setRelationsMap((prev) => ({
        ...prev,
        [typedKind]: prev[typedKind].filter(
          (link) => link.targetId !== targetId,
        ),
      }));
    } catch (error) {
      const msg = translateNoteApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
    } finally {
      setRelationBusyKey(null);
    }
  };

  return (
    <div className="space-y-5 text-start">
      <NoteTextDraftForm
        key={`${note.id}-${note.serverRevision}-${note.title ?? ""}-${note.content}`}
        note={note}
        isBusy={isMutating}
        onUpdate={(patch) => onUpdateNote(note, patch)}
      />

      <Separator />

      {/* Kind, Pin & Color Swatches */}
      <div className="space-y-3">
        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              دسته یادداشت
            </label>
            <Select
              value={note.noteKind}
              disabled={isMutating || isDeleted}
              onValueChange={(value) => {
                void onUpdateNote(note, { noteKind: value as NoteKindDto });
              }}
            >
              <SelectTrigger aria-label="نوع یادداشت">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["inbox", "note", "idea", "journal"] as const).map((kind) => (
                  <SelectItem key={kind} value={kind}>
                    {NOTE_KIND_META[kind].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            variant={note.isPinned ? "moss" : "outline"}
            disabled={isMutating || isDeleted}
            onClick={() =>
              void onUpdateNote(note, { isPinned: !note.isPinned })
            }
          >
            <Pin
              className={cn("h-4 w-4", note.isPinned && "fill-current")}
              aria-hidden="true"
            />
            <span>{note.isPinned ? "سنجاق‌شده" : "سنجاق"}</span>
          </Button>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[var(--text-secondary)]">
            رنگ کارت
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {NOTE_COLOR_SWATCHES.map((swatch) => {
              const selected =
                (note.color?.toUpperCase() ?? null) ===
                (swatch.value?.toUpperCase() ?? null);
              return (
                <button
                  key={swatch.label}
                  type="button"
                  disabled={isMutating || isDeleted}
                  aria-label={swatch.label}
                  title={swatch.label}
                  onClick={() =>
                    void onUpdateNote(note, { color: swatch.value })
                  }
                  style={{ backgroundColor: swatch.previewHex }}
                  className={cn(
                    "forest-transition flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]",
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
      </div>

      <Separator />

      {/* Convert Note to Activity */}
      <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            تبدیل به فعالیت اجرایی
          </span>
          {isConverted ? (
            <Badge variant="forest">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              <span>تبدیل‌شده</span>
            </Badge>
          ) : null}
        </div>

        {isConverted ? (
          <div className="space-y-2">
            <p className="text-xs text-[var(--text-secondary)]">
              این یادداشت به یک فعالیت متصل شده است (شناسه:{" "}
              <code dir="ltr" className="tabular-nums text-[11px]">
                {note.convertedActivityId}
              </code>
              ).
            </p>
            <Link
              href="/today"
              className={buttonVariants({
                variant: "moss",
                size: "sm",
                className: "w-full",
              })}
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              <span>مشاهده در صفحه امروز</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            <Select
              value={convertType}
              disabled={isMutating || isDeleted}
              onValueChange={(value) =>
                setConvertType(value as ActivityTypeDto)
              }
            >
              <SelectTrigger aria-label="نوع فعالیت مقصد" className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todo">اقدام سریع (Todo)</SelectItem>
                <SelectItem value="task">کار زمان‌دار (Task)</SelectItem>
                <SelectItem value="habit">عادت (Habit)</SelectItem>
              </SelectContent>
            </Select>

            {todayIso !== null ? (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
                <Checkbox
                  checked={addToToday}
                  disabled={isMutating || isDeleted}
                  onCheckedChange={(checked) =>
                    setAddToToday(checked === true)
                  }
                />
                <span>افزودن به برنامه «امروز من»</span>
              </label>
            ) : null}

            <Button
              variant="default"
              size="sm"
              className="w-full"
              disabled={isMutating || isDeleted}
              onClick={() =>
                void onConvertToActivity({
                  note,
                  type: convertType,
                  addToToday,
                })
              }
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              <span>تبدیل یک‌کلیکی به فعالیت</span>
            </Button>
          </div>
        )}
      </div>

      <Separator />

      {/* M:N Relations */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>اتصال‌های یادداشت</span>
        </div>

        {isDeleted ? (
          <p className="text-xs text-[var(--text-muted)]">
            برای مدیریت اتصال‌ها ابتدا یادداشت را بازیابی کنید.
          </p>
        ) : relationsLoading ? (
          <p className="text-xs text-[var(--text-muted)]">
            در حال دریافت اتصال‌ها...
          </p>
        ) : (
          <div className="space-y-3">
            {NOTE_RELATION_SPECS.map((spec) => {
              const Icon = spec.Icon;
              const options = getNoteRelationOptions(spec.kind, catalog);
              const linked = relationsMap[spec.kind];
              const linkedIds = new Set(linked.map((link) => link.targetId));
              const available = options.filter(
                (option) => !linkedIds.has(option.id),
              );
              const labelById = new Map(
                options.map((option) => [option.id, option.label]),
              );

              return (
                <div
                  key={spec.kind}
                  className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                      <Icon
                        className="h-3.5 w-3.5 text-[var(--accent-sprout)]"
                        aria-hidden="true"
                      />
                      <span>{spec.label}</span>
                    </span>
                    <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                      {formatNumberFa(linked.length)}
                    </span>
                  </div>

                  {linked.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {linked.map((link) => {
                        const label =
                          labelById.get(link.targetId) ??
                          link.targetId.slice(0, 8);
                        const busy =
                          relationBusyKey === `${spec.kind}:${link.targetId}`;
                        return (
                          <Badge
                            key={link.targetId}
                            variant="moss"
                            className="gap-1 pe-1.5"
                          >
                            <span>{label}</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleUnlink(spec.kind, link.targetId)
                              }
                              aria-label={`حذف اتصال ${label}`}
                              className="rounded-full p-0.5 hover:bg-black/10"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </Badge>
                        );
                      })}
                    </div>
                  ) : null}

                  {available.length > 0 ? (
                    <Select
                      value=""
                      disabled={relationBusyKey !== null}
                      onValueChange={(targetId) => {
                        if (targetId) {
                          void handleLink(spec.kind, targetId);
                        }
                      }}
                    >
                      <SelectTrigger
                        aria-label={spec.placeholder}
                        className="h-8 text-xs"
                      >
                        <SelectValue placeholder={spec.placeholder} />
                      </SelectTrigger>
                      <SelectContent>
                        {available.map((option) => (
                          <SelectItem key={option.id} value={option.id}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : options.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {spec.emptyHint}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Separator />

      {/* Lifecycle Actions */}
      <div className="space-y-2 pt-1">
        {isDeleted ? (
          <Button
            variant="moss"
            className="w-full"
            disabled={isMutating}
            onClick={() => void onRestore(note)}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>بازیابی یادداشت</span>
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              disabled={isMutating}
              onClick={() => void onArchiveToggle(note)}
            >
              {isArchived ? (
                <>
                  <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                  <span>خروج از آرشیو</span>
                </>
              ) : (
                <>
                  <Archive className="h-4 w-4" aria-hidden="true" />
                  <span>آرشیو</span>
                </>
              )}
            </Button>

            {confirmDelete ? (
              <div className="flex flex-1 items-center gap-1.5">
                <Button
                  variant="danger"
                  size="sm"
                  className="flex-1"
                  disabled={isMutating}
                  onClick={() => {
                    setConfirmDelete(false);
                    void onSoftDelete(note);
                  }}
                >
                  <span>تأیید حذف</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isMutating}
                  onClick={() => setConfirmDelete(false)}
                >
                  <span>انصراف</span>
                </Button>
              </div>
            ) : (
              <Button
                variant="danger"
                size="sm"
                className="flex-1"
                disabled={isMutating}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>حذف</span>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
