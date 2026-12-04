"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { cn } from "@/shared/utils/cn";

export type ToastVariant = "success" | "error" | "info" | "warning";

export interface ToastInput {
  readonly title: string;
  readonly description?: string;
  readonly variant?: ToastVariant;
  readonly durationMs?: number;
}

interface ToastItem extends ToastInput {
  readonly id: string;
  readonly variant: ToastVariant;
}

export interface ToastContextValue {
  readonly toast: (input: ToastInput) => string;
  readonly dismiss: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Readonly<
  Record<
    ToastVariant,
    {
      readonly container: string;
      readonly iconClass: string;
      readonly Icon: React.ComponentType<{ className?: string }>;
    }
  >
> = {
  success: {
    container:
      "border-[var(--accent-sprout)]/40 bg-[var(--bg-surface)] text-[var(--text-primary)]",
    iconClass: "text-[var(--accent-sprout)]",
    Icon: CheckCircle2,
  },
  error: {
    container:
      "border-[var(--pill-clay-bar)]/50 bg-[var(--bg-surface)] text-[var(--text-primary)]",
    iconClass: "text-[var(--pill-clay-bar)]",
    Icon: AlertCircle,
  },
  warning: {
    container:
      "border-[var(--accent-sun)]/50 bg-[var(--bg-surface)] text-[var(--text-primary)]",
    iconClass: "text-[var(--accent-sun)]",
    Icon: TriangleAlert,
  },
  info: {
    container:
      "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]",
    iconClass: "text-[var(--brand-primary)]",
    Icon: Info,
  },
};

export function ToastProvider({
  children,
}: {
  readonly children: React.ReactNode;
}) {
  const [items, setItems] = React.useState<readonly ToastItem[]>([]);
  const timersRef = React.useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  const dismiss = React.useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = React.useCallback(
    (input: ToastInput): string => {
      const id =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const next: ToastItem = {
        id,
        title: input.title,
        description: input.description,
        variant: input.variant ?? "info",
        durationMs: input.durationMs,
      };

      setItems((prev) => [...prev.slice(-3), next]);

      const duration = input.durationMs ?? 4000;
      if (duration > 0) {
        const timer = setTimeout(() => {
          dismiss(id);
        }, duration);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismiss],
  );

  React.useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const value = React.useMemo<ToastContextValue>(
    () => ({ toast, dismiss }),
    [toast, dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-20 end-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 md:bottom-6 md:end-6"
      >
        {items.map((item) => {
          const style = VARIANT_STYLES[item.variant];
          const Icon = style.Icon;
          return (
            <div
              key={item.id}
              role="status"
              className={cn(
                "forest-transition forest-fab-shadow pointer-events-auto flex items-start gap-3 rounded-[16px] border p-3.5",
                style.container,
              )}
            >
              <Icon
                className={cn("mt-0.5 h-5 w-5 shrink-0", style.iconClass)}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 text-start">
                <p className="text-sm font-semibold leading-snug">
                  {item.title}
                </p>
                {item.description ? (
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {item.description}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="بستن اعلان"
                className="forest-transition rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
