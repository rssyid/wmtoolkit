"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface MasterDataFormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}

/** Pembungkus field form standar dengan label htmlFor eksplisit, hint, dan error inline. */
export function MasterDataFormField({
  id,
  label,
  required = false,
  hint,
  error,
  children,
  className,
}: MasterDataFormFieldProps) {
  return (
    <div className={cn("space-y-1", className)}>
      <label
        htmlFor={id}
        className="text-xs font-semibold text-ink-primary block"
      >
        {label}
        {required && (
          <span className="text-status-danger-text ml-0.5" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-[11px] font-medium text-status-danger-text leading-snug"
        >
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] text-ink-muted leading-snug">{hint}</p>
      ) : null}
    </div>
  );
}
