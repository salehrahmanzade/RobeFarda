import { z } from "zod";

const timezone = z.string().trim().min(1).max(64).refine((value) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
});

export const credentialsSchema = z.strictObject({
  email: z.email().trim().toLowerCase().max(254),
  password: z.string().min(12).max(128),
});

export const profileSchema = z.strictObject({
  displayName: z.string().trim().min(1).max(120),
  timezone,
  calendarPreference: z.enum(["jalali", "gregorian"]),
});

export const registrationSchema = credentialsSchema.extend({
  displayName: profileSchema.shape.displayName,
});

export type AccountProfile = z.infer<typeof profileSchema> & {
  readonly userId: string;
  readonly email: string | null;
  readonly locale: string;
};
