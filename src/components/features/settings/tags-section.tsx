"use client";

import * as React from "react";
import {
  Check,
  Pencil,
  Plus,
  RotateCcw,
  Tag as TagIcon,
  Trash2,
} from "lucide-react";
import { type TagRecord, apiClient } from "@/components/lib/api-client";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  useToast,
} from "@/components/ui";
import { inputDir } from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import {
  BOTANICAL_COLORS,
  formatNumberFa,
  translateSettingsApiError,
} from "./settings-helpers";

interface EditTagDialogBodyProps {
  readonly tag: TagRecord;
  readonly isSubmitting: boolean;
  readonly onClose: () => void;
  readonly onSave: (params: {
    readonly tag: TagRecord;
    readonly name: string;
    readonly color: string;
  }) => Promise<void>;
}

function EditTagDialogBody({
  tag,
  isSubmitting,
  onClose,
  onSave,
}: EditTagDialogBodyProps) {
  const [name, setName] = React.useState(tag.name);
  const [color, setColor] = React.useState(
    tag.color ?? BOTANICAL_COLORS[0]!.hex,
  );

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length === 0 || isSubmitting) return;
    await onSave({ tag, name: trimmed, color });
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <div className="space-y-1.5">
        <label
          htmlFor="edit-tag-name"
          className="block text-xs font-medium text-[var(--text-secondary)]"
        >
          نام برچسب
        </label>
        <Input
          id="edit-tag-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          dir={inputDir(name, "fa")}
          maxLength={80}
          disabled={isSubmitting}
        />
      </div>

      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-[var(--text-secondary)]">
          رنگ
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {BOTANICAL_COLORS.map((swatch) => {
            const selected = color.toUpperCase() === swatch.hex.toUpperCase();
            return (
              <button
                key={swatch.hex}
                type="button"
                aria-label={swatch.label}
                title={swatch.label}
                onClick={() => setColor(swatch.hex)}
                style={{ backgroundColor: swatch.hex }}
                className={cn(
                  "forest-transition flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border",
                  selected
                    ? "scale-110 border-[var(--text-primary)] ring-2 ring-[var(--accent-sprout)]/35"
                    : "border-transparent hover:scale-105",
                )}
              >
                {selected ? (
                  <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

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
          disabled={isSubmitting || name.trim().length === 0}
        >
          <span>{isSubmitting ? "در حال ذخیره..." : "ذخیره تغییرات"}</span>
        </Button>
      </DialogFooter>
    </form>
  );
}

export function TagsSection() {
  const { toast } = useToast();
  const [tags, setTags] = React.useState<readonly TagRecord[]>([]);
  const [showDeleted, setShowDeleted] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isCreating, setIsCreating] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [editingTag, setEditingTag] = React.useState<TagRecord | null>(null);

  const [newName, setNewName] = React.useState("");
  const [newColor, setNewColor] = React.useState(BOTANICAL_COLORS[2]!.hex);

  const loadTags = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await apiClient.tags.list({ includeDeleted: showDeleted });
      setTags(list);
    } catch (error) {
      const msg = translateSettingsApiError(error, "برچسب");
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
    } finally {
      setIsLoading(false);
    }
  }, [showDeleted, toast]);

  React.useEffect(() => {
    let cancelled = false;
    void apiClient.tags
      .list({ includeDeleted: showDeleted })
      .then((list) => {
        if (!cancelled) setTags(list);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const msg = translateSettingsApiError(error, "برچسب");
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
  }, [showDeleted, toast]);

  const handleError = React.useCallback(
    (error: unknown) => {
      const msg = translateSettingsApiError(error, "برچسب");
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
      if (msg.shouldRefresh) {
        void loadTags();
      }
    },
    [loadTags, toast],
  );

  const handleCreate = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (trimmed.length === 0 || isCreating) return;

    setIsCreating(true);
    try {
      const created = await apiClient.tags.create({
        name: trimmed,
        color: newColor,
      });
      setTags((prev) => [...prev, created]);
      setNewName("");
      toast({
        title: "برچسب ایجاد شد",
        description: `برچسب «${created.name}» اضافه شد.`,
        variant: "success",
      });
    } catch (error) {
      handleError(error);
    } finally {
      setIsCreating(false);
    }
  };

  const handleSaveEdit = async (params: {
    readonly tag: TagRecord;
    readonly name: string;
    readonly color: string;
  }) => {
    setBusyId(params.tag.id);
    try {
      const updated = await apiClient.tags.update(params.tag.id, {
        name: params.name,
        color: params.color,
        baseServerRevision: params.tag.serverRevision,
      });
      setTags((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setEditingTag(null);
      toast({
        title: "برچسب به‌روزرسانی شد",
        variant: "success",
      });
    } catch (error) {
      handleError(error);
    } finally {
      setBusyId(null);
    }
  };

  const handleSoftDelete = async (tag: TagRecord) => {
    setBusyId(tag.id);
    try {
      await apiClient.tags.delete(tag.id, {
        baseServerRevision: tag.serverRevision,
      });
      await loadTags();
      toast({
        title: "برچسب حذف شد",
        description:
          "با فعال کردن «نمایش برچسب‌های حذف‌شده» می‌توانید آن را بازیابی کنید.",
        variant: "info",
      });
    } catch (error) {
      handleError(error);
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (tag: TagRecord) => {
    setBusyId(tag.id);
    try {
      const restored = await apiClient.tags.restore(tag.id, {
        baseServerRevision: tag.serverRevision,
      });
      await loadTags();
      toast({
        title: "برچسب بازیابی شد",
        description: `«${restored.name}» دوباره فعال شد.`,
        variant: "success",
      });
    } catch (error) {
      handleError(error);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>برچسب‌ها (Tags)</CardTitle>
            <CardDescription>
              برچسب‌های سراسری برای اتصال به فعالیت‌ها و یادداشت‌ها (با کنترل
              نام یکتا)
            </CardDescription>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]">
            <Checkbox
              checked={showDeleted}
              onCheckedChange={(checked) => {
                setIsLoading(true);
                setShowDeleted(checked === true);
              }}
            />
            <span>نمایش برچسب‌های حذف‌شده</span>
          </label>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Create Tag Form */}
        <form
          onSubmit={handleCreate}
          className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-4 md:flex-row md:items-center"
        >
          <Input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            dir={inputDir(newName, "fa")}
            placeholder="نام برچسب جدید (مثلاً: تمرکز عمیق، تماس)..."
            aria-label="نام برچسب جدید"
            maxLength={80}
            disabled={isCreating}
            className="flex-1"
          />

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              {BOTANICAL_COLORS.map((swatch) => {
                const selected =
                  newColor.toUpperCase() === swatch.hex.toUpperCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    aria-label={swatch.label}
                    title={swatch.label}
                    onClick={() => setNewColor(swatch.hex)}
                    style={{ backgroundColor: swatch.hex }}
                    className={cn(
                      "forest-transition flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border",
                      selected
                        ? "scale-110 border-[var(--text-primary)] ring-2 ring-[var(--accent-sprout)]/35"
                        : "border-transparent hover:scale-105",
                    )}
                  >
                    {selected ? (
                      <Check className="h-3 w-3 text-white" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>

            <Button
              type="submit"
              size="sm"
              disabled={isCreating || newName.trim().length === 0}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{isCreating ? "در حال ایجاد..." : "افزودن برچسب"}</span>
            </Button>
          </div>
        </form>

        {/* Tags List */}
        {isLoading && tags.length === 0 ? (
          <div className="space-y-2" aria-busy="true">
            {[1, 2].map((row) => (
              <div
                key={row}
                className="h-14 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40"
              />
            ))}
          </div>
        ) : tags.length === 0 ? (
          <EmptyState
            title="هنوز برچسبی تعریف نشده است"
            description="از فرم بالا اولین برچسب خود را بسازید تا در پنل جزئیات فعالیت‌ها و یادداشت‌ها در دسترس باشد."
          />
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {tags.map((tag) => {
              const isDeleted = tag.deletedAt !== null;
              const busy = busyId === tag.id;
              return (
                <div
                  key={tag.id}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5",
                    isDeleted && "opacity-75",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: tag.color ?? "#4EA8DE" }}
                      aria-hidden="true"
                    >
                      <TagIcon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 text-start">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {tag.name}
                        </span>
                        {isDeleted ? (
                          <Badge variant="clay">حذف‌شده</Badge>
                        ) : null}
                      </div>
                      <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                        نسخه {formatNumberFa(tag.serverRevision)}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {isDeleted ? (
                      <Button
                        variant="moss"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleRestore(tag)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>بازیابی</span>
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={busy}
                          aria-label={`ویرایش برچسب ${tag.name}`}
                          onClick={() => setEditingTag(tag)}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="danger"
                          size="icon-sm"
                          disabled={busy}
                          aria-label={`حذف برچسب ${tag.name}`}
                          onClick={() => void handleSoftDelete(tag)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <Dialog
        open={editingTag !== null}
        onOpenChange={(open) => {
          if (!open && busyId === null) {
            setEditingTag(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ویرایش برچسب</DialogTitle>
            <DialogDescription>
              تغییر نام یا رنگ برچسب در تمام فعالیت‌ها و یادداشت‌های متصل
            </DialogDescription>
          </DialogHeader>
          {editingTag ? (
            <EditTagDialogBody
              key={`${editingTag.id}-${editingTag.serverRevision}`}
              tag={editingTag}
              isSubmitting={busyId === editingTag.id}
              onClose={() => setEditingTag(null)}
              onSave={handleSaveEdit}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
