"use client";

import React from "react";
import { cn } from "@/lib/utils";

export type TimelineStatus =
  | "completed"
  | "active"
  | "warning"
  | "danger"
  | "upcoming";

const INDICATOR_CLASSES: Record<TimelineStatus, string> = {
  completed: "border-[3px] border-status-success-dot bg-surface",
  active: "border-2 border-surface bg-ink-primary ring-4 ring-line-subtle",
  warning: "border-[3px] border-status-warning-dot bg-status-warning-bg",
  danger: "border-[3px] border-status-danger-dot bg-status-danger-bg",
  upcoming: "border-2 border-line bg-surface",
};

/**
 * Kontainer daftar kronologis berurutan untuk milestone dan alur bertahap.
 */
export function Timeline({
  className,
  ...props
}: React.OlHTMLAttributes<HTMLOListElement>) {
  return (
    <ol className={cn("relative flex flex-col", className)} {...props} />
  );
}

export interface TimelineItemProps
  extends React.LiHTMLAttributes<HTMLLIElement> {
  status: TimelineStatus;
  active?: boolean;
  isLast?: boolean;
}

export function TimelineItem({
  status,
  active = false,
  isLast = false,
  className,
  children,
  ...props
}: TimelineItemProps) {
  return (
    <li
      aria-current={active ? "step" : undefined}
      className={cn("relative flex gap-3.5 sm:gap-4", className)}
      {...props}
    >
      <div className="relative flex w-5 shrink-0 flex-col items-center">
        <TimelineIndicator status={status} className="mt-[3px] shrink-0" />
        {!isLast && (
          <span
            aria-hidden="true"
            className="mt-1.5 w-px flex-1 bg-line"
          />
        )}
      </div>
      {children}
    </li>
  );
}

export interface TimelineIndicatorProps
  extends React.HTMLAttributes<HTMLSpanElement> {
  status: TimelineStatus;
}

export function TimelineIndicator({
  status,
  className,
  ...props
}: TimelineIndicatorProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block h-4 w-4 rounded-full transition-colors",
        INDICATOR_CLASSES[status],
        className
      )}
      {...props}
    />
  );
}

export interface TimelineContentProps
  extends React.HTMLAttributes<HTMLDivElement> {
  isLast?: boolean;
}

export function TimelineContent({
  isLast = false,
  className,
  ...props
}: TimelineContentProps) {
  return (
    <div
      className={cn("min-w-0 flex-1", !isLast && "pb-6 sm:pb-7", className)}
      {...props}
    />
  );
}

export function TimelineHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", className)}
      {...props}
    />
  );
}

export interface TimelineTitleProps
  extends React.HTMLAttributes<HTMLParagraphElement> {
  muted?: boolean;
}

export function TimelineTitle({
  muted = false,
  className,
  ...props
}: TimelineTitleProps) {
  return (
    <p
      className={cn(
        "text-sm font-semibold leading-5 text-ink-primary",
        muted && "text-ink-muted",
        className
      )}
      {...props}
    />
  );
}

export interface TimelineMetaProps
  extends React.HTMLAttributes<HTMLDivElement> {
  muted?: boolean;
}

export function TimelineMeta({
  muted = false,
  className,
  ...props
}: TimelineMetaProps) {
  return (
    <div
      className={cn(
        "mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary",
        muted && "text-ink-muted",
        className
      )}
      {...props}
    />
  );
}

export interface TimelineDescriptionProps
  extends React.HTMLAttributes<HTMLParagraphElement> {
  muted?: boolean;
}

export function TimelineDescription({
  muted = false,
  className,
  ...props
}: TimelineDescriptionProps) {
  return (
    <p
      className={cn(
        "mt-1.5 text-xs leading-relaxed text-ink-secondary break-words",
        muted && "text-ink-muted",
        className
      )}
      {...props}
    />
  );
}
