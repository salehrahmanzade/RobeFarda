import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/shared/utils/cn";

export const buttonVariants = cva(
  "forest-transition inline-flex shrink-0 items-center justify-center gap-2 rounded-[14px] text-sm font-medium whitespace-nowrap select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)] hover:bg-[var(--brand-hover)]",
        secondary:
          "bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-[var(--border-subtle)]",
        outline:
          "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]",
        ghost:
          "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
        moss:
          "bg-[var(--tint-moss)] text-[#102A1E] dark:text-[#ECF5F0] hover:opacity-90",
        danger:
          "border border-[var(--pill-clay-bar)]/30 bg-[var(--pill-clay-bg)] text-[var(--pill-clay-text)] hover:opacity-90",
        ai: "border-2 border-dashed border-[var(--accent-leaf)] bg-[var(--tint-moss)]/35 text-[var(--text-primary)] hover:bg-[var(--tint-moss)]/60",
      },
      size: {
        sm: "h-9 px-3 text-xs",
        md: "h-10 px-4 text-sm",
        lg: "h-11 px-5 text-sm",
        icon: "h-10 w-10",
        "icon-sm": "h-8 w-8 rounded-xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button({ className, variant, size, type = "button", ...props }, ref) {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
