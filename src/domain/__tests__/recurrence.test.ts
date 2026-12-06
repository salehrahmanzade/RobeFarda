import { describe, expect, it } from "vitest";
import {
  createRecurrenceRuleVersionEntity,
  createRecurringActivityGroupEntity,
} from "../entities";
import { InvariantViolationError, ValidationError } from "../errors";
import {
  DEFAULT_RECURRENCE_HORIZON_DAYS,
  MAX_RECURRENCE_HORIZON_DAYS,
  RECURRENCE_OVERRIDABLE_FIELDS,
  buildDeterministicOccurrenceKey,
  enumerateRuleVersionOccurrences,
  mergeOverriddenFields,
  planGroupHorizonOccurrences,
  validateAndNormalizeRecurrenceRule,
} from "../policies";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const GROUP_ID = "11111111-1111-4111-8111-000000000001";

describe("Domain Recurrence Entities & Policies", () => {
  it("validates recurring group entity invariants (no habit, endsAt >= startsAt, valid TZ, non-empty title)", () => {
    const startsAt = new Date("2026-03-21T05:30:00.000Z");

    expect(() =>
      createRecurringActivityGroupEntity({
        id: GROUP_ID,
        userId: USER_ID,
        title: "Invalid habit group",
        activityType: "habit",
        recurrenceRule: { frequency: "daily" },
        timezone: "Asia/Tehran",
        startsAt,
        now: startsAt,
      }),
    ).toThrow(InvariantViolationError);

    expect(() =>
      createRecurringActivityGroupEntity({
        id: GROUP_ID,
        userId: USER_ID,
        title: "   ",
        activityType: "task",
        recurrenceRule: { frequency: "daily" },
        timezone: "Asia/Tehran",
        startsAt,
        now: startsAt,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createRecurringActivityGroupEntity({
        id: GROUP_ID,
        userId: USER_ID,
        title: "Bad TZ",
        activityType: "todo",
        recurrenceRule: { frequency: "daily" },
        timezone: "Invalid/Zone",
        startsAt,
        now: startsAt,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createRecurringActivityGroupEntity({
        id: GROUP_ID,
        userId: USER_ID,
        title: "Bad Range",
        activityType: "task",
        recurrenceRule: { frequency: "daily" },
        timezone: "Asia/Tehran",
        startsAt,
        endsAt: new Date("2026-03-20T05:30:00.000Z"),
        now: startsAt,
      }),
    ).toThrow(InvariantViolationError);

    const group = createRecurringActivityGroupEntity({
      id: GROUP_ID,
      userId: USER_ID,
      title: "Morning Review",
      activityType: "task",
      recurrenceRule: { frequency: "daily" },
      timezone: "Asia/Tehran",
      startsAt,
      now: startsAt,
    });
    expect(group.ruleVersion).toBe(1);
    expect(group.state).toBe("active");
    expect(DEFAULT_RECURRENCE_HORIZON_DAYS).toBe(60);
    expect(MAX_RECURRENCE_HORIZON_DAYS).toBe(365);
    expect(RECURRENCE_OVERRIDABLE_FIELDS).toContain("completionState");
  });

  it("builds deterministic occurrenceKeys with zero ruleVersion and preserves them across rule edits & timezones", () => {
    expect(buildDeterministicOccurrenceKey("2026-03-21", "09:00", false)).toBe(
      "2026-03-21T09:00",
    );
    expect(buildDeterministicOccurrenceKey("2026-03-21", "09:00:00", false)).toBe(
      "2026-03-21T09:00",
    );
    expect(buildDeterministicOccurrenceKey("2026-03-21", "14:30", true)).toBe(
      "2026-03-21T00:00",
    );

    const startsAt = new Date("2026-03-21T05:30:00.000Z"); // 09:00 in Asia/Tehran (+03:30)
    const group = createRecurringActivityGroupEntity({
      id: GROUP_ID,
      userId: USER_ID,
      title: "Tehran Daily",
      activityType: "todo",
      calendarSystem: "jalali",
      timezone: "Asia/Tehran",
      startsAt,
      recurrenceRule: { frequency: "daily" },
      now: startsAt,
    });

    const v1 = createRecurrenceRuleVersionEntity({
      id: "rv-1",
      userId: USER_ID,
      recurringGroupId: GROUP_ID,
      ruleVersion: 1,
      effectiveFrom: startsAt,
      ruleJson: validateAndNormalizeRecurrenceRule(
        { frequency: "daily", template: { title: "Title v1" } },
        {
          startsAt,
          timezone: "Asia/Tehran",
          calendarSystem: "jalali",
          fallbackTitle: group.title,
        },
      ),
      now: startsAt,
    });

    const v2 = createRecurrenceRuleVersionEntity({
      id: "rv-2",
      userId: USER_ID,
      recurringGroupId: GROUP_ID,
      ruleVersion: 2,
      effectiveFrom: new Date("2026-03-23T05:30:00.000Z"),
      ruleJson: validateAndNormalizeRecurrenceRule(
        { frequency: "daily", template: { title: "Title v2", priority: 3 } },
        {
          startsAt: new Date("2026-03-23T05:30:00.000Z"),
          timezone: "Asia/Tehran",
          calendarSystem: "jalali",
          fallbackTitle: group.title,
        },
      ),
      now: startsAt,
    });

    const v1Slots = enumerateRuleVersionOccurrences({
      group,
      ruleVersion: v1,
      effectiveFrom: new Date("2026-03-23T05:30:00.000Z"),
      untilInstant: new Date("2026-03-25T05:30:00.000Z"),
    });
    const v2Slots = enumerateRuleVersionOccurrences({
      group,
      ruleVersion: v2,
      effectiveFrom: new Date("2026-03-23T05:30:00.000Z"),
      untilInstant: new Date("2026-03-25T05:30:00.000Z"),
    });

    expect(v1Slots.map((s) => s.occurrenceKey)).toEqual([
      "2026-03-23T09:00",
      "2026-03-24T09:00",
      "2026-03-25T09:00",
    ]);
    expect(v2Slots.map((s) => s.occurrenceKey)).toEqual(
      v1Slots.map((s) => s.occurrenceKey),
    );
    expect(v1Slots[0]!.occurrenceKey).not.toContain("v1");
    expect(v2Slots[0]!.generatedByRuleVersion).toBe(2);
    expect(v2Slots[0]!.template.title).toBe("Title v2");

    // America/New_York DST spring-forward check: 2024-03-10 02:30 -> 03:00 EDT (07:00Z)
    const nyStart = new Date("2024-03-09T07:30:00.000Z"); // 02:30 EST
    const nyGroup = createRecurringActivityGroupEntity({
      id: GROUP_ID,
      userId: USER_ID,
      title: "NY 2:30AM",
      activityType: "task",
      timezone: "America/New_York",
      startsAt: nyStart,
      recurrenceRule: { frequency: "daily" },
      now: nyStart,
    });
    const nyRv = createRecurrenceRuleVersionEntity({
      id: "rv-ny",
      userId: USER_ID,
      recurringGroupId: GROUP_ID,
      ruleVersion: 1,
      effectiveFrom: nyStart,
      ruleJson: validateAndNormalizeRecurrenceRule(
        { frequency: "daily", localTime: "02:30" },
        {
          startsAt: nyStart,
          timezone: "America/New_York",
          calendarSystem: "gregorian",
          fallbackTitle: nyGroup.title,
        },
      ),
      now: nyStart,
    });
    const nySlots = enumerateRuleVersionOccurrences({
      group: nyGroup,
      ruleVersion: nyRv,
      effectiveFrom: nyStart,
      untilInstant: new Date("2024-03-11T08:00:00.000Z"),
    });
    expect(nySlots.map((s) => s.scheduledAt.toISOString())).toEqual([
      "2024-03-09T07:30:00.000Z", // 02:30 EST
      "2024-03-10T07:00:00.000Z", // DST gap shifts 02:30 -> 03:00 EDT
      "2024-03-11T06:30:00.000Z", // 02:30 EDT
    ]);
    // Nominal occurrenceKey remains deterministic on 02:30
    expect(nySlots.map((s) => s.occurrenceKey)).toEqual([
      "2024-03-09T02:30",
      "2024-03-10T02:30",
      "2024-03-11T02:30",
    ]);
  });

  it("handles Jalali & Gregorian monthly and yearly overflow under skip and clamp_last_day", () => {
    // Jalali monthly starting Bahman 30, 1404 (2026-02-19) -> Esfand 1404 (29 days) -> Farvardin 30, 1405 (2026-04-19)
    const bahman30 = new Date("2026-02-19T06:30:00.000Z"); // 10:00 Asia/Tehran
    const makeMonthlySlotIsos = (policy: "skip" | "clamp_last_day") => {
      const group = createRecurringActivityGroupEntity({
        id: GROUP_ID,
        userId: USER_ID,
        title: "Monthly Jalali 30th",
        activityType: "task",
        calendarSystem: "jalali",
        monthDayOverflowPolicy: policy,
        timezone: "Asia/Tehran",
        startsAt: bahman30,
        recurrenceRule: { frequency: "monthly", monthDay: 30 },
        now: bahman30,
      });
      const rv = createRecurrenceRuleVersionEntity({
        id: "rv-m",
        userId: USER_ID,
        recurringGroupId: GROUP_ID,
        ruleVersion: 1,
        effectiveFrom: bahman30,
        ruleJson: group.recurrenceRule,
        now: bahman30,
      });
      return enumerateRuleVersionOccurrences({
        group,
        ruleVersion: rv,
        effectiveFrom: bahman30,
        untilInstant: new Date("2026-05-01T00:00:00.000Z"),
      }).map((s) => s.nominalLocalIso);
    };

    expect(makeMonthlySlotIsos("skip")).toEqual([
      "2026-02-19", // 1404-11-30
      "2026-04-19", // 1405-01-30 (Esfand 1404 skipped)
    ]);
    expect(makeMonthlySlotIsos("clamp_last_day")).toEqual([
      "2026-02-19", // 1404-11-30
      "2026-03-20", // 1404-12-29 (clamped)
      "2026-04-19", // 1405-01-30 (recovered to day 30!)
    ]);

    // Jalali yearly from Esfand 30, 1403 (leap, 2025-03-20) -> 1404 (common, 2026-03-20 is 29 Esfand)
    const esfand30 = new Date("2025-03-20T06:30:00.000Z");
    const runYearly = (
      calendarSystem: "jalali" | "gregorian",
      startsAt: Date,
      policy: "skip" | "clamp_last_day",
      month: number,
      monthDay: number,
      until: Date,
    ) => {
      const group = createRecurringActivityGroupEntity({
        id: GROUP_ID,
        userId: USER_ID,
        title: "Yearly Leap",
        activityType: "todo",
        calendarSystem,
        monthDayOverflowPolicy: policy,
        timezone: "UTC",
        startsAt,
        recurrenceRule: { frequency: "yearly", month, monthDay },
        now: startsAt,
      });
      const rv = createRecurrenceRuleVersionEntity({
        id: "rv-y",
        userId: USER_ID,
        recurringGroupId: GROUP_ID,
        ruleVersion: 1,
        effectiveFrom: startsAt,
        ruleJson: group.recurrenceRule,
        now: startsAt,
      });
      return planGroupHorizonOccurrences({
        group,
        ruleVersions: [rv],
        windowStart: startsAt,
        windowEnd: until,
      }).map((s) => s.nominalLocalIso);
    };

    expect(
      runYearly(
        "jalali",
        esfand30,
        "skip",
        12,
        30,
        new Date("2026-06-01T00:00:00Z"),
      ),
    ).toEqual(["2025-03-20"]);
    expect(
      runYearly(
        "jalali",
        esfand30,
        "clamp_last_day",
        12,
        30,
        new Date("2026-06-01T00:00:00Z"),
      ),
    ).toEqual(["2025-03-20", "2026-03-20"]);

    // Gregorian Feb 29, 2024 -> 2025-02-28 (clamped) vs skipped
    const feb29 = new Date("2024-02-29T09:00:00Z");
    expect(
      runYearly(
        "gregorian",
        feb29,
        "skip",
        2,
        29,
        new Date("2026-06-01T00:00:00Z"),
      ),
    ).toEqual(["2024-02-29"]);
    expect(
      runYearly(
        "gregorian",
        feb29,
        "clamp_last_day",
        2,
        29,
        new Date("2026-06-01T00:00:00Z"),
      ),
    ).toEqual(["2024-02-29", "2025-02-28", "2026-02-28"]);
  });

  it("aligns Saturday-first Jalali weekly intervals vs Monday-first Gregorian weekly intervals", () => {
    // 2026-03-21 is Saturday (dow=6), 2026-03-22 is Sunday (dow=0)
    // Interval=2 weeks, weekdays=[6 (Sat), 0 (Sun)]:
    // - Jalali week starts Saturday -> Sat Mar 21 & Sun Mar 22 are in the SAME Jalali week!
    // - Gregorian week starts Monday -> Sat Mar 21 & Sun Mar 22 are ALSO in the same Mon-Sun week;
    //   Wait: test Fri Mar 20 (dow=5) + Sat Mar 21 (dow=6)!
    //   - Gregorian: Fri Mar 20 & Sat Mar 21 are in the SAME Mon-Sun week -> both in week 0!
    //   - Jalali: Fri Mar 20 is end of week 0; Sat Mar 21 starts week 1 -> Sat Mar 21 is SKIPPED under interval=2, and Sat Mar 28 (week 2) is emitted!
    const fridayStart = new Date("2026-03-20T09:00:00Z");
    const windowEnd = new Date("2026-04-05T09:00:00Z");

    const runWeekly = (calendarSystem: "jalali" | "gregorian") => {
      const group = createRecurringActivityGroupEntity({
        id: GROUP_ID,
        userId: USER_ID,
        title: "Bi-weekly",
        activityType: "task",
        calendarSystem,
        timezone: "UTC",
        startsAt: fridayStart,
        recurrenceRule: {
          frequency: "weekly",
          interval: 2,
          weekdays: [5, 6], // Friday, Saturday
        },
        now: fridayStart,
      });
      const rv = createRecurrenceRuleVersionEntity({
        id: "rv-w",
        userId: USER_ID,
        recurringGroupId: GROUP_ID,
        ruleVersion: 1,
        effectiveFrom: fridayStart,
        ruleJson: group.recurrenceRule,
        now: fridayStart,
      });
      return planGroupHorizonOccurrences({
        group,
        ruleVersions: [rv],
        windowStart: fridayStart,
        windowEnd,
      }).map((s) => s.nominalLocalIso);
    };

    expect(runWeekly("gregorian")).toEqual([
      "2026-03-20", // Fri week 0
      "2026-03-21", // Sat week 0 (same Mon-Sun week)
      "2026-04-03", // Fri week 2
      "2026-04-04", // Sat week 2
    ]);

    expect(runWeekly("jalali")).toEqual([
      "2026-03-20", // Fri week 0
      // Sat 2026-03-21 is week 1 in Saturday-first Jalali -> skipped!
      "2026-03-28", // Sat week 2
      "2026-04-03", // Fri week 2
    ]);
  });

  it("plans multi-version segments chronologically with remaining count & merges overriddenFields", () => {
    expect(mergeOverriddenFields(["title", "priority"], ["priority", "dueAt"])).toEqual([
      "title",
      "priority",
      "dueAt",
    ]);

    const startsAt = new Date("2026-04-01T09:00:00Z");
    const v2From = new Date("2026-04-03T09:00:00Z");
    const group = createRecurringActivityGroupEntity({
      id: GROUP_ID,
      userId: USER_ID,
      title: "Multi-version",
      activityType: "task",
      timezone: "UTC",
      startsAt,
      recurrenceRule: { frequency: "daily", count: 5 },
      now: startsAt,
    });

    const v1 = createRecurrenceRuleVersionEntity({
      id: "rv-1",
      userId: USER_ID,
      recurringGroupId: GROUP_ID,
      ruleVersion: 1,
      effectiveFrom: startsAt,
      ruleJson: {
        frequency: "daily",
        count: 5,
        template: { title: "Phase 1" },
      },
      now: startsAt,
    });
    const v2 = createRecurrenceRuleVersionEntity({
      id: "rv-2",
      userId: USER_ID,
      recurringGroupId: GROUP_ID,
      ruleVersion: 2,
      effectiveFrom: v2From,
      ruleJson: {
        frequency: "daily",
        count: 5,
        template: { title: "Phase 2", priority: 2 },
      },
      now: v2From,
    });

    const planned = planGroupHorizonOccurrences({
      group,
      ruleVersions: [v2, v1], // unsorted input still sorted chronologically
      windowStart: startsAt,
      windowEnd: new Date("2026-04-20T09:00:00Z"),
    });

    expect(planned).toHaveLength(5);
    expect(planned.map((p) => [p.nominalLocalIso, p.generatedByRuleVersion, p.template.title])).toEqual([
      ["2026-04-01", 1, "Phase 1"],
      ["2026-04-02", 1, "Phase 1"],
      ["2026-04-03", 2, "Phase 2"],
      ["2026-04-04", 2, "Phase 2"],
      ["2026-04-05", 2, "Phase 2"],
    ]);
  });

  it("never reactivates an older ruleVersion after a newer ruleVersion sets an earlier effectiveFrom", () => {
    const startsAt = new Date("2026-04-01T09:00:00Z");
    const group = createRecurringActivityGroupEntity({
      id: GROUP_ID,
      userId: USER_ID,
      title: "Supersede Timeline",
      activityType: "task",
      timezone: "UTC",
      startsAt,
      recurrenceRule: { frequency: "daily", localTime: "11:00" },
      now: startsAt,
    });

    const v1 = createRecurrenceRuleVersionEntity({
      id: "rv-1",
      userId: USER_ID,
      recurringGroupId: GROUP_ID,
      ruleVersion: 1,
      effectiveFrom: startsAt,
      ruleJson: {
        frequency: "daily",
        localTime: "09:00",
        timezone: "UTC",
        calendarSystem: "gregorian",
        monthDayOverflowPolicy: "skip",
        template: { title: "v1 09:00" },
      },
      now: startsAt,
    });
    const v2 = createRecurrenceRuleVersionEntity({
      id: "rv-2",
      userId: USER_ID,
      recurringGroupId: GROUP_ID,
      ruleVersion: 2,
      effectiveFrom: new Date("2026-04-05T00:00:00Z"),
      ruleJson: {
        frequency: "daily",
        localTime: "10:00",
        timezone: "UTC",
        calendarSystem: "gregorian",
        monthDayOverflowPolicy: "skip",
        template: { title: "v2 10:00" },
      },
      now: startsAt,
    });
    const v3 = createRecurrenceRuleVersionEntity({
      id: "rv-3",
      userId: USER_ID,
      recurringGroupId: GROUP_ID,
      ruleVersion: 3,
      effectiveFrom: new Date("2026-04-02T00:00:00Z"),
      ruleJson: {
        frequency: "daily",
        localTime: "11:00",
        timezone: "UTC",
        calendarSystem: "gregorian",
        monthDayOverflowPolicy: "skip",
        template: { title: "v3 11:00" },
      },
      now: startsAt,
    });

    const planned = planGroupHorizonOccurrences({
      group,
      ruleVersions: [v1, v2, v3],
      windowStart: startsAt,
      windowEnd: new Date("2026-04-07T23:59:59Z"),
    });

    expect(
      planned.map((s) => [s.occurrenceKey, s.generatedByRuleVersion, s.template.title]),
    ).toEqual([
      ["2026-04-01T09:00", 1, "v1 09:00"],
      ["2026-04-02T11:00", 3, "v3 11:00"],
      ["2026-04-03T11:00", 3, "v3 11:00"],
      ["2026-04-04T11:00", 3, "v3 11:00"],
      ["2026-04-05T11:00", 3, "v3 11:00"],
      ["2026-04-06T11:00", 3, "v3 11:00"],
      ["2026-04-07T11:00", 3, "v3 11:00"],
    ]);
  });

  it("interprets historical ruleVersions using each version's snapshotted timezone, calendarSystem, and overflow policy", () => {
    const bahman30 = new Date("2026-02-19T05:30:00Z"); // 09:00 Asia/Tehran (1404-11-30)
    const v2From = new Date("2026-04-01T09:00:00Z");

    // Current group has later settings (UTC + gregorian + clamp_last_day)
    const group = createRecurringActivityGroupEntity({
      id: GROUP_ID,
      userId: USER_ID,
      title: "Context Shift",
      activityType: "task",
      calendarSystem: "gregorian",
      monthDayOverflowPolicy: "clamp_last_day",
      timezone: "UTC",
      startsAt: bahman30,
      recurrenceRule: { frequency: "monthly", monthDay: 30, localTime: "09:00" },
      now: bahman30,
    });

    // Historical v1 was snapshotted in Asia/Tehran + jalali + skip (so Esfand 1404 has 29 days -> skipped!)
    const v1 = createRecurrenceRuleVersionEntity({
      id: "rv-hist-1",
      userId: USER_ID,
      recurringGroupId: GROUP_ID,
      ruleVersion: 1,
      effectiveFrom: bahman30,
      ruleJson: {
        frequency: "monthly",
        monthDay: 30,
        localTime: "09:00",
        timezone: "Asia/Tehran",
        calendarSystem: "jalali",
        monthDayOverflowPolicy: "skip",
        template: { title: "v1 Jalali Tehran" },
      },
      now: bahman30,
    });
    const v2 = createRecurrenceRuleVersionEntity({
      id: "rv-hist-2",
      userId: USER_ID,
      recurringGroupId: GROUP_ID,
      ruleVersion: 2,
      effectiveFrom: v2From,
      ruleJson: {
        frequency: "monthly",
        monthDay: 30,
        localTime: "09:00",
        timezone: "UTC",
        calendarSystem: "gregorian",
        monthDayOverflowPolicy: "clamp_last_day",
        template: { title: "v2 Gregorian UTC" },
      },
      now: v2From,
    });

    const planned = planGroupHorizonOccurrences({
      group,
      ruleVersions: [v1, v2],
      windowStart: bahman30,
      windowEnd: new Date("2026-05-05T00:00:00Z"),
    });

    // v1 emits ONLY Bahman 30 (2026-02-19) in Asia/Tehran (05:30Z), skipping Esfand 29 under v1's 'skip' policy;
    // v2 emits Apr 30 in UTC (09:00Z) under v2's settings.
    expect(
      planned.map((s) => [s.nominalLocalIso, s.scheduledAt.toISOString(), s.generatedByRuleVersion]),
    ).toEqual([
      ["2026-02-19", "2026-02-19T05:30:00.000Z", 1],
      ["2026-04-30", "2026-04-30T09:00:00.000Z", 2],
    ]);
  });

  it("keeps one nominal key across timezone changes and preserves the group count in rolling windows", () => {
    const startsAt = new Date("2026-04-01T09:00:00Z");
    const windowEnd = new Date("2026-04-04T23:59:59Z");
    const rule = { frequency: "daily", localTime: "09:00" };
    const group = createRecurringActivityGroupEntity({
      id: GROUP_ID,
      userId: USER_ID,
      title: "Timezone change",
      activityType: "task",
      timezone: "America/New_York",
      calendarSystem: "gregorian",
      monthDayOverflowPolicy: "skip",
      startsAt,
      recurrenceRule: { ...rule, count: 2 },
      now: startsAt,
    });
    const ruleVersions = [
      createRecurrenceRuleVersionEntity({
        id: "rv-zone-1",
        userId: USER_ID,
        recurringGroupId: GROUP_ID,
        ruleVersion: 1,
        effectiveFrom: startsAt,
        ruleJson: { ...rule, timezone: "UTC" },
        now: startsAt,
      }),
      createRecurrenceRuleVersionEntity({
        id: "rv-zone-2",
        userId: USER_ID,
        recurringGroupId: GROUP_ID,
        ruleVersion: 2,
        effectiveFrom: new Date("2026-04-01T11:00:00Z"),
        ruleJson: { ...rule, timezone: "America/New_York", count: 2 },
        now: startsAt,
      }),
    ];

    const full = planGroupHorizonOccurrences({
      group, ruleVersions, windowStart: startsAt, windowEnd,
    });
    expect(full.map((slot) => [slot.occurrenceKey, slot.scheduledAt.toISOString()])).toEqual([
      ["2026-04-01T09:00", "2026-04-01T09:00:00.000Z"],
      ["2026-04-02T09:00", "2026-04-02T13:00:00.000Z"],
    ]);

    const rolling = planGroupHorizonOccurrences({
      group, ruleVersions, windowStart: new Date("2026-04-01T12:00:00Z"), windowEnd,
    });
    expect(rolling).toEqual(full.slice(1));
  });
});
