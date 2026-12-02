"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { DatePickerInput } from "@/components/ui/date-picker-input";

const inputVariants = cva(
  "flex w-full rounded-md border bg-surface text-ink-primary placeholder:text-ink-muted transition-colors file:border-0 file:bg-transparent file:text-xs file:font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      inputSize: {
        sm: "h-7 px-2 py-1 text-xs",
        md: "h-8 px-2.5 py-1 text-[13px]",
      },
      error: {
        true: "border-status-danger-dot focus-visible:border-status-danger-dot focus-visible:ring-status-danger-dot",
        false: "border-line-strong focus-visible:border-brand focus-visible:ring-[var(--focus-ring)]",
      },
    },
    defaultVariants: {
      inputSize: "md",
      error: false,
    },
  }
);

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement>,
    VariantProps<typeof inputVariants> {
  error?: boolean;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, inputSize, error = false, ...props }, ref) => {
    if (type === "date") {
      return (
        <DatePickerInput
          ref={ref}
          inputSize={inputSize}
          error={error}
          className={className}
          {...props}
        />
      );
    }

    return (
      <input
        type={type}
        aria-invalid={error || undefined}
        className={cn(
          inputVariants({ inputSize, error }),
          type === "number" && "tabular-nums",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input, inputVariants };
