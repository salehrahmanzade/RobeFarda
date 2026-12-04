import { DEFAULT_TIMEZONE } from "../../shared/date-time";
import { DEFAULT_SORT_KEY } from "../../shared/sort-key";
import { ValidationError } from "../errors";

export type CalendarPreference = "gregorian" | "jalali";

export interface AppUser {
  readonly id: string;
  readonly email: string | null;
  readonly displayName: string | null;
  readonly timezone: string;
  readonly locale: string;
  readonly calendarPreference: CalendarPreference;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface LifeArea {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly description: string | null;
  readonly isSystem: boolean;
  readonly sortKey: string;
  readonly color: string | null;
  readonly icon: string | null;
  readonly archivedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly clientModifiedAt: Date | null;
  readonly serverRevision: number;
}

export interface Tag {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly color: string | null;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly clientModifiedAt: Date | null;
  readonly serverRevision: number;
}

export interface CreateLifeAreaEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly description?: string | null;
  readonly isSystem?: boolean;
  readonly sortKey?: string;
  readonly color?: string | null;
  readonly icon?: string | null;
  readonly clientModifiedAt?: Date | null;
  readonly now: Date;
}

export function createLifeAreaEntity(params: CreateLifeAreaEntityParams): LifeArea {
  const trimmedName = params.name.trim();
  if (trimmedName.length === 0) {
    throw new ValidationError("LifeArea name cannot be empty", {
      details: { field: "name" },
    });
  }
  return {
    id: params.id,
    userId: params.userId,
    name: trimmedName,
    description: params.description ?? null,
    isSystem: params.isSystem ?? false,
    sortKey: params.sortKey ?? DEFAULT_SORT_KEY,
    color: params.color ?? null,
    icon: params.icon ?? null,
    archivedAt: null,
    deletedAt: null,
    createdAt: params.now,
    updatedAt: params.now,
    clientModifiedAt: params.clientModifiedAt ?? null,
    serverRevision: 1,
  };
}

export interface CreateTagEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly color?: string | null;
  readonly clientModifiedAt?: Date | null;
  readonly now: Date;
}

export function createTagEntity(params: CreateTagEntityParams): Tag {
  const trimmedName = params.name.trim();
  if (trimmedName.length === 0) {
    throw new ValidationError("Tag name cannot be empty", {
      details: { field: "name" },
    });
  }
  return {
    id: params.id,
    userId: params.userId,
    name: trimmedName,
    color: params.color ?? null,
    deletedAt: null,
    createdAt: params.now,
    updatedAt: params.now,
    clientModifiedAt: params.clientModifiedAt ?? null,
    serverRevision: 1,
  };
}

export function createDefaultAppUser(
  id: string,
  now: Date,
  overrides?: Partial<Omit<AppUser, "id" | "createdAt" | "updatedAt">>,
): AppUser {
  return {
    id,
    email: overrides?.email ?? null,
    displayName: overrides?.displayName ?? null,
    timezone: overrides?.timezone ?? DEFAULT_TIMEZONE,
    locale: overrides?.locale ?? "fa-IR",
    calendarPreference: overrides?.calendarPreference ?? "jalali",
    createdAt: now,
    updatedAt: now,
  };
}

export function isSystemLifeArea(lifeArea: Pick<LifeArea, "isSystem">): boolean {
  return lifeArea.isSystem;
}
