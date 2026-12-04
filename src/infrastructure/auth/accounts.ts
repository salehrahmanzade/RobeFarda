import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { AccountPasswords, AccountStore } from "@/application/accounts";
import type { AccountProfile } from "@/shared/contracts/accounts";
import { UnauthorizedError } from "@/domain/errors";
import { getDb } from "../db";
import { accountAttempts, accountSessions, appUsers } from "../db/schema";
import type { DbExecutor } from "../repositories/repository-helpers";

const SCRYPT_OPTIONS = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, SCRYPT_OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

/** Store only a salted scrypt digest and compare derived keys in constant time. */
export const accountPasswords: AccountPasswords = {
  async hash(password) {
    const salt = randomBytes(16).toString("hex");
    return `${salt}:${(await derive(password, salt)).toString("hex")}`;
  },
  async matches(password, hash) {
    const [salt = "", digest = ""] = hash?.split(":") ?? [];
    const valid = /^[a-f0-9]{32}$/.test(salt) && /^[a-f0-9]{128}$/.test(digest);
    const candidate = await derive(password, valid ? salt : "0".repeat(32));
    return valid && timingSafeEqual(candidate, Buffer.from(digest, "hex"));
  },
};

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const profileColumns = {
  userId: appUsers.id,
  email: appUsers.email,
  displayName: appUsers.displayName,
  timezone: appUsers.timezone,
  locale: appUsers.locale,
  calendarPreference: appUsers.calendarPreference,
};

export function mapProfile(row: {
  userId: string; email: string | null; displayName: string | null;
  timezone: string; locale: string; calendarPreference: string;
}): AccountProfile {
  if (row.calendarPreference !== "jalali" && row.calendarPreference !== "gregorian") {
    throw new UnauthorizedError("Invalid account preferences");
  }
  return { ...row, displayName: row.displayName ?? "", calendarPreference: row.calendarPreference };
}

export class AccountRateLimit extends Error {}

async function issueSession(executor: DbExecutor, userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_MS);
  await executor.insert(accountSessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

/** Keep registration and session creation atomic so no orphan account is left behind. */
export function createAccountStore(db = getDb()): AccountStore {
  return {
    create(input) {
      return db.transaction(async (tx) => {
        const [row] = await tx.insert(appUsers).values(input).onConflictDoNothing({
          target: appUsers.email,
        }).returning({ id: appUsers.id });
        return row ? issueSession(tx, row.id) : undefined;
      });
    },
    async findCredentials(email) {
      const [row] = await db.select({ id: appUsers.id, passwordHash: appUsers.passwordHash })
        .from(appUsers).where(eq(appUsers.email, email)).limit(1);
      return row;
    },
    createSession(userId) {
      return issueSession(db, userId);
    },
    async revokeSession(token) {
      await db.delete(accountSessions).where(eq(accountSessions.tokenHash, hashToken(token)));
    },
    async updateProfile(userId, input) {
      const [row] = await db.update(appUsers).set({ ...input, updatedAt: new Date() })
        .where(eq(appUsers.id, userId)).returning(profileColumns);
      if (!row) throw new UnauthorizedError("Account no longer exists");
      return mapProfile(row);
    },
    async limitAttempts(key) {
      const now = new Date();
      const expiresAt = new Date(now.getTime() + ATTEMPT_WINDOW_MS);
      const [row] = await db.insert(accountAttempts).values({
        key: hashToken(key), attempts: 1, expiresAt,
      }).onConflictDoUpdate({
        target: accountAttempts.key,
        set: {
          attempts: sql`CASE WHEN ${accountAttempts.expiresAt} <= ${now} THEN 1 ELSE ${accountAttempts.attempts} + 1 END`,
          expiresAt: sql`CASE WHEN ${accountAttempts.expiresAt} <= ${now} THEN ${expiresAt.toISOString()}::timestamptz ELSE ${accountAttempts.expiresAt} END`,
        },
      }).returning({ attempts: accountAttempts.attempts });
      const limit = key === "registration" || key === "login" ? 60 : 10;
      if (!row || row.attempts > limit) throw new AccountRateLimit();
    },
  };
}

export async function accountForSession(token: string, db = getDb()) {
  const [row] = await db.select(profileColumns).from(accountSessions)
    .innerJoin(appUsers, eq(accountSessions.userId, appUsers.id))
    .where(and(eq(accountSessions.tokenHash, hashToken(token)), gt(accountSessions.expiresAt, new Date())))
    .limit(1);
  return row ? mapProfile(row) : null;
}

export async function adoptLegacyAccount(userId: string, email: string, password: string) {
  const [row] = await getDb().update(appUsers)
    .set({ email, passwordHash: await accountPasswords.hash(password), updatedAt: new Date() })
    .where(and(eq(appUsers.id, userId), isNull(appUsers.passwordHash)))
    .returning({ id: appUsers.id });
  return Boolean(row);
}
