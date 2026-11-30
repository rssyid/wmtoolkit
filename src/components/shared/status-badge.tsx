"use client";

import React from "react";
import { StatusPill } from "@/components/shared/status-pill";
import { cn } from "@/lib/utils";

interface StatusBadgeProps {
  status: string;
  className?: string;
  showDot?: boolean;
}

export function StatusBadge({ status, className, showDot = true }: StatusBadgeProps) {
  return (
    <StatusPill
      status={status}
      size="sm"
      showDot={showDot}
      className={cn(className)}
    />
  );
}
