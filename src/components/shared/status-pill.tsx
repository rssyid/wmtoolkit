"use client";

import React from "react";
import { cn, resolveStatusMeta, type StatusTone } from "@/lib/utils";

export interface StatusPillProps {
  status?: string;
  tone?: StatusTone;
  label?: string;
  size?: "sm" | "md";
  showDot?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<StatusTone, { pill: string; dot: string }> = {
  neutral: {
    pill: "bg-status-neutral-bg text-status-neutral-text border-status-neutral-border",
    dot: "bg-status-neutral-dot",
  },
  info: {
    pill: "bg-status-info-bg text-status-info-text border-status-info-border",
    dot: "bg-status-info-dot",
  },
  success: {
    pill: "bg-status-success-bg text-status-success-text border-status-success-border",
    dot: "bg-status-success-dot",
  },
  warning: {
    pill: "bg-status-warning-bg text-status-warning-text border-status-warning-border",
    dot: "bg-status-warning-dot",
  },
  danger: {
    pill: "bg-status-danger-bg text-status-danger-text border-status-danger-border",
    dot: "bg-status-danger-dot",
  },
};

export function StatusPill({
  status = "",
  tone,
  label,
  size = "sm",
  showDot = true,
  className,
}: StatusPillProps) {
  const resolved = resolveStatusMeta(status);
  const finalTone = tone ?? resolved.tone;
  const finalLabel = label ?? resolved.label;
  const styles = TONE_CLASSES[finalTone];

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-xs border font-medium whitespace-nowrap transition-colors",
        size === "sm" ? "h-5 px-1.5 text-[11px] gap-1" : "h-6 px-2 text-xs gap-1.5",
        styles.pill,
        className
      )}
    >
      {showDot && (
        <span
          className={cn("h-1.5 w-1.5 rounded-full shrink-0", styles.dot)}
          aria-hidden="true"
        />
      )}
      <span>{finalLabel}</span>
    </span>
  );
}
