"use client";

import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  Briefcase,
  Check,
  Compass,
  HeartPulse,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Sprout,
  Target,
  Trash2,
  Users,
} from "lucide-react";
import {
  type LifeAreaRecord,
  apiClient,
} from "@/components/lib/api-client";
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
  Textarea,
  useToast,
} from "@/components/ui";
import { inputDir } from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import {
  BOTANICAL_COLORS,
  LIFE_AREA_ICONS,
  formatNumberFa,
  translateSettingsApiError,
} from "./settings-helpers";

function LifeAreaGlyph({
  iconKey,
  className,
}: {
  readonly iconKey: string | null;
  readonly className?: string;
}) {
  switch (iconKey) {
    case "heart-pulse":
      return <HeartPulse className={className} aria-hidden="true" />;
    case "book-open":
      return <BookOpen className={className} aria-hidden="true" />;
    case "briefcase":
      return <Briefcase className={className} aria-hidden="true" />;
    case "sparkles":
      return <Sparkles className={className} aria-hidden="true" />;
    case "users":
      return <Users className={className} aria-hidden="true" />;
    case "target":
      return <Target className={className} aria-hidden="true" />;
    case "compass":
      return <Compass className={className} aria-hidden="true" />;
    default:
      return <Sprout className={className} aria-hidden="true" />;
  }
}

interface EditLifeAreaDialogBodyProps {
  readonly area: LifeAreaRecord;
  readonly isSubmitting: boolean;
  readonly onClose: () => void;
  readonly onSave: (params: {
    readonly area: LifeAreaRecord;
    readonly name: string;
    readonly description: string | null;
    readonly color: string;
    readonly icon: string;
  }) => Promise<void>;
}

function EditLifeAreaDialogBody({
  area,
  isSubmitting,
  onClose,
  onSave,
}: EditLifeAreaDialogBodyProps) {
  const [name, setName] = React.useState(area.name);
  const [description, setDescription] = React.useState(area.description ?? "");
  const [color, setColor] = React.useState(
    area.color ?? BOTANICAL_COLORS[0]!.hex,
  );
  const [icon, setIcon] = React.useState(
    area.icon ?? LIFE_AREA_ICONS[0]!.key,
  );

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length === 0 || isSubmitting) return;
    await onSave({
      area,
      name: trimmed,
      description: description.trim().length > 0 ? description.trim() : null,
      color,
      icon,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <div className="space-y-1.5">
        <label
          htmlFor="edit-area-name"
          className="block text-xs font-medium text-[var(--text-secondary)]"
        >
          نام حوزه زندگی
        </label>
        <Input
          id="edit-area-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          dir={inputDir(name, "fa")}
          maxLength={100}
          disabled={isSubmitting}
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="edit-area-desc"
          className="block text-xs font-medium text-[var(--text-secondary)]"
        >
          توضیحات (اختیاری)
        </label>
        <Textarea
          id="edit-area-desc"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          dir={inputDir(description, "fa")}
          rows={2}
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

      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-[var(--text-secondary)]">
          آیکون
        </span>
        <div className="flex flex-wrap gap-1.5">
          {LIFE_AREA_ICONS.map((opt) => {
            const Icon = opt.Icon;
            const selected = icon === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                aria-label={opt.label}
                title={opt.label}
                onClick={() => setIcon(opt.key)}
                className={cn(
                  "forest-transition flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border",
                  selected
                    ? "border-[var(--accent-sprout)] bg-[var(--tint-moss)] text-[#1B4332] dark:text-[#ECF5F0]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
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

export function LifeAreasSection() {
  const { toast } = useToast();
  const [areas, setAreas] = React.useState<readonly LifeAreaRecord[]>([]);
  const [showInactive, setShowInactive] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isCreating, setIsCreating] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [editingArea, setEditingArea] = React.useState<LifeAreaRecord | null>(
    null,
  );

  // Create form state
  const [newName, setNewName] = React.useState("");
  const [newDescription, setNewDescription] = React.useState("");
  const [newColor, setNewColor] = React.useState(BOTANICAL_COLORS[0]!.hex);
  const [newIcon, setNewIcon] = React.useState(LIFE_AREA_ICONS[0]!.key);

  const loadAreas = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await apiClient.lifeAreas.list({
        includeArchived: showInactive,
        includeDeleted: showInactive,
      });
      setAreas(list);
    } catch (error) {
      const msg = translateSettingsApiError(error, "حوزه زندگی");
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
    } finally {
      setIsLoading(false);
    }
  }, [showInactive, toast]);

  React.useEffect(() => {
    let cancelled = false;
    void apiClient.lifeAreas
      .list({
        includeArchived: showInactive,
        includeDeleted: showInactive,
      })
      .then((list) => {
        if (!cancelled) setAreas(list);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const msg = translateSettingsApiError(error, "حوزه زندگی");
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
  }, [showInactive, toast]);

  const handleError = React.useCallback(
    (error: unknown) => {
      const msg = translateSettingsApiError(error, "حوزه زندگی");
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
      if (msg.shouldRefresh) {
        void loadAreas();
      }
    },
    [loadAreas, toast],
  );

  const handleCreate = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (trimmed.length === 0 || isCreating) return;

    setIsCreating(true);
    try {
      const created = await apiClient.lifeAreas.create({
        name: trimmed,
        description:
          newDescription.trim().length > 0 ? newDescription.trim() : null,
        color: newColor,
        icon: newIcon,
      });
      setAreas((prev) => [...prev, created]);
      setNewName("");
      setNewDescription("");
      toast({
        title: "حوزه زندگی ایجاد شد",
        description: `«${created.name}» به فهرست اضافه شد.`,
        variant: "success",
      });
    } catch (error) {
      handleError(error);
    } finally {
      setIsCreating(false);
    }
  };

  const handleSaveEdit = async (params: {
    readonly area: LifeAreaRecord;
    readonly name: string;
    readonly description: string | null;
    readonly color: string;
    readonly icon: string;
  }) => {
    setBusyId(params.area.id);
    try {
      const updated = await apiClient.lifeAreas.update(params.area.id, {
        name: params.name,
        description: params.description,
        color: params.color,
        icon: params.icon,
        baseServerRevision: params.area.serverRevision,
      });
      setAreas((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setEditingArea(null);
      toast({
        title: "حوزه زندگی به‌روزرسانی شد",
        variant: "success",
      });
    } catch (error) {
      handleError(error);
    } finally {
      setBusyId(null);
    }
  };

  const handleArchiveToggle = async (area: LifeAreaRecord) => {
    setBusyId(area.id);
    try {
      const updated =
        area.archivedAt !== null
          ? await apiClient.lifeAreas.unarchive(area.id, {
              baseServerRevision: area.serverRevision,
            })
          : await apiClient.lifeAreas.archive(area.id, {
              baseServerRevision: area.serverRevision,
            });
      await loadAreas();
      toast({
        title:
          updated.archivedAt !== null
            ? "حوزه زندگی آرشیو شد"
            : "حوزه زندگی از آرشیو خارج شد",
        variant: "info",
      });
    } catch (error) {
      handleError(error);
    } finally {
      setBusyId(null);
    }
  };

  const handleSoftDelete = async (area: LifeAreaRecord) => {
    setBusyId(area.id);
    try {
      await apiClient.lifeAreas.delete(area.id, {
        baseServerRevision: area.serverRevision,
      });
      await loadAreas();
      toast({
        title: "حوزه زندگی حذف شد",
        description:
          "با فعال کردن «نمایش آرشیو و حذف‌شده» می‌توانید آن را بازیابی کنید.",
        variant: "info",
      });
    } catch (error) {
      handleError(error);
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (area: LifeAreaRecord) => {
    setBusyId(area.id);
    try {
      const restored = await apiClient.lifeAreas.restore(area.id, {
        baseServerRevision: area.serverRevision,
      });
      await loadAreas();
      toast({
        title: "حوزه زندگی بازیابی شد",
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
            <CardTitle>حوزه‌های زندگی (Life Areas)</CardTitle>
            <CardDescription>
              مدیریت حوزه‌های سیستمی و سفارشی برای دسته‌بندی اهداف، یادداشت‌ها و
              فعالیت‌ها
            </CardDescription>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]">
            <Checkbox
              checked={showInactive}
              onCheckedChange={(checked) => {
                setIsLoading(true);
                setShowInactive(checked === true);
              }}
            />
            <span>نمایش آرشیو و حذف‌شده</span>
          </label>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Create LifeArea Form */}
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-4"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Input
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              dir={inputDir(newName, "fa")}
              placeholder="نام حوزه جدید (مثلاً: خلاقیت و هنر)..."
              aria-label="نام حوزه زندگی جدید"
              maxLength={100}
              disabled={isCreating}
            />
            <Input
              value={newDescription}
              onChange={(event) => setNewDescription(event.target.value)}
              dir={inputDir(newDescription, "fa")}
              placeholder="توضیح کوتاه (اختیاری)..."
              aria-label="توضیح حوزه زندگی جدید"
              disabled={isCreating}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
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
                        <Check
                          className="h-3 w-3 text-white"
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {LIFE_AREA_ICONS.map((opt) => {
                  const Icon = opt.Icon;
                  const selected = newIcon === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      aria-label={opt.label}
                      title={opt.label}
                      onClick={() => setNewIcon(opt.key)}
                      className={cn(
                        "forest-transition flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border",
                        selected
                          ? "border-[var(--accent-sprout)] bg-[var(--tint-moss)] text-[#1B4332] dark:text-[#ECF5F0]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>

            <Button
              type="submit"
              size="sm"
              disabled={isCreating || newName.trim().length === 0}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{isCreating ? "در حال ایجاد..." : "افزودن حوزه"}</span>
            </Button>
          </div>
        </form>

        {/* LifeAreas List */}
        {isLoading && areas.length === 0 ? (
          <div className="space-y-2.5" aria-busy="true">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-16 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40"
              />
            ))}
          </div>
        ) : areas.length === 0 ? (
          <EmptyState
            title="حوزه زندگی فعالی یافت نشد"
            description="از فرم بالا یک حوزه جدید ایجاد کنید."
          />
        ) : (
          <div className="space-y-2.5">
            {areas.map((area) => {
              const isDeleted = area.deletedAt !== null;
              const isArchived = area.archivedAt !== null;
              const busy = busyId === area.id;

              return (
                <div
                  key={area.id}
                  className={cn(
                    "flex flex-col justify-between gap-3 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:flex-row sm:items-center",
                    (isDeleted || isArchived) && "opacity-80",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{
                        backgroundColor: area.color ?? "#40916C",
                      }}
                      aria-hidden="true"
                    >
                      <LifeAreaGlyph iconKey={area.icon} className="h-5 w-5" />
                    </div>

                    <div className="min-w-0 text-start">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {area.name}
                        </span>
                        {area.isSystem ? (
                          <Badge variant="moss">سیستمی</Badge>
                        ) : null}
                        {isDeleted ? (
                          <Badge variant="clay">حذف‌شده</Badge>
                        ) : isArchived ? (
                          <Badge variant="sand">آرشیوشده</Badge>
                        ) : null}
                        <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                          نسخه {formatNumberFa(area.serverRevision)}
                        </span>
                      </div>
                      {area.description ? (
                        <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                          {area.description}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isDeleted ? (
                      <Button
                        variant="moss"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleRestore(area)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>بازیابی</span>
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => setEditingArea(area)}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>ویرایش</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleArchiveToggle(area)}
                        >
                          {isArchived ? (
                            <>
                              <ArchiveRestore
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>خروج از آرشیو</span>
                            </>
                          ) : (
                            <>
                              <Archive
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>آرشیو</span>
                            </>
                          )}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleSoftDelete(area)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>حذف</span>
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
        open={editingArea !== null}
        onOpenChange={(open) => {
          if (!open && busyId === null) {
            setEditingArea(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ویرایش حوزه زندگی</DialogTitle>
            <DialogDescription>
              تغییر نام، رنگ یا توضیحات حوزه با کنترل تداخل نام
            </DialogDescription>
          </DialogHeader>
          {editingArea ? (
            <EditLifeAreaDialogBody
              key={`${editingArea.id}-${editingArea.serverRevision}`}
              area={editingArea}
              isSubmitting={busyId === editingArea.id}
              onClose={() => setEditingArea(null)}
              onSave={handleSaveEdit}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
