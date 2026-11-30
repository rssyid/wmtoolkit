import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
  {
    variants: {
      variant: {
        default:
          "border-brand-border bg-brand text-ink-on-accent hover:bg-brand-hover",
        secondary:
          "border-line-subtle bg-sidebar text-ink-secondary hover:bg-surface-hover",
        destructive:
          "border-status-danger-border bg-status-danger-bg text-status-danger-text",
        outline: "border-line bg-surface text-ink-primary",
        success:
          "border-status-success-border bg-status-success-bg text-status-success-text",
        warning:
          "border-status-warning-border bg-status-warning-bg text-status-warning-text",
        info:
          "border-status-info-border bg-status-info-bg text-status-info-text",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
