import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/shared/utils/cn";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default: "bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
        forest: "bg-[#1B4332] text-white",
        moss: "bg-[var(--tint-moss)] text-[#102A1E] dark:text-[#ECF5F0]",
        leaf: "bg-[var(--accent-leaf)] text-[#102A1E]",
        sun: "bg-[var(--pill-sand-bg)] text-[var(--pill-sand-text)]",
        earth: "bg-[var(--pill-clay-bg)] text-[var(--pill-clay-text)]",
        outline:
          "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]",
        sage: "bg-[var(--pill-sage-bg)] text-[var(--pill-sage-text)]",
        sky: "bg-[var(--pill-sky-bg)] text-[var(--pill-sky-text)]",
        sand: "bg-[var(--pill-sand-bg)] text-[var(--pill-sand-text)]",
        lavender: "bg-[var(--pill-lavender-bg)] text-[var(--pill-lavender-text)]",
        clay: "bg-[var(--pill-clay-bg)] text-[var(--pill-clay-text)]",
        ai: "border border-dashed border-[var(--accent-leaf)] bg-[var(--tint-moss)]/40 text-[#102A1E] dark:text-[#ECF5F0]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
