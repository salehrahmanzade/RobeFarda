import { describe, expect, it } from "vitest";
import type {
  ActivityRecord,
  RecurringActivityGroupRecord,
} from "@/components/lib/api-client";
import {
  createRecurringGroupSchema,
  editRecurringFollowingSchema,
} from "@/shared/contracts";
import {
  CALENDAR_SYSTEM_LABELS,
  OVERFLOW_POLICY_LABELS,
  RECURRENCE_FREQUENCY_LABELS,
  RECURRING_GROUP_STATE_LABELS,
  type RecurrenceFormState,
  buildCreateRecurringGroupInput,
  buildEditRecurringFollowingInput,
  createDefaultRecurrenceFormState,
  formatRecurrenceRuleSummaryFa,
  parseRecurrenceFormFromGroup,
  validateRecurrenceFormState,
} from "../recurrence-helpers";

function makeForm(
  overrides: Partial<RecurrenceFormState> = {},
): RecurrenceFormState {
  return {
    ...createDefaultRecurrenceFormState({
      title: "مرور هفتگی اهداف",
      activityType: "task",
      startDateIso: "2026-12-05",
      timezone: "Asia/Tehran",
    }),
    ...overrides,
  };
}

function makeGroupRecordFromForm(
  form: RecurrenceFormState,
): RecurringActivityGroupRecord {
  const created = buildCreateRecurringGroupInput(form);
  const parsed = createRecurringGroupSchema.parse(created);
  return {
    id: "00000000-0000-4000-8000-000000000101",
    userId: "00000000-0000-4000-8000-000000000099",
    title: parsed.title,
    activityType: parsed.activityType,
    recurrenceRule: parsed.recurrenceRule as unknown as Record<string, unknown>,
    ruleVersion: 1,
    calendarSystem: parsed.calendarSystem,
    monthDayOverflowPolicy: parsed.monthDayOverflowPolicy,
    timezone: parsed.timezone,
    startsAt: parsed.startsAt.toISOString(),
    endsAt: parsed.endsAt ? parsed.endsAt.toISOString() : null,
    generationUntil: "2027-02-03T06:00:00.000Z",
    state: "active",
    stoppedAt: null,
    archivedAt: null,
    deletedAt: null,
    createdAt: "2026-12-05T00:00:00.000Z",
    updatedAt: "2026-12-05T00:00:00.000Z",
    clientModifiedAt: null,
    serverRevision: 1,
  };
}

describe("recurrence-helpers", () => {
  it("exposes Persian label dictionaries for all recurrence enums", () => {
    expect(CALENDAR_SYSTEM_LABELS.jalali).toContain("شمسی");
    expect(CALENDAR_SYSTEM_LABELS.gregorian).toContain("میلادی");
    expect(OVERFLOW_POLICY_LABELS.skip).toContain("رد کردن");
    expect(OVERFLOW_POLICY_LABELS.clamp_last_day).toContain("آخرین روز");
    expect(RECURRENCE_FREQUENCY_LABELS.daily).toBe("روزانه");
    expect(RECURRENCE_FREQUENCY_LABELS.weekly).toBe("هفتگی");
    expect(RECURRENCE_FREQUENCY_LABELS.monthly).toBe("ماهانه");
    expect(RECURRENCE_FREQUENCY_LABELS.yearly).toBe("سالانه");
    expect(RECURRING_GROUP_STATE_LABELS.active).toBe("فعال");
    expect(RECURRING_GROUP_STATE_LABELS.stopped).toBe("متوقف‌شده");
    expect(RECURRING_GROUP_STATE_LABELS.archived).toBe("آرشیوشده");
  });

  it("builds valid Jalali monthly and yearly inputs with skip and clamp_last_day", () => {
    // 2026-03-21 is 1405-01-01 (1 Farvardin 1405) in Jalali
    const jalaliMonthly = buildCreateRecurringGroupInput(
      makeForm({
        title: "پرداخت قبض ماهانه",
        activityType: "todo",
        calendarSystem: "jalali",
        monthDayOverflowPolicy: "clamp_last_day",
        frequency: "monthly",
        monthDay: 31,
        month: null,
        startDateIso: "2026-03-21",
        localTime: "09:30",
        timezone: "Asia/Tehran",
      }),
    );

    const parsedMonthly = createRecurringGroupSchema.parse(jalaliMonthly);
    expect(parsedMonthly.calendarSystem).toBe("jalali");
    expect(parsedMonthly.monthDayOverflowPolicy).toBe("clamp_last_day");
    expect(parsedMonthly.startsAt.toISOString()).toBe("2026-03-21T06:00:00.000Z");
    expect(parsedMonthly.recurrenceRule.monthDay).toBe(31);
    expect(parsedMonthly.recurrenceRule.localTime).toBe("09:30");

    // 2026-03-21 fallback month/day in Jalali yearly = 1 Farvardin (month 1, day 1)
    const jalaliYearly = buildCreateRecurringGroupInput(
      makeForm({
        title: "سالگرد بهار",
        calendarSystem: "jalali",
        monthDayOverflowPolicy: "skip",
        frequency: "yearly",
        monthDay: null,
        month: null,
        startDateIso: "2026-03-21",
        isAllDay: true,
        timezone: "Asia/Tehran",
      }),
    );

    const parsedYearly = createRecurringGroupSchema.parse(jalaliYearly);
    expect(parsedYearly.monthDayOverflowPolicy).toBe("skip");
    expect(parsedYearly.startsAt.toISOString()).toBe("2026-03-20T20:30:00.000Z");
    expect(parsedYearly.recurrenceRule.isAllDay).toBe(true);
    expect(parsedYearly.recurrenceRule.month).toBe(1);
    expect(parsedYearly.recurrenceRule.monthDay).toBe(1);
  });

  it("builds valid Gregorian inputs and derives Gregorian month/day fallback", () => {
    // 2026-03-21 in Gregorian is month 3, day 21
    const gregorianYearly = buildCreateRecurringGroupInput(
      makeForm({
        title: "Annual Review",
        calendarSystem: "gregorian",
        monthDayOverflowPolicy: "skip",
        frequency: "yearly",
        month: null,
        monthDay: null,
        startDateIso: "2026-03-21",
        localTime: "10:00",
        timezone: "UTC",
      }),
    );

    const parsed = createRecurringGroupSchema.parse(gregorianYearly);
    expect(parsed.calendarSystem).toBe("gregorian");
    expect(parsed.startsAt.toISOString()).toBe("2026-03-21T10:00:00.000Z");
    expect(parsed.recurrenceRule.month).toBe(3);
    expect(parsed.recurrenceRule.monthDay).toBe(21);
  });

  it("computes DST-aware startsAt across Asia/Tehran and America/New_York", () => {
    // Asia/Tehran is UTC+03:30 (no DST in 2026) -> 09:30 local = 06:00Z
    const tehran = buildCreateRecurringGroupInput(
      makeForm({
        timezone: "Asia/Tehran",
        startDateIso: "2026-07-15",
        localTime: "09:30",
        isAllDay: false,
      }),
    );
    expect(new Date(tehran.startsAt).toISOString()).toBe(
      "2026-07-15T06:00:00.000Z",
    );

    // America/New_York in winter (EST = UTC-5) -> 09:00 local = 14:00Z
    const nyWinter = buildCreateRecurringGroupInput(
      makeForm({
        timezone: "America/New_York",
        startDateIso: "2026-01-15",
        localTime: "09:00",
        isAllDay: false,
      }),
    );
    expect(new Date(nyWinter.startsAt).toISOString()).toBe(
      "2026-01-15T14:00:00.000Z",
    );

    // America/New_York in summer (EDT = UTC-4) -> 09:00 local = 13:00Z
    const nySummer = buildCreateRecurringGroupInput(
      makeForm({
        timezone: "America/New_York",
        startDateIso: "2026-07-15",
        localTime: "09:00",
        isAllDay: false,
      }),
    );
    expect(new Date(nySummer.startsAt).toISOString()).toBe(
      "2026-07-15T13:00:00.000Z",
    );

    // America/New_York spring-forward gap on 2026-03-08 (02:00 -> 03:00 EDT)
    // 02:30 wall clock resolves forward to 03:00 EDT = 07:00Z
    const nySpringGap = buildCreateRecurringGroupInput(
      makeForm({
        timezone: "America/New_York",
        startDateIso: "2026-03-08",
        localTime: "02:30",
        isAllDay: false,
      }),
    );
    expect(new Date(nySpringGap.startsAt).toISOString()).toBe(
      "2026-03-08T07:00:00.000Z",
    );
  });

  it("round-trips form -> group -> parseRecurrenceFormFromGroup cleanly", () => {
    const originalForm = makeForm({
      title: "ورزش صبحگاهی",
      activityType: "todo",
      calendarSystem: "jalali",
      monthDayOverflowPolicy: "clamp_last_day",
      timezone: "America/New_York",
      startDateIso: "2026-07-15",
      localTime: "07:45",
      isAllDay: false,
      frequency: "weekly",
      interval: 2,
      weekdays: [1, 3, 6],
      endsDateIso: "2026-09-30",
      count: 12,
      priority: 2,
    });

    const groupRecord = makeGroupRecordFromForm(originalForm);
    const parsedForm = parseRecurrenceFormFromGroup(groupRecord);

    expect(parsedForm.title).toBe(originalForm.title);
    expect(parsedForm.activityType).toBe(originalForm.activityType);
    expect(parsedForm.calendarSystem).toBe(originalForm.calendarSystem);
    expect(parsedForm.monthDayOverflowPolicy).toBe(
      originalForm.monthDayOverflowPolicy,
    );
    expect(parsedForm.timezone).toBe(originalForm.timezone);
    expect(parsedForm.startDateIso).toBe(originalForm.startDateIso);
    expect(parsedForm.localTime).toBe(originalForm.localTime);
    expect(parsedForm.isAllDay).toBe(false);
    expect(parsedForm.frequency).toBe("weekly");
    expect(parsedForm.interval).toBe(2);
    expect(parsedForm.weekdays).toEqual([1, 3, 6]);
    expect(parsedForm.endsDateIso).toBe("2026-09-30");
    expect(parsedForm.count).toBe(12);
    expect(parsedForm.priority).toBe(2);

    const rebuilt = buildCreateRecurringGroupInput(parsedForm);
    const originalBuilt = buildCreateRecurringGroupInput(originalForm);
    expect(rebuilt).toEqual(originalBuilt);
  });

  it("prefills target occurrence date when parsing for 'This and following' edit", () => {
    const baseGroup = makeGroupRecordFromForm(
      makeForm({
        startDateIso: "2026-12-01",
        localTime: "09:00",
        timezone: "Asia/Tehran",
        frequency: "daily",
      }),
    );

    const occurrenceActivity: Pick<
      ActivityRecord,
      "title" | "scheduledAt" | "isAllDay" | "priority"
    > = {
      title: "مرور هفتگی اهداف",
      scheduledAt: "2026-12-10T05:30:00.000Z", // 09:00 Asia/Tehran on 2026-12-10
      isAllDay: false,
      priority: 1,
    };

    const parsedForOccurrence = parseRecurrenceFormFromGroup(
      baseGroup,
      occurrenceActivity,
    );
    expect(parsedForOccurrence.startDateIso).toBe("2026-12-10");
    expect(parsedForOccurrence.localTime).toBe("09:00");

    // Moving time earlier (08:00) on the same day picks 08:00 as effectiveFrom so the day is not skipped
    const earlierEdit = buildEditRecurringFollowingInput(
      { ...parsedForOccurrence, localTime: "08:00" },
      {
        baseServerRevision: 1,
        fromActivityId: "00000000-0000-4000-8000-000000000202",
        anchorScheduledAt: occurrenceActivity.scheduledAt,
        groupStartsAt: baseGroup.startsAt,
      },
    );
    const parsedEarlier = editRecurringFollowingSchema.parse(earlierEdit);
    expect(parsedEarlier.effectiveFrom?.toISOString()).toBe(
      "2026-12-10T04:30:00.000Z",
    );

    // Moving time later (11:00) on the same day keeps anchor 09:00 so old 09:00 slot is replaced
    const laterEdit = buildEditRecurringFollowingInput(
      { ...parsedForOccurrence, localTime: "11:00" },
      {
        baseServerRevision: 1,
        fromActivityId: "00000000-0000-4000-8000-000000000202",
        anchorScheduledAt: occurrenceActivity.scheduledAt,
        groupStartsAt: baseGroup.startsAt,
      },
    );
    const parsedLater = editRecurringFollowingSchema.parse(laterEdit);
    expect(parsedLater.effectiveFrom?.toISOString()).toBe(
      "2026-12-10T05:30:00.000Z",
    );
  });

  it("formats readable Persian rule summaries and validates form bounds", () => {
    const weeklyGroup = makeGroupRecordFromForm(
      makeForm({
        frequency: "weekly",
        interval: 2,
        weekdays: [6, 1],
        localTime: "18:30",
        calendarSystem: "jalali",
        count: 5,
      }),
    );

    const summary = formatRecurrenceRuleSummaryFa(weeklyGroup);
    expect(summary).toContain("هر ۲ هفته");
    expect(summary).toContain("شنبه، دوشنبه");
    expect(summary).toContain("ساعت ۱۸:۳۰");
    expect(summary).toContain("شمسی");
    expect(summary).toContain("۵ نوبت");

    expect(validateRecurrenceFormState(makeForm({ title: "   " }))).toContain(
      "عنوان",
    );
    expect(
      validateRecurrenceFormState(
        makeForm({ startDateIso: "2026-12-10", endsDateIso: "2026-12-05" }),
      ),
    ).toContain("تاریخ پایان");
    expect(
      validateRecurrenceFormState(
        makeForm({ frequency: "weekly", weekdays: [] }),
      ),
    ).toContain("روز هفته");
  });
});
