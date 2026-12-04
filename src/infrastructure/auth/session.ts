import { eq } from "drizzle-orm";
import { UnauthorizedError } from "../../domain/errors";
import { getDb, type LifeOsDatabase } from "../db";
import { appUsers } from "../db/schema";
import { accountForSession } from "./accounts";

export const SESSION_COOKIE = "lifeos_session";

export const TEST_USER_HEADER = "x-lifeos-test-user-id";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AuthContext {
  readonly userId: string;
  readonly timezone: string;
  readonly locale: string;
  readonly calendarPreference: "gregorian" | "jalali";
}

export interface ResolveAuthContextOptions {
  readonly db?: LifeOsDatabase;
  readonly nodeEnv?: string;
}

export interface ResolvedUserLookup {
  readonly userId: string;
  readonly isTestOverride: boolean;
}

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

/**
 * Resolves the target user ID for the current request.
 * Only honors `x-lifeos-test-user-id` when `NODE_ENV === "test"` so production
 * and development environments strictly stay in personal-first mode.
 */
export function resolveTargetUserLookup(
  request?: Request,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): ResolvedUserLookup | null {
  if (nodeEnv === "test") {
    const testHeader = request?.headers.get(TEST_USER_HEADER);
    if (testHeader !== null && testHeader !== undefined) {
      const candidate = testHeader.trim();
      if (!isValidUuid(candidate)) {
        throw new UnauthorizedError("Invalid test user override header");
      }
      return {
        userId: candidate,
        isTestOverride: true,
      };
    }
  }

  return null;
}

export function requestSessionToken(request?: Request): string | undefined {
  const cookie = request?.headers.get("cookie")?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  const token = cookie?.slice(SESSION_COOKIE.length + 1);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}

function normalizeCalendarPreference(value: string): "gregorian" | "jalali" {
  if (value === "gregorian" || value === "jalali") {
    return value;
  }
  throw new UnauthorizedError("User has invalid calendar preference");
}

/**
 * Resolves the authenticated user context from PostgreSQL `app_users`.
 * Accepts a persisted session or the test-only isolation seam.
 */
export async function resolveAuthContext(
  request?: Request,
  options?: ResolveAuthContextOptions,
): Promise<AuthContext> {
  const override = resolveTargetUserLookup(
    request,
    options?.nodeEnv,
  );
  if (!override) {
    const token = requestSessionToken(request);
    const account = token ? await accountForSession(token, options?.db) : null;
    if (!account) throw new UnauthorizedError("Sign in required");
    const { userId, timezone, locale, calendarPreference } = account;
    return { userId, timezone, locale, calendarPreference };
  }
  const { userId } = override;
  const db = options?.db ?? getDb();

  const [user] = await db
    .select({
      id: appUsers.id,
      timezone: appUsers.timezone,
      locale: appUsers.locale,
      calendarPreference: appUsers.calendarPreference,
    })
    .from(appUsers)
    .where(eq(appUsers.id, userId))
    .limit(1);

  if (!user) {
    throw new UnauthorizedError("Test user not found");
  }

  return {
    userId: user.id,
    timezone: user.timezone,
    locale: user.locale,
    calendarPreference: normalizeCalendarPreference(user.calendarPreference),
  };
}
