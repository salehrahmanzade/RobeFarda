import * as React from "react";
import { cn } from "@/shared/utils/cn";

export interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  readonly value?: number;
  readonly max?: number;
  readonly indicatorClassName?: string;
}

export const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(
  function Progress(
    { className, value = 0, max = 100, indicatorClassName, ...props },
    ref,
  ) {
    const safeMax = max > 0 ? max : 100;
    const clamped = Math.min(safeMax, Math.max(0, Number.isFinite(value) ? value : 0));
    const percentage = Math.round((clamped / safeMax) * 100);

    return (
      <div
        ref={ref}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={Math.round(clamped)}
        className={cn(
          "relative h-2 w-full overflow-hidden rounded-full bg-[var(--tint-moss)]",
          className,
        )}
        {...props}
      >
        <div
          className={cn(
            "forest-transition h-full rounded-full bg-[var(--accent-sprout)]",
            indicatorClassName,
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
    );
  },
);
