import type {
  ActivityDto,
  ActivityQuery,
  ActivityStepDto,
  CancelRecurringFollowingInput,
  ConvertActivityTypeInput,
  ConvertNoteToActivityInput,
  CreateActivityInput,
  CreateActivityStepInput,
  CreateGoalInput,
  CreateLifeAreaInput,
  CreateMilestoneInput,
  CreateNoteInput,
  CreateProjectInput,
  CreateRecurringGroupInput,
  CreateRoadmapInput,
  CreateTagInput,
  CreateTimeBlockInput,
  CreateTimeEntryInput,
  CreateVisionInput,
  DeleteHabitCheckinInput,
  EditRecurringFollowingInput,
  GenerateRecurringOccurrencesInput,
  GoalDto,
  GoalQuery,
  HabitCheckinDto,
  HabitDaySummaryDto,
  HabitOverviewDto,
  HabitOverviewQueryInput,
  HabitReportDto,
  HabitReportQueryInput,
  HabitTargetVersionDto,
  LifeAreaDto,
  LifeAreaQuery,
  LinkRelationInput,
  ListHabitCheckinsQueryInput,
  ListRecurringGroupsQueryInput,
  MilestoneDto,
  MilestoneQuery,
  NoteDto,
  NoteQuery,
  PlannerDto,
  PlannerQueryInput,
  PlannerTimeBlockDto,
  ProgressResponse,
  ProjectDto,
  ProjectQuery,
  RecordHabitCheckinInput,
  RecurrenceRuleVersionDto,
  RecurringActivityGroupDto,
  RecurringGroupWithDetailsDto,
  RelationKindDto,
  RelationLinkDto,
  RevisionActionInput,
  RoadmapDto,
  RoadmapQuery,
  StopRecurringGroupInput,
  TagDto,
  TagQuery,
  TimeBlockDto,
  TimeEntriesDto,
  TimeEntryDto,
  TimeEntryActionInput,
  TimeEntryQueryInput,
  UnlinkRelationInput,
  UpdateActivityInput,
  UpdateActivityStepInput,
  UpdateGoalInput,
  UpdateLifeAreaInput,
  UpdateMilestoneInput,
  UpdateNoteInput,
  UpdateProjectInput,
  UpdateRoadmapInput,
  UpdateTagInput,
  UpdateTimeBlockInput,
  UpdateVisionInput,
  VisionDto,
  VisionQuery,
} from "../contracts";
import type { RelationBatchInput } from "../contracts/relations";
import type { ApiResponse } from "../utils/api-response";

/**
 * Recursively maps `Date` fields in contract DTOs to ISO strings as serialized over JSON HTTP responses.
 */
export type JsonSerialized<T> = T extends Date
  ? string
  : T extends Array<infer U>
    ? JsonSerialized<U>[]
    : T extends ReadonlyArray<infer U>
      ? readonly JsonSerialized<U>[]
      : T extends Record<string, unknown>
        ? { readonly [K in keyof T]: JsonSerialized<T[K]> }
        : T;

export type ProgressRecord = JsonSerialized<ProgressResponse>;
export type LifeAreaRecord = JsonSerialized<LifeAreaDto>;
export type TagRecord = JsonSerialized<TagDto>;
export type VisionRecord = JsonSerialized<VisionDto>;
export type GoalRecord = JsonSerialized<GoalDto>;
export type GoalWithProgressRecord = GoalRecord & {
  readonly progress: ProgressRecord;
};
export type RoadmapRecord = JsonSerialized<RoadmapDto>;
export type RoadmapWithProgressRecord = RoadmapRecord & {
  readonly progress: ProgressRecord;
};
export type MilestoneRecord = JsonSerialized<MilestoneDto>;
export type MilestoneWithProgressRecord = MilestoneRecord & {
  readonly progress: ProgressRecord;
};
export type ProjectRecord = JsonSerialized<ProjectDto>;
export type ProjectWithProgressRecord = ProjectRecord & {
  readonly progress: ProgressRecord;
};
export type ActivityRecord = JsonSerialized<ActivityDto>;
export type PlannerRecord = JsonSerialized<PlannerDto>;
export type PlannerTimeBlockRecord = JsonSerialized<PlannerTimeBlockDto>;
export type TimeBlockRecord = JsonSerialized<TimeBlockDto>;
export type TimeEntryRecord = JsonSerialized<TimeEntryDto>;
export type TimeEntriesRecord = JsonSerialized<TimeEntriesDto>;
export type ActivityStepRecord = JsonSerialized<ActivityStepDto>;
export type HabitCheckinRecord = JsonSerialized<HabitCheckinDto>;
export type HabitDaySummaryRecord = JsonSerialized<HabitDaySummaryDto>;
export type HabitOverviewRecord = JsonSerialized<HabitOverviewDto>;
export type HabitTargetVersionRecord = JsonSerialized<HabitTargetVersionDto>;
export type RecurringActivityGroupRecord =
  JsonSerialized<RecurringActivityGroupDto>;
export type RecurrenceRuleVersionRecord =
  JsonSerialized<RecurrenceRuleVersionDto>;
export type RecurringGroupWithDetailsRecord =
  JsonSerialized<RecurringGroupWithDetailsDto>;
export type NoteRecord = JsonSerialized<NoteDto>;
export type RelationLinkRecord = JsonSerialized<RelationLinkDto>;

export interface GenerateRecurringOccurrencesResultRecord {
  readonly group: RecurringActivityGroupRecord;
  readonly createdOccurrences: readonly ActivityRecord[];
  readonly occurrences: readonly ActivityRecord[];
}

export interface CancelOrStopRecurringGroupResultRecord {
  readonly group: RecurringActivityGroupRecord;
  readonly cancelledActivities: readonly ActivityRecord[];
}

export interface RecordHabitCheckinResult {
  readonly checkin: HabitCheckinRecord;
  readonly overview: HabitOverviewRecord;
}

export interface HabitCheckinsListResult {
  readonly checkins: readonly HabitCheckinRecord[];
  readonly overview: HabitOverviewRecord;
}

export interface ConvertActivityTypeRecord {
  readonly previousActivity: ActivityRecord;
  readonly createdActivity: ActivityRecord;
}

export interface ConvertNoteToActivityRecord {
  readonly note: NoteRecord;
  readonly activity: ActivityRecord;
}

export interface HealthStatusRecord {
  readonly status: "ok";
  readonly database: "connected";
  readonly tablesCount: number;
  readonly timestamp: string;
}

export interface ActivityStepsQuery {
  readonly includeDeleted?: boolean;
}

export interface ListRelationsQuery {
  readonly relationKind: RelationKindDto;
  readonly sourceId?: string;
  readonly targetId?: string;
  readonly includeDeleted?: boolean;
}

export interface ApiRequestOptions {
  readonly signal?: AbortSignal;
  readonly headers?: Readonly<Record<string, string>>;
}

export interface ApiClientConfig {
  readonly baseUrl?: string;
  readonly defaultHeaders?: Readonly<Record<string, string>>;
  readonly fetchImpl?: typeof fetch;
}

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(params: {
    readonly code: string;
    readonly message: string;
    readonly status: number;
    readonly details?: Record<string, unknown>;
    readonly cause?: unknown;
  }) {
    super(params.message, params.cause !== undefined ? { cause: params.cause } : undefined);
    this.name = "ApiClientError";
    this.code = params.code;
    this.status = params.status;
    this.details = params.details;
  }
}

function buildQueryString(query?: object): string {
  if (!query) return "";
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      searchParams.set(key, String(value));
    }
  }
  const serialized = searchParams.toString();
  return serialized.length > 0 ? `?${serialized}` : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isApiEnvelope<TData>(value: unknown): value is ApiResponse<TData> {
  if (!isRecord(value) || typeof value.ok !== "boolean") {
    return false;
  }
  if (value.ok === true) {
    return "data" in value;
  }
  return isRecord(value.error) && typeof value.error.code === "string";
}

export function createApiClient(config: ApiClientConfig = {}) {
  const baseUrl = (config.baseUrl ?? "/api/v1").replace(/\/+$/, "");
  const defaultHeaders = config.defaultHeaders ?? {};
  const fetchFn = config.fetchImpl ?? globalThis.fetch;

  async function request<TData>(params: {
    readonly method: "GET" | "POST" | "PATCH" | "DELETE";
    readonly path: string;
    readonly query?: object;
    readonly body?: unknown;
    readonly options?: ApiRequestOptions;
  }): Promise<TData> {
    const url = `${baseUrl}${params.path}${buildQueryString(params.query)}`;
    const hasBody = params.body !== undefined;

    const headers: Record<string, string> = {
      Accept: "application/json",
      ...defaultHeaders,
      ...(params.options?.headers ?? {}),
    };
    if (hasBody && !("Content-Type" in headers)) {
      headers["Content-Type"] = "application/json";
    }

    let response: Response;
    try {
      response = await fetchFn(url, {
        method: params.method,
        headers,
        body: hasBody ? JSON.stringify(params.body) : undefined,
        signal: params.options?.signal,
        cache: "no-store",
      });
    } catch (err) {
      throw new ApiClientError({
        code: "NETWORK_ERROR",
        message: "Failed to communicate with the LifeOS API server",
        status: 0,
        cause: err,
      });
    }

    let parsedJson: unknown;
    try {
      const text = await response.text();
      parsedJson = text.trim().length > 0 ? JSON.parse(text) : null;
    } catch (err) {
      throw new ApiClientError({
        code: "INVALID_RESPONSE",
        message: `Server returned invalid JSON (HTTP ${response.status})`,
        status: response.status,
        cause: err,
      });
    }

    if (isApiEnvelope<TData>(parsedJson)) {
      if (parsedJson.ok) {
        if (!response.ok) {
          throw new ApiClientError({
            code: "HTTP_ERROR",
            message: `Unexpected HTTP status ${response.status}`,
            status: response.status,
          });
        }
        return parsedJson.data;
      }

      throw new ApiClientError({
        code: parsedJson.error.code,
        message: parsedJson.error.message,
        status: response.status,
        details: parsedJson.error.details,
      });
    }

    throw new ApiClientError({
      code: response.ok ? "INVALID_RESPONSE" : "HTTP_ERROR",
      message: response.statusText || `HTTP request failed with status ${response.status}`,
      status: response.status,
    });
  }

  function buildEntityCrud<
    TListItem,
    TGetItem,
    TCreated,
    TUpdated,
    TDeleted,
    TQuery extends object,
    TCreateInput,
    TUpdateInput,
  >(resourcePath: string) {
    return {
      list: (query?: Partial<TQuery>, options?: ApiRequestOptions) =>
        request<TListItem[]>({
          method: "GET",
          path: resourcePath,
          query,
          options,
        }),
      get: (id: string, options?: ApiRequestOptions) =>
        request<TGetItem>({
          method: "GET",
          path: `${resourcePath}/${encodeURIComponent(id)}`,
          options,
        }),
      create: (input: TCreateInput, options?: ApiRequestOptions) =>
        request<TCreated>({
          method: "POST",
          path: resourcePath,
          body: input,
          options,
        }),
      update: (id: string, input: TUpdateInput, options?: ApiRequestOptions) =>
        request<TUpdated>({
          method: "PATCH",
          path: `${resourcePath}/${encodeURIComponent(id)}`,
          body: input,
          options,
        }),
      delete: (
        id: string,
        input?: RevisionActionInput,
        options?: ApiRequestOptions,
      ) =>
        request<TDeleted>({
          method: "DELETE",
          path: `${resourcePath}/${encodeURIComponent(id)}`,
          body: input,
          options,
        }),
      archive: (
        id: string,
        input?: RevisionActionInput,
        options?: ApiRequestOptions,
      ) =>
        request<TUpdated>({
          method: "POST",
          path: `${resourcePath}/${encodeURIComponent(id)}/archive`,
          body: input,
          options,
        }),
      unarchive: (
        id: string,
        input?: RevisionActionInput,
        options?: ApiRequestOptions,
      ) =>
        request<TUpdated>({
          method: "POST",
          path: `${resourcePath}/${encodeURIComponent(id)}/unarchive`,
          body: input,
          options,
        }),
      restore: (
        id: string,
        input?: RevisionActionInput,
        options?: ApiRequestOptions,
      ) =>
        request<TUpdated>({
          method: "POST",
          path: `${resourcePath}/${encodeURIComponent(id)}/restore`,
          body: input,
          options,
        }),
    };
  }

  return {
    timeEntries: {
      list(query: TimeEntryQueryInput = {}, options?: ApiRequestOptions) {
        return request<TimeEntriesRecord>({ method: "GET", path: "/time-entries", query, options });
      },
      create(body: CreateTimeEntryInput) {
        return request<TimeEntryRecord>({ method: "POST", path: "/time-entries", body });
      },
      action(id: string, body: TimeEntryActionInput) {
        return request<TimeEntryRecord>({ method: "PATCH", path: `/time-entries/${encodeURIComponent(id)}`, body });
      },
      softDelete(id: string, body: RevisionActionInput) {
        return request<TimeEntryRecord>({ method: "DELETE", path: `/time-entries/${encodeURIComponent(id)}`, body });
      },
      restore(id: string, body: RevisionActionInput) {
        return request<TimeEntryRecord>({ method: "POST", path: `/time-entries/${encodeURIComponent(id)}/restore`, body });
      },
    },
    planner: {
      get(query: PlannerQueryInput, options?: ApiRequestOptions) {
        return request<PlannerRecord>({ method: "GET", path: "/planner", query, options });
      },
    },
    timeBlocks: {
      get(id: string, options?: ApiRequestOptions) {
        return request<TimeBlockRecord>({ method: "GET", path: `/time-blocks/${encodeURIComponent(id)}`, options });
      },
      create(body: CreateTimeBlockInput) {
        return request<TimeBlockRecord>({ method: "POST", path: "/time-blocks", body });
      },
      update(id: string, body: UpdateTimeBlockInput) {
        return request<TimeBlockRecord>({ method: "PATCH", path: `/time-blocks/${encodeURIComponent(id)}`, body });
      },
      softDelete(id: string, body: RevisionActionInput) {
        return request<TimeBlockRecord>({ method: "DELETE", path: `/time-blocks/${encodeURIComponent(id)}`, body });
      },
      restore(id: string, body: RevisionActionInput) {
        return request<TimeBlockRecord>({ method: "POST", path: `/time-blocks/${encodeURIComponent(id)}/restore`, body });
      },
    },
    knowledge: (revision?: string, options?: ApiRequestOptions) =>
      request<import("../contracts/knowledge").KnowledgeWorld | null>({ method: "GET", path: "/knowledge", query: { revision }, options }),
    health: (options?: ApiRequestOptions) =>
      request<HealthStatusRecord>({
        method: "GET",
        path: "/health",
        options,
      }),

    lifeAreas: buildEntityCrud<
      LifeAreaRecord,
      LifeAreaRecord,
      LifeAreaRecord,
      LifeAreaRecord,
      LifeAreaRecord,
      LifeAreaQuery,
      CreateLifeAreaInput,
      UpdateLifeAreaInput
    >("/life-areas"),

    tags: {
      list: (query?: Partial<TagQuery>, options?: ApiRequestOptions) =>
        request<TagRecord[]>({
          method: "GET",
          path: "/tags",
          query,
          options,
        }),
      get: (id: string, options?: ApiRequestOptions) =>
        request<TagRecord>({
          method: "GET",
          path: `/tags/${encodeURIComponent(id)}`,
          options,
        }),
      create: (input: CreateTagInput, options?: ApiRequestOptions) =>
        request<TagRecord>({
          method: "POST",
          path: "/tags",
          body: input,
          options,
        }),
      update: (
        id: string,
        input: UpdateTagInput,
        options?: ApiRequestOptions,
      ) =>
        request<TagRecord>({
          method: "PATCH",
          path: `/tags/${encodeURIComponent(id)}`,
          body: input,
          options,
        }),
      delete: (
        id: string,
        input?: RevisionActionInput,
        options?: ApiRequestOptions,
      ) =>
        request<TagRecord>({
          method: "DELETE",
          path: `/tags/${encodeURIComponent(id)}`,
          body: input,
          options,
        }),
      restore: (
        id: string,
        input?: RevisionActionInput,
        options?: ApiRequestOptions,
      ) =>
        request<TagRecord>({
          method: "POST",
          path: `/tags/${encodeURIComponent(id)}/restore`,
          body: input,
          options,
        }),
    },

    visions: buildEntityCrud<
      VisionRecord,
      VisionRecord,
      VisionRecord,
      VisionRecord,
      VisionRecord,
      VisionQuery,
      CreateVisionInput,
      UpdateVisionInput
    >("/visions"),

    goals: buildEntityCrud<
      GoalWithProgressRecord,
      GoalWithProgressRecord,
      GoalRecord,
      GoalRecord,
      GoalRecord,
      GoalQuery,
      CreateGoalInput,
      UpdateGoalInput
    >("/goals"),

    roadmaps: buildEntityCrud<
      RoadmapWithProgressRecord,
      RoadmapWithProgressRecord,
      RoadmapRecord,
      RoadmapRecord,
      RoadmapRecord,
      RoadmapQuery,
      CreateRoadmapInput,
      UpdateRoadmapInput
    >("/roadmaps"),

    milestones: buildEntityCrud<
      MilestoneWithProgressRecord,
      MilestoneWithProgressRecord,
      MilestoneRecord,
      MilestoneRecord,
      MilestoneRecord,
      MilestoneQuery,
      CreateMilestoneInput,
      UpdateMilestoneInput
    >("/milestones"),

    projects: buildEntityCrud<
      ProjectWithProgressRecord,
      ProjectWithProgressRecord,
      ProjectRecord,
      ProjectRecord,
      ProjectRecord,
      ProjectQuery,
      CreateProjectInput,
      UpdateProjectInput
    >("/projects"),

    activities: {
      ...buildEntityCrud<
        ActivityRecord,
        ActivityRecord,
        ActivityRecord,
        ActivityRecord,
        ActivityRecord,
        ActivityQuery,
        CreateActivityInput,
        UpdateActivityInput
      >("/activities"),

      habitTargets(id: string, options?: ApiRequestOptions) {
        return request<readonly HabitTargetVersionRecord[]>({
          method: "GET", path: `/activities/${encodeURIComponent(id)}/habit-targets`, options,
        });
      },
      habitReport(id: string, query: HabitReportQueryInput, options?: ApiRequestOptions) {
        return request<HabitReportDto>({
          method: "GET", path: `/activities/${encodeURIComponent(id)}/habit-report`, query, options,
        });
      },
      convertType: (
        id: string,
        input: ConvertActivityTypeInput,
        options?: ApiRequestOptions,
      ) =>
        request<ConvertActivityTypeRecord>({
          method: "POST",
          path: `/activities/${encodeURIComponent(id)}/convert-type`,
          body: input,
          options,
        }),

      steps: {
        list: (
          activityId: string,
          query?: ActivityStepsQuery,
          options?: ApiRequestOptions,
        ) =>
          request<ActivityStepRecord[]>({
            method: "GET",
            path: `/activities/${encodeURIComponent(activityId)}/steps`,
            query,
            options,
          }),
        create: (
          activityId: string,
          input: CreateActivityStepInput,
          options?: ApiRequestOptions,
        ) =>
          request<ActivityStepRecord>({
            method: "POST",
            path: `/activities/${encodeURIComponent(activityId)}/steps`,
            body: input,
            options,
          }),
        update: (
          activityId: string,
          stepId: string,
          input: UpdateActivityStepInput,
          options?: ApiRequestOptions,
        ) =>
          request<ActivityStepRecord>({
            method: "PATCH",
            path: `/activities/${encodeURIComponent(activityId)}/steps/${encodeURIComponent(stepId)}`,
            body: input,
            options,
          }),
        delete: (
          activityId: string,
          stepId: string,
          input?: RevisionActionInput,
          options?: ApiRequestOptions,
        ) =>
          request<ActivityStepRecord>({
            method: "DELETE",
            path: `/activities/${encodeURIComponent(activityId)}/steps/${encodeURIComponent(stepId)}`,
            body: input,
            options,
          }),
        restore: (
          activityId: string,
          stepId: string,
          input?: RevisionActionInput,
          options?: ApiRequestOptions,
        ) =>
          request<ActivityStepRecord>({
            method: "POST",
            path: `/activities/${encodeURIComponent(activityId)}/steps/${encodeURIComponent(stepId)}/restore`,
            body: input,
            options,
          }),
      },

      checkins: {
        list: (
          activityId: string,
          query?: ListHabitCheckinsQueryInput,
          options?: ApiRequestOptions,
        ) =>
          request<HabitCheckinsListResult>({
            method: "GET",
            path: `/activities/${encodeURIComponent(activityId)}/checkins`,
            query,
            options,
          }),
        record: (
          activityId: string,
          input: RecordHabitCheckinInput,
          options?: ApiRequestOptions,
        ) =>
          request<RecordHabitCheckinResult>({
            method: "POST",
            path: `/activities/${encodeURIComponent(activityId)}/checkins`,
            body: input,
            options,
          }),
        delete: (
          activityId: string,
          checkinId: string,
          input?: DeleteHabitCheckinInput,
          options?: ApiRequestOptions,
        ) =>
          request<HabitCheckinRecord>({
            method: "DELETE",
            path: `/activities/${encodeURIComponent(activityId)}/checkins/${encodeURIComponent(checkinId)}`,
            body: input,
            options,
          }),
        restore: (
          activityId: string,
          checkinId: string,
          input?: RevisionActionInput,
          options?: ApiRequestOptions,
        ) =>
          request<HabitCheckinRecord>({
            method: "POST",
            path: `/activities/${encodeURIComponent(activityId)}/checkins/${encodeURIComponent(checkinId)}/restore`,
            body: input,
            options,
          }),
      },
    },

    habits: {
      overview: (
        query?: HabitOverviewQueryInput,
        options?: ApiRequestOptions,
      ) =>
        request<HabitOverviewRecord[]>({
          method: "GET",
          path: "/habits/overview",
          query,
          options,
        }),
    },

    recurrenceGroups: {
      list: (
        query?: Partial<ListRecurringGroupsQueryInput>,
        options?: ApiRequestOptions,
      ) =>
        request<RecurringActivityGroupRecord[]>({
          method: "GET",
          path: "/recurrence-groups",
          query,
          options,
        }),
      create: (
        input: CreateRecurringGroupInput,
        options?: ApiRequestOptions,
      ) =>
        request<RecurringGroupWithDetailsRecord>({
          method: "POST",
          path: "/recurrence-groups",
          body: input,
          options,
        }),
      get: (id: string, options?: ApiRequestOptions) =>
        request<RecurringGroupWithDetailsRecord>({
          method: "GET",
          path: `/recurrence-groups/${encodeURIComponent(id)}`,
          options,
        }),
      generate: (
        id: string,
        input?: GenerateRecurringOccurrencesInput,
        options?: ApiRequestOptions,
      ) =>
        request<GenerateRecurringOccurrencesResultRecord>({
          method: "POST",
          path: `/recurrence-groups/${encodeURIComponent(id)}/generate`,
          body: input,
          options,
        }),
      editFollowing: (
        id: string,
        input: EditRecurringFollowingInput,
        options?: ApiRequestOptions,
      ) =>
        request<RecurringGroupWithDetailsRecord>({
          method: "POST",
          path: `/recurrence-groups/${encodeURIComponent(id)}/edit-following`,
          body: input,
          options,
        }),
      cancelFollowing: (
        id: string,
        input: CancelRecurringFollowingInput,
        options?: ApiRequestOptions,
      ) =>
        request<CancelOrStopRecurringGroupResultRecord>({
          method: "POST",
          path: `/recurrence-groups/${encodeURIComponent(id)}/cancel-following`,
          body: input,
          options,
        }),
      stop: (
        id: string,
        input?: StopRecurringGroupInput,
        options?: ApiRequestOptions,
      ) =>
        request<CancelOrStopRecurringGroupResultRecord>({
          method: "POST",
          path: `/recurrence-groups/${encodeURIComponent(id)}/stop`,
          body: input,
          options,
        }),
      delete: (
        id: string,
        input?: RevisionActionInput,
        options?: ApiRequestOptions,
      ) =>
        request<RecurringActivityGroupRecord>({
          method: "DELETE",
          path: `/recurrence-groups/${encodeURIComponent(id)}`,
          body: input,
          options,
        }),
      restore: (
        id: string,
        input?: RevisionActionInput,
        options?: ApiRequestOptions,
      ) =>
        request<RecurringActivityGroupRecord>({
          method: "POST",
          path: `/recurrence-groups/${encodeURIComponent(id)}/restore`,
          body: input,
          options,
        }),
    },

    notes: {
      ...buildEntityCrud<
        NoteRecord,
        NoteRecord,
        NoteRecord,
        NoteRecord,
        NoteRecord,
        NoteQuery,
        CreateNoteInput,
        UpdateNoteInput
      >("/notes"),

      convertToActivity: (
        id: string,
        input?: ConvertNoteToActivityInput,
        options?: ApiRequestOptions,
      ) =>
        request<ConvertNoteToActivityRecord>({
          method: "POST",
          path: `/notes/${encodeURIComponent(id)}/convert-to-activity`,
          body: input,
          options,
        }),
    },

    relations: {
      async listBatch({ ids, ...input }: RelationBatchInput) {
        const links: RelationLinkRecord[] = [];
        for (let offset = 0; offset < ids.length; offset += 500) {
          const batch = await request<RelationLinkRecord[]>({
            method: "POST", path: "/relations/batch",
            body: { ...input, ids: ids.slice(offset, offset + 500) },
          });
          for (const link of batch) links.push(link);
        }
        return links;
      },
      list: (query: ListRelationsQuery, options?: ApiRequestOptions) =>
        request<RelationLinkRecord[]>({
          method: "GET",
          path: "/relations",
          query,
          options,
        }),
      link: (input: LinkRelationInput, options?: ApiRequestOptions) =>
        request<RelationLinkRecord>({
          method: "POST",
          path: "/relations/link",
          body: input,
          options,
        }),
      unlink: (input: UnlinkRelationInput, options?: ApiRequestOptions) =>
        request<RelationLinkRecord>({
          method: "POST",
          path: "/relations/unlink",
          body: input,
          options,
        }),
    },
  };
}

export const apiClient = createApiClient();
export type LifeOsApiClient = ReturnType<typeof createApiClient>;
