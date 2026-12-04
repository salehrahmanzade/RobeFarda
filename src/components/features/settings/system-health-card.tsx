"use client";

import * as React from "react";
import { Activity, Database, RefreshCw, ShieldCheck } from "lucide-react";
import {
  type HealthStatusRecord,
  apiClient,
} from "@/components/lib/api-client";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import {
  formatJalaliTimestamp,
  formatNumberFa,
  translateSettingsApiError,
} from "./settings-helpers";

export function SystemHealthCard() {
  const [health, setHealth] = React.useState<HealthStatusRecord | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  const checkHealth = React.useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await apiClient.health();
      setHealth(data);
    } catch (error) {
      const msg = translateSettingsApiError(error);
      setErrorMessage(msg.description);
      setHealth(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void apiClient
      .health()
      .then((data) => {
        if (cancelled) return;
        setHealth(data);
        setErrorMessage(null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const msg = translateSettingsApiError(error);
        setErrorMessage(msg.description);
        setHealth(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>سلامت زیرساخت و پایگاه داده</CardTitle>
            <CardDescription>
              وضعیت اتصال زنده سرور Next.js به PostgreSQL 18 و Drizzle ORM
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            {isLoading ? (
              <Badge variant="default">در حال بررسی...</Badge>
            ) : health ? (
              <Badge variant="sage">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>متصل و پایدار</span>
              </Badge>
            ) : (
              <Badge variant="clay">خطای اتصال</Badge>
            )}

            <Button
              variant="outline"
              size="sm"
              disabled={isLoading}
              onClick={() => void checkHealth()}
            >
              <RefreshCw
                className={isLoading ? "h-4 w-4 animate-spin" : "h-4 w-4"}
                aria-hidden="true"
              />
              <span>بررسی مجدد</span>
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {errorMessage ? (
          <div className="rounded-2xl border border-[var(--pill-clay-bar)]/40 bg-[var(--pill-clay-bg)] p-4 text-xs text-[var(--pill-clay-text)]">
            {errorMessage}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3.5">
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <Database
                  className="h-4 w-4 text-[var(--accent-sprout)]"
                  aria-hidden="true"
                />
                <span>موتور پایگاه داده</span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-[var(--text-primary)]">
                PostgreSQL 18
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                {health ? `وضعیت: ${health.database}` : "در حال استعلام..."}
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3.5">
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <Activity
                  className="h-4 w-4 text-[var(--accent-sprout)]"
                  aria-hidden="true"
                />
                <span>جدول‌های فعال (Public)</span>
              </div>
              <p className="tabular-nums mt-1.5 text-xl font-bold text-[var(--text-primary)]">
                {health ? `${formatNumberFa(health.tablesCount)} جدول` : "—"}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                ساختار v0.2.0
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3.5">
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <ShieldCheck
                  className="h-4 w-4 text-[var(--accent-sprout)]"
                  aria-hidden="true"
                />
                <span>آخرین بررسی زنده</span>
              </div>
              <p className="tabular-nums mt-1.5 text-xs font-semibold leading-relaxed text-[var(--text-primary)]">
                {health ? formatJalaliTimestamp(health.timestamp) : "—"}
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
