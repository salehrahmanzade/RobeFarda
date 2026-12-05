import { ApiClientError } from "@/components/lib/api-client";
import type {
  ActivityRecord,
  GoalWithProgressRecord,
  HabitOverviewRecord,
  MilestoneWithProgressRecord,
  ProjectWithProgressRecord,
  RelationLinkRecord,
  RoadmapWithProgressRecord,
} from "@/components/lib/api-client";
import type {
  ActivityTypeDto,
  GoalStatusDto,
  ProgressModeDto,
} from "@/shared/contracts";
import {
  DEFAULT_TIMEZONE,
  formatJalaliDate,
  toPersianDigits,
} from "@/shared/date-time";

export type ProjectFilterTab = "active" | "paused_completed" | "archived_deleted";

export interface ProjectEntityRelations {
  readonly goalLinks: readonly RelationLinkRecord[];
  readonly milestoneLinks: readonly RelationLinkRecord[];
  readonly activityLinks: readonly RelationLinkRecord[];
}

export interface ProjectsWorkspaceData {
  readonly projects: readonly ProjectWithProgressRecord[];
  readonly goals: readonly GoalWithProgressRecord[];
  readonly roadmaps: readonly RoadmapWithProgressRecord[];
  readonly milestones: readonly MilestoneWithProgressRecord[];
  readonly activities: readonly ActivityRecord[];
  readonly habitOverviewById: Readonly<Record<string, HabitOverviewRecord>>;
}

export const PROJECT_STATUS_LABELS: Readonly<Record<GoalStatusDto, string>> = {
  active: "فعال",
  on_hold: "متوقف",
  completed: "تکمیل‌شده",
  cancelled: "لغوشده",
};

export const PROJECT_STATUS_BADGE_VARIANT: Readonly<
  Record<GoalStatusDto, "sage" | "sand" | "forest" | "clay">
> = {
  active: "sage",
  on_hold: "sand",
  completed: "forest",
  cancelled: "clay",
};

export const PROGRESS_MODE_LABELS: Readonly<Record<ProgressModeDto, string>> = {
  automatic: "خودکار بدون تکرار",
  weighted_automatic: "وزن‌دار",
  manual: "دستی",
};

export const ACTIVITY_TYPE_LABELS: Readonly<Record<ActivityTypeDto, string>> = {
  todo: "کار",
  task: "برنامه زمان‌دار",
  habit: "عادت",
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

export function filterProjectsByTab(
  projects: readonly ProjectWithProgressRecord[],
  tab: ProjectFilterTab,
): readonly ProjectWithProgressRecord[] {
  switch (tab) {
    case "active":
      return projects.filter(
        (p) => !p.deletedAt && !p.archivedAt && p.status === "active",
      );
    case "paused_completed":
      return projects.filter(
        (p) =>
          !p.deletedAt &&
          !p.archivedAt &&
          (p.status === "on_hold" ||
            p.status === "completed" ||
            p.status === "cancelled"),
      );
    case "archived_deleted":
      return projects.filter(
        (p) => p.deletedAt !== null || p.archivedAt !== null,
      );
  }
}

export function getProjectsApiErrorMessage(err: unknown): {
  readonly title: string;
  readonly description?: string;
} {
  if (err instanceof ApiClientError) {
    switch (err.code) {
      case "INVALID_WEIGHT_SUM":
        return {
          title: "مجموع وزن‌ها نامعتبر است",
          description:
            "در حالت وزن‌دار، در صورت تعیین وزن برای یک مورد، همه زیرمجموعه‌های فعال باید وزن مثبت داشته باشند و مجموع وزن‌ها ۱۰۰ شود.",
        };
      case "VERSION_CONFLICT":
        return {
          title: "تغییر هم‌زمان رخ داده است",
          description:
            "این پروژه به‌تازگی ویرایش شده است. اطلاعات بازخوانی شد؛ لطفاً دوباره تلاش کنید.",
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
          title: "اطلاعات واردشده معتبر نیست",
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
