import { ApiClientError } from "@/components/lib/api-client";
import type {
  ActivityRecord,
  GoalWithProgressRecord,
  HabitOverviewRecord,
  LifeAreaRecord,
  MilestoneWithProgressRecord,
  ProjectWithProgressRecord,
  RelationLinkRecord,
  RoadmapWithProgressRecord,
  VisionRecord,
} from "@/components/lib/api-client";
import type {
  GoalStatusDto,
  MilestoneCompletionModeDto,
  MilestoneStatusDto,
  ProgressModeDto,
} from "@/shared/contracts";
import {
  DEFAULT_TIMEZONE,
  formatJalaliDate,
  toPersianDigits,
} from "@/shared/date-time";

export type GoalFilterTab = "active" | "completed_on_hold" | "archived_deleted";

export type GoalInspectorSelection =
  | { readonly kind: "goal"; readonly id: string }
  | { readonly kind: "roadmap"; readonly id: string }
  | { readonly kind: "milestone"; readonly id: string };

export interface GoalEntityRelations {
  readonly lifeAreaIds: readonly string[];
  readonly visionIds: readonly string[];
  readonly projectLinks: readonly RelationLinkRecord[];
  readonly activityLinks: readonly RelationLinkRecord[];
}

export interface MilestoneEntityRelations {
  readonly projectLinks: readonly RelationLinkRecord[];
  readonly activityLinks: readonly RelationLinkRecord[];
}

export interface GoalsWorkspaceData {
  readonly goals: readonly GoalWithProgressRecord[];
  readonly roadmaps: readonly RoadmapWithProgressRecord[];
  readonly milestones: readonly MilestoneWithProgressRecord[];
  readonly visions: readonly VisionRecord[];
  readonly lifeAreas: readonly LifeAreaRecord[];
  readonly projects: readonly ProjectWithProgressRecord[];
  readonly activities: readonly ActivityRecord[];
  readonly habitOverviewById: Readonly<Record<string, HabitOverviewRecord>>;
}

export const GOAL_STATUS_LABELS: Readonly<Record<GoalStatusDto, string>> = {
  active: "فعال",
  on_hold: "متوقف",
  completed: "تکمیل‌شده",
  cancelled: "لغوشده",
};

export const MILESTONE_STATUS_LABELS: Readonly<
  Record<MilestoneStatusDto, string>
> = {
  active: "در جریان",
  completed: "تکمیل‌شده",
};

export const PROGRESS_MODE_LABELS: Readonly<Record<ProgressModeDto, string>> = {
  automatic: "خودکار بدون تکرار",
  weighted_automatic: "وزن‌دار",
  manual: "دستی",
};

export const MILESTONE_COMPLETION_MODE_LABELS: Readonly<
  Record<MilestoneCompletionModeDto, string>
> = {
  automatic: "خودکار",
  manual: "دستی",
  hybrid: "ترکیبی",
};

export const GOAL_STATUS_BADGE_VARIANT: Readonly<
  Record<
    GoalStatusDto,
    "sage" | "sand" | "forest" | "clay"
  >
> = {
  active: "sage",
  on_hold: "sand",
  completed: "forest",
  cancelled: "clay",
};

export function formatPercentFa(value: number): string {
  const rounded = Math.round(Math.min(100, Math.max(0, value)));
  return `${toPersianDigits(rounded)}٪`;
}

export function formatNumberFa(value: number): string {
  return toPersianDigits(value);
}

export function formatJalaliShort(isoOrNull: string | null): string | null {
  if (!isoOrNull) return null;
  const parsed = new Date(isoOrNull);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatJalaliDate(parsed, DEFAULT_TIMEZONE, { style: "medium" });
}

export function getProgressIndicatorClass(progress: number): string {
  if (progress >= 85) {
    return "bg-[var(--brand-primary)]";
  }
  if (progress >= 40) {
    return "bg-[var(--accent-sprout)]";
  }
  if (progress > 0) {
    return "bg-[var(--accent-leaf)]";
  }
  return "bg-[var(--text-muted)]/40";
}

export function getLifeAreaPillVariant(
  index: number,
): "sage" | "sky" | "sand" | "lavender" {
  const variants = ["sage", "sky", "sand", "lavender"] as const;
  return variants[index % variants.length] ?? "sage";
}

export function filterGoalsByTab(
  goals: readonly GoalWithProgressRecord[],
  tab: GoalFilterTab,
): readonly GoalWithProgressRecord[] {
  switch (tab) {
    case "active":
      return goals.filter(
        (g) => !g.deletedAt && !g.archivedAt && g.status === "active",
      );
    case "completed_on_hold":
      return goals.filter(
        (g) =>
          !g.deletedAt &&
          !g.archivedAt &&
          (g.status === "completed" ||
            g.status === "on_hold" ||
            g.status === "cancelled"),
      );
    case "archived_deleted":
      return goals.filter(
        (g) => g.deletedAt !== null || g.archivedAt !== null,
      );
  }
}

export function getGoalsApiErrorMessage(err: unknown): {
  readonly title: string;
  readonly description?: string;
} {
  if (err instanceof ApiClientError) {
    switch (err.code) {
      case "INVALID_WEIGHT_SUM":
        return {
          title: "مجموع وزن‌ها نامعتبر است",
          description:
            "در حالت وزن‌دار، اگر برای یک مورد وزن تعیین می‌کنید، همه زیرمجموعه‌های فعال باید وزن مثبت داشته باشند و مجموع وزن‌ها دقیقاً ۱۰۰ باشد.",
        };
      case "VERSION_CONFLICT":
        return {
          title: "تغییر هم‌زمان تشخیص داده شد",
          description:
            "اطلاعات این مورد به‌تازگی تغییر کرده است. فهرست بازخوانی شد؛ لطفاً دوباره تلاش کنید.",
        };
      case "INVALID_LIFECYCLE_TRANSITION":
        return {
          title: "تغییر وضعیت مجاز نیست",
          description:
            "وضعیت عادت از طریق چک‌این روزانه ثبت می‌شود و تغییر مستقیم به «تکمیل‌شده» مجاز نیست.",
        };
      case "FUTURE_CHECKIN_NOT_ALLOWED":
        return {
          title: "ثبت برای تاریخ آینده مجاز نیست",
          description: "ثبت چک‌این فقط تا تاریخ امروز مجاز است.",
        };
      case "DUPLICATE_CHECKIN":
        return {
          title: "ثبت تکراری",
          description: "برای این عادت در این تاریخ از قبل ثبت فعال وجود دارد.",
        };
      case "VALIDATION_ERROR":
        return {
          title: "مقادیر واردشده معتبر نیستند",
          description: err.message,
        };
      case "NOT_FOUND":
        return {
          title: "مورد درخواستی یافت نشد",
          description: err.message,
        };
      case "NETWORK_ERROR":
        return {
          title: "خطا در ارتباط با سرور",
          description: "اتصال به سرور LifeOS برقرار نشد.",
        };
      default:
        return {
          title: "خطا در انجام عملیات",
          description: err.message,
        };
    }
  }
  if (err instanceof Error) {
    return { title: "خطای غیرمنتظره", description: err.message };
  }
  return { title: "خطای غیرمنتظره رخ داد" };
}
