import { NextResponse } from "next/server";
import { getPool } from "@/infrastructure/db";
import { errorResponse, okResponse } from "@/shared/utils/api-response";

export const dynamic = "force-dynamic";

interface TableCountRow {
  readonly tables_count: number | string;
}

export async function GET(): Promise<NextResponse> {
  try {
    const pool = getPool();
    await pool.query("SELECT 1");
    const countResult = await pool.query<TableCountRow>(
      `SELECT COUNT(*)::int AS tables_count
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    const tablesCount = Number(countResult.rows[0]?.tables_count ?? 0);

    return NextResponse.json(
      okResponse({
        status: "ok" as const,
        database: "connected" as const,
        tablesCount,
        timestamp: new Date().toISOString(),
      }),
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      errorResponse(
        "SERVICE_UNAVAILABLE",
        "Database connectivity check failed",
      ),
      { status: 503 },
    );
  }
}
