"use client";

import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  Eye,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { apiClient } from "@/components/lib/api-client";
import type {
  GoalWithProgressRecord,
  VisionRecord,
} from "@/components/lib/api-client";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  useToast,
} from "@/components/ui";
import { inputDir } from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import { formatNumberFa, getGoalsApiErrorMessage } from "./goals-types";

export interface VisionsBarProps {
  readonly visions: readonly VisionRecord[];
  readonly selectedVisionId: string | null;
  readonly onSelectVision: (visionId: string | null) => void;
  readonly goalIdsByVisionId: Readonly<Record<string, readonly string[]>>;
  readonly onOpenManageDialog: () => void;
}

export function VisionsBar({
  visions,
  selectedVisionId,
  onSelectVision,
  goalIdsByVisionId,
  onOpenManageDialog,
}: VisionsBarProps) {
  const activeVisions = visions.filter((v) => !v.deletedAt && !v.archivedAt);

  return (
    <section
      aria-label="نوار چشم‌اندازها"
      className="rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--pill-lavender-bg)] text-[var(--pill-lavender-text)]">
            <Eye className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              چشم‌اندازها
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              افق‌های بلندمدت متصل به اهداف شما
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={onOpenManageDialog}
          className="gap-1.5"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>مدیریت چشم‌اندازها</span>
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onSelectVision(null)}
          className={cn(
            "forest-transition inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
            selectedVisionId === null
              ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
          )}
        >
          <span>همه اهداف</span>
        </button>

        {activeVisions.length === 0 ? (
          <span className="text-xs text-[var(--text-muted)]">
            هنوز چشم‌اندازی ثبت نشده است.
          </span>
        ) : (
          activeVisions.map((vision) => {
            const linkedCount = (goalIdsByVisionId[vision.id] ?? []).length;
            const isSelected = selectedVisionId === vision.id;
            return (
              <button
                key={vision.id}
                type="button"
                onClick={() =>
                  onSelectVision(isSelected ? null : vision.id)
                }
                className={cn(
                  "forest-transition inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                  isSelected
                    ? "border-[var(--pill-lavender-bar)] bg-[var(--pill-lavender-bg)] text-[var(--pill-lavender-text)] ring-2 ring-[var(--pill-lavender-bar)]/30"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--pill-lavender-bar)]/60",
                )}
              >
                <Sparkles
                  className="h-3 w-3 text-[var(--pill-lavender-bar)]"
                  aria-hidden="true"
                />
                <span className="max-w-[180px] truncate">{vision.title}</span>
                <span className="tabular-nums rounded-full bg-[var(--bg-surface)]/80 px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                  {formatNumberFa(linkedCount)}
                </span>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}

export interface VisionsDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly visions: readonly VisionRecord[];
  readonly goals: readonly GoalWithProgressRecord[];
  readonly goalIdsByVisionId: Readonly<Record<string, readonly string[]>>;
  readonly onRefresh: () => Promise<void>;
}

export function VisionsDialog({
  open,
  onOpenChange,
  visions,
  goals,
  goalIdsByVisionId,
  onRefresh,
}: VisionsDialogProps) {
  const { toast } = useToast();
  const [tab, setTab] = React.useState<"active" | "archived">("active");
  const [newTitle, setNewTitle] = React.useState("");
  const [newDescription, setNewDescription] = React.useState("");
  const [newUrl, setNewUrl] = React.useState("");
  const [isCreating, setIsCreating] = React.useState(false);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editTitle, setEditTitle] = React.useState("");
  const [editDescription, setEditDescription] = React.useState("");
  const [editUrl, setEditUrl] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [linkingVisionId, setLinkingVisionId] = React.useState<string | null>(
    null,
  );

  const activeVisions = visions.filter((v) => !v.deletedAt && !v.archivedAt);
  const archivedOrDeletedVisions = visions.filter(
    (v) => v.deletedAt !== null || v.archivedAt !== null,
  );
  const activeGoals = goals.filter((g) => !g.deletedAt && !g.archivedAt);

  const displayedVisions =
    tab === "active" ? activeVisions : archivedOrDeletedVisions;

  async function handleCreateVision(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;

    setIsCreating(true);
    try {
      await apiClient.visions.create({
        title: trimmed,
        description: newDescription.trim() ? newDescription.trim() : null,
        externalUrl: newUrl.trim() ? newUrl.trim() : null,
      });
      setNewTitle("");
      setNewDescription("");
      setNewUrl("");
      await onRefresh();
      toast({
        variant: "success",
        title: "چشم‌انداز ایجاد شد",
      });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setIsCreating(false);
    }
  }

  function startEdit(vision: VisionRecord) {
    setEditingId(vision.id);
    setEditTitle(vision.title);
    setEditDescription(vision.description ?? "");
    setEditUrl(vision.externalUrl ?? "");
  }

  async function handleSaveEdit(vision: VisionRecord) {
    const trimmed = editTitle.trim();
    if (!trimmed) return;

    setBusyId(vision.id);
    try {
      await apiClient.visions.update(vision.id, {
        title: trimmed,
        description: editDescription.trim() ? editDescription.trim() : null,
        externalUrl: editUrl.trim() ? editUrl.trim() : null,
        baseServerRevision: vision.serverRevision,
      });
      setEditingId(null);
      await onRefresh();
      toast({ variant: "success", title: "چشم‌انداز ویرایش شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleLifecycle(
    vision: VisionRecord,
    action: "archive" | "unarchive" | "delete" | "restore",
  ) {
    setBusyId(vision.id);
    try {
      if (action === "archive") {
        await apiClient.visions.archive(vision.id, {
          baseServerRevision: vision.serverRevision,
        });
        toast({ variant: "info", title: "چشم‌انداز آرشیو شد" });
      } else if (action === "unarchive") {
        await apiClient.visions.unarchive(vision.id, {
          baseServerRevision: vision.serverRevision,
        });
        toast({ variant: "success", title: "چشم‌انداز از آرشیو خارج شد" });
      } else if (action === "delete") {
        await apiClient.visions.delete(vision.id, {
          baseServerRevision: vision.serverRevision,
        });
        toast({ variant: "info", title: "چشم‌انداز حذف شد" });
      } else {
        await apiClient.visions.restore(vision.id, {
          baseServerRevision: vision.serverRevision,
        });
        toast({ variant: "success", title: "چشم‌انداز بازیابی شد" });
      }
      await onRefresh();
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleGoalLink(visionId: string, goalId: string) {
    const linkedGoals = goalIdsByVisionId[visionId] ?? [];
    const isLinked = linkedGoals.includes(goalId);
    setBusyId(`${visionId}:${goalId}`);
    try {
      if (isLinked) {
        await apiClient.relations.unlink({
          relationKind: "goal_visions",
          sourceId: goalId,
          targetId: visionId,
        });
      } else {
        await apiClient.relations.link({
          relationKind: "goal_visions",
          sourceId: goalId,
          targetId: visionId,
        });
      }
      await onRefresh();
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>مدیریت چشم‌اندازها</DialogTitle>
          <DialogDescription>
            چشم‌اندازها مسیرهای کلان زندگی شما هستند و می‌توانند به چند هدف متصل شوند.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleCreateVision}
          className="mt-4 space-y-2.5 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3.5"
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              dir={inputDir(newTitle)}
              placeholder="عنوان چشم‌انداز جدید (الزامی)..."
              disabled={isCreating}
              className="flex-1"
            />
            <Button
              type="submit"
              disabled={isCreating || newTitle.trim().length === 0}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{isCreating ? "در حال ثبت..." : "افزودن چشم‌انداز"}</span>
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Textarea
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              dir={inputDir(newDescription)}
              placeholder="توضیحات چشم‌انداز (اختیاری)..."
              className="min-h-[64px]"
              disabled={isCreating}
            />
            <Input
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              dir="ltr"
              placeholder="https://... (پیوند اختیاری)"
              disabled={isCreating}
            />
          </div>
        </form>

        <Tabs
          value={tab}
          onValueChange={(value) =>
            setTab(value === "archived" ? "archived" : "active")
          }
          className="mt-4"
        >
          <TabsList>
            <TabsTrigger value="active" className="tabular-nums">
              فعال ({formatNumberFa(activeVisions.length)})
            </TabsTrigger>
            <TabsTrigger value="archived" className="tabular-nums">
              آرشیو و حذف‌شده ({formatNumberFa(archivedOrDeletedVisions.length)})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="mt-3 max-h-[340px] space-y-2.5 overflow-y-auto pe-1">
          {displayedVisions.length === 0 ? (
            <EmptyState
              title={
                tab === "active"
                  ? "چشم‌انداز فعالی وجود ندارد"
                  : "مورد آرشیو یا حذف‌شده‌ای نیست"
              }
              description={
                tab === "active"
                  ? "از فرم بالا نخستین چشم‌انداز خود را اضافه کنید."
                  : "چشم‌اندازهای آرشیو یا حذف‌شده در اینجا نمایش داده می‌شوند."
              }
            />
          ) : (
            displayedVisions.map((vision) => {
              const isEditing = editingId === vision.id;
              const isDeleted = vision.deletedAt !== null;
              const isArchived = vision.archivedAt !== null;
              const linkedGoalIds = goalIdsByVisionId[vision.id] ?? [];
              const showGoalLinker = linkingVisionId === vision.id;

              return (
                <div
                  key={vision.id}
                  className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <Input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        dir={inputDir(editTitle)}
                        placeholder="عنوان چشم‌انداز"
                      />
                      <Textarea
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        dir={inputDir(editDescription)}
                        placeholder="توضیحات..."
                        className="min-h-[68px]"
                      />
                      <Input
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        dir="ltr"
                        placeholder="https://..."
                      />
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingId(null)}
                        >
                          انصراف
                        </Button>
                        <Button
                          size="sm"
                          disabled={
                            busyId === vision.id || editTitle.trim().length === 0
                          }
                          onClick={() => handleSaveEdit(vision)}
                        >
                          ذخیره تغییرات
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 text-start">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                              {vision.title}
                            </h3>
                            {isDeleted ? (
                              <Badge variant="clay">حذف‌شده</Badge>
                            ) : isArchived ? (
                              <Badge variant="sand">آرشیو</Badge>
                            ) : (
                              <Badge variant="lavender" className="tabular-nums">
                                {formatNumberFa(linkedGoalIds.length)} هدف متصل
                              </Badge>
                            )}
                          </div>
                          {vision.description ? (
                            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                              {vision.description}
                            </p>
                          ) : null}
                          {vision.externalUrl ? (
                            <a
                              href={vision.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--accent-sprout)] hover:underline"
                              dir="ltr"
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              <span className="max-w-[240px] truncate">
                                {vision.externalUrl}
                              </span>
                            </a>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {isDeleted ? (
                            <Button
                              variant="moss"
                              size="sm"
                              disabled={busyId === vision.id}
                              onClick={() => handleLifecycle(vision, "restore")}
                              className="gap-1"
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>بازیابی</span>
                            </Button>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title="اتصال به اهداف"
                                aria-label="اتصال به اهداف"
                                onClick={() =>
                                  setLinkingVisionId(
                                    showGoalLinker ? null : vision.id,
                                  )
                                }
                              >
                                <Link2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title="ویرایش"
                                aria-label="ویرایش چشم‌انداز"
                                onClick={() => startEdit(vision)}
                              >
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title={isArchived ? "خروج از آرشیو" : "آرشیو"}
                                aria-label={isArchived ? "خروج از آرشیو" : "آرشیو"}
                                disabled={busyId === vision.id}
                                onClick={() =>
                                  handleLifecycle(
                                    vision,
                                    isArchived ? "unarchive" : "archive",
                                  )
                                }
                              >
                                {isArchived ? (
                                  <ArchiveRestore
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Archive className="h-4 w-4" aria-hidden="true" />
                                )}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title="حذف نرم"
                                aria-label="حذف نرم چشم‌انداز"
                                disabled={busyId === vision.id}
                                onClick={() => handleLifecycle(vision, "delete")}
                                className="text-[var(--pill-clay-text)] hover:bg-[var(--pill-clay-bg)]"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>

                      {showGoalLinker && !isDeleted ? (
                        <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-2.5">
                          <p className="mb-2 text-[11px] font-medium text-[var(--text-secondary)]">
                            اتصال یا قطع اتصال اهداف به این چشم‌انداز:
                          </p>
                          {activeGoals.length === 0 ? (
                            <p className="text-xs text-[var(--text-muted)]">
                              هدف فعالی برای اتصال وجود ندارد.
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {activeGoals.map((goal) => {
                                const linked = linkedGoalIds.includes(goal.id);
                                return (
                                  <button
                                    key={goal.id}
                                    type="button"
                                    disabled={busyId === `${vision.id}:${goal.id}`}
                                    onClick={() =>
                                      handleToggleGoalLink(vision.id, goal.id)
                                    }
                                    className={cn(
                                      "forest-transition cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium",
                                      linked
                                        ? "border-[var(--accent-sprout)] bg-[var(--tint-moss)] text-[#102A1E] dark:text-[#ECF5F0]"
                                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                                    )}
                                  >
                                    {linked ? "✓ " : "+ "}
                                    {goal.title}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
