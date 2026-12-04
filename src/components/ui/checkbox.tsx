"use client";

import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check } from "lucide-react";
import { cn } from "@/shared/utils/cn";

export interface CheckboxProps
  extends React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> {
  readonly shape?: "rounded" | "circle";
}

export const Checkbox = React.forwardRef<
  React.ComponentRef<typeof CheckboxPrimitive.Root>,
  CheckboxProps
>(function Checkbox({ className, shape = "rounded", ...props }, ref) {
  return (
    <CheckboxPrimitive.Root
      ref={ref}
      className={cn(
        "forest-transition peer inline-flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-white shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:scale-105 data-[state=checked]:border-[var(--accent-sprout)] data-[state=checked]:bg-[var(--accent-sprout)]",
        shape === "circle" ? "rounded-full" : "rounded-[7px]",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
        <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
});
