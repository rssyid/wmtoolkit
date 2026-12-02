"use client";

import React from "react";
import { Flag } from "lucide-react";
import { cn } from "@/lib/utils";

export type PriorityLevel = "urgent" | "high" | "normal" | "low";

export interface PriorityFlagProps {
  priority: PriorityLevel;
  label?: string;
  showLabel?: boolean;
  size?: "sm" | "md";
  variant?: "inline" | "pill";
  className?: string;
}

const PRIORITY_META: Record<
  PriorityLevel,
  {
    label: string;
    iconClass: string;
    textClass: string;
    pillClass: string;
  }
> = {
  urgent: {
    label: "Kritis",
    iconClass: "text-priority-urgent-icon",
    textClass: "text-priority-urgent-text",
    pillClass: "bg-priority-urgent-bg text-priority-urgent-text border-priority-urgent-border",
  },
  high: {
    label: "Tinggi",
    iconClass: "text-priority-high-icon",
    textClass: "text-priority-high-text",
    pillClass: "bg-priority-high-bg text-priority-high-text border-priority-high-border",
  },
  normal: {
    label: "Normal",
    iconClass: "text-priority-normal-icon",
    textClass: "text-priority-normal-text",
    pillClass: "bg-priority-normal-bg text-priority-normal-text border-priority-normal-border",
  },
  low: {
    label: "Rendah",
    iconClass: "text-priority-low-icon",
    textClass: "text-priority-low-text",
    pillClass: "bg-priority-low-bg text-priority-low-text border-priority-low-border",
  },
};

export function PriorityFlag({
  priority,
  label,
  showLabel = true,
  size = "sm",
  variant = "inline",
  className,
}: PriorityFlagProps) {
  const meta = PRIORITY_META[priority] ?? PRIORITY_META.normal;
  const resolvedLabel = label ?? meta.label;
  const iconSizeClass = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";

  if (variant === "pill") {
    return (
      <span
        title={`Prioritas: ${resolvedLabel}`}
        className={cn(
          "inline-flex items-center rounded-xs border font-medium whitespace-nowrap",
          size === "sm" ? "h-5 px-1.5 text-[11px] gap-1" : "h-6 px-2 text-xs gap-1.5",
          meta.pillClass,
          className
        )}
      >
        <Flag
          className={cn(iconSizeClass, "shrink-0", meta.iconClass)}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        {showLabel ? (
          <span>{resolvedLabel}</span>
        ) : (
          <span className="sr-only">Prioritas {resolvedLabel}</span>
        )}
      </span>
    );
  }

  return (
    <span
      title={`Prioritas: ${resolvedLabel}`}
      className={cn(
        "inline-flex items-center font-medium whitespace-nowrap",
        size === "sm" ? "text-xs gap-1" : "text-[13px] gap-1.5",
        meta.textClass,
        className
      )}
    >
      <Flag
        className={cn(iconSizeClass, "shrink-0", meta.iconClass)}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      {showLabel ? (
        <span>{resolvedLabel}</span>
      ) : (
        <span className="sr-only">Prioritas {resolvedLabel}</span>
      )}
    </span>
  );
}
