import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UnauthorizedError } from "../../../domain/errors";
import { DEFAULT_PERSONAL_USER_ID } from "../../db/seed";

interface MockUserRow {
  readonly id: string;
  readonly timezone: string;
  readonly locale: string;
  readonly calendarPreference: string;
}

const { mockLimit, mockSelect, mockQuery, mockGetDb, mockGetPool } =
  vi.hoisted(() => {
    const limit = vi.fn<() => Promise<MockUserRow[]>>(async () => []);
    const where = vi.fn(() => ({ limit }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));
    const query = vi.fn<(sqlText: string) => Promise<{ rows: unknown[] }>>();
    const getDb = vi.fn(() => ({ select }));
    const getPool = vi.fn(() => ({ query }));
    return {
      mockLimit: limit,
      mockWhere: where,
      mockFrom: from,
      mockSelect: select,
      mockQuery: query,
      mockGetDb: getDb,
      mockGetPool: getPool,
    };
  });

vi.mock("../../db", () => ({
  getDb: mockGetDb,
  getPool: mockGetPool,
}));

import { GET as getHealthRoute } from "../../../app/api/v1/health/route";
import {
  TEST_USER_HEADER,
  isValidUuid,
  resolveAuthContext,
  resolveTargetUserLookup,
} from "../session";

const OTHER_USER_ID = "00000000-0000-4000-8000-000000000002";

describe("auth/session: resolveTargetUserLookup & resolveAuthContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("NODE_ENV", "test");
    mockGetDb.mockImplementation(() => ({ select: mockSelect }));
    mockGetPool.mockImplementation(() => ({ query: mockQuery }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("validates UUID strings strictly", () => {
    expect(isValidUuid(DEFAULT_PERSONAL_USER_ID)).toBe(true);
    expect(isValidUuid(OTHER_USER_ID)).toBe(true);
    expect(isValidUuid("not-a-uuid")).toBe(false);
    expect(isValidUuid("")).toBe(false);
  });

  it("requires a session when the test override is absent", async () => {
    await expect(resolveAuthContext(new Request("http://localhost/api/v1/goals")))
      .rejects.toThrow("Sign in required");
    expect(mockSelect).not.toHaveBeenCalled();
  });
  it("rejects an invalid test user override header in test mode without querying DB", async () => {
    const request = new Request("http://localhost/api/v1/test", {
      headers: { [TEST_USER_HEADER]: "not-a-valid-uuid" },
    });

    await expect(resolveAuthContext(request)).rejects.toThrowError(
      UnauthorizedError,
    );
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it("rejects an empty test user override header in test mode", async () => {
    const request = new Request("http://localhost/api/v1/test", {
      headers: { [TEST_USER_HEADER]: "   " },
    });

    await expect(resolveAuthContext(request)).rejects.toThrowError(
      UnauthorizedError,
    );
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it("allows valid test user override in test mode when user exists", async () => {
    mockLimit.mockResolvedValueOnce([
      {
        id: OTHER_USER_ID,
        timezone: "UTC",
        locale: "en-US",
        calendarPreference: "gregorian",
      },
    ]);

    const request = new Request("http://localhost/api/v1/test", {
      headers: { [TEST_USER_HEADER]: OTHER_USER_ID },
    });

    const ctx = await resolveAuthContext(request);
    expect(ctx).toEqual({
      userId: OTHER_USER_ID,
      timezone: "UTC",
      locale: "en-US",
      calendarPreference: "gregorian",
    });
  });

  it("rejects a valid but non-existent test user override in test mode", async () => {
    mockLimit.mockResolvedValueOnce([]);

    const request = new Request("http://localhost/api/v1/test", {
      headers: { [TEST_USER_HEADER]: OTHER_USER_ID },
    });

    await expect(resolveAuthContext(request)).rejects.toThrowError(
      "Test user not found",
    );
  });

  it("ignores forged test headers outside test mode", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const request = new Request("http://localhost/api/v1/goals", {
      headers: { [TEST_USER_HEADER]: OTHER_USER_ID },
    });
    expect(resolveTargetUserLookup(request)).toBeNull();
    await expect(resolveAuthContext(request)).rejects.toThrow("Sign in required");
    expect(mockSelect).not.toHaveBeenCalled();
  });
});

describe("GET /api/v1/health", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPool.mockImplementation(() => ({ query: mockQuery }));
  });

  it("returns 200 with connected status and public table count", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ "?column?": 1 }] })
      .mockResolvedValueOnce({ rows: [{ tables_count: 36 }] });

    const response = await getHealthRoute();
    const body = (await response.json()) as {
      ok: boolean;
      data: {
        status: string;
        database: string;
        tablesCount: number;
        timestamp: string;
      };
    };

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.data.status).toBe("ok");
    expect(body.data.database).toBe("connected");
    expect(body.data.tablesCount).toBe(36);
    expect(Number.isNaN(Date.parse(body.data.timestamp))).toBe(false);
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });

  it("returns 503 SERVICE_UNAVAILABLE on DB failure without leaking connection secrets", async () => {
    mockQuery.mockRejectedValueOnce(
      new Error("connect ECONNREFUSED postgres://admin:super_secret_pw@db:5432/lifeos"),
    );

    const response = await getHealthRoute();
    const rawText = await response.text();
    const body = JSON.parse(rawText) as {
      ok: boolean;
      error: { code: string; message: string };
    };

    expect(response.status).toBe(503);
    expect(body).toEqual({
      ok: false,
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Database connectivity check failed",
      },
    });
    expect(rawText).not.toContain("super_secret_pw");
    expect(rawText).not.toContain("postgres://");
    expect(rawText).not.toContain("DATABASE_URL");
  });

  it("returns 503 when getPool throws due to missing DATABASE_URL", async () => {
    mockGetPool.mockImplementationOnce(() => {
      throw new Error(
        "DATABASE_URL is not configured. Provide a connection string or set DATABASE_URL in .env.",
      );
    });

    const response = await getHealthRoute();
    const rawText = await response.text();

    expect(response.status).toBe(503);
    expect(rawText).not.toContain("DATABASE_URL");
  });
});
