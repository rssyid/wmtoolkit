"use client";

import React from "react";
import Link from "next/link";
import { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type KPICardTone = "brand" | "info" | "warning" | "danger" | "neutral";

interface KPICardProps {
  title: string;
  value: number | string;
  icon: LucideIcon;
  trendText: string;
  trendType?: "positive" | "negative" | "warning" | "neutral";
  href: string;
  tone?: KPICardTone;
  accentColor?: string;
}

const ICON_TONE_CLASSES: Record<KPICardTone, string> = {
  brand: "bg-brand-subtle text-brand-subtle-text",
  info: "bg-status-info-bg text-status-info-text",
  warning: "bg-status-warning-bg text-status-warning-text",
  danger: "bg-status-danger-bg text-status-danger-text",
  neutral: "border border-line-subtle bg-sidebar text-ink-secondary",
};

export function KPICard({
  title,
  value,
  icon: Icon,
  trendText,
  trendType = "neutral",
  href,
  tone = "neutral",
}: KPICardProps) {
  return (
    <Link
      href={href}
      className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
    >
      <Card className="group border-line bg-surface transition-colors duration-150 hover:border-brand-border hover:bg-surface-hover">
        <CardContent className="flex flex-col justify-between gap-2 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-ink-secondary transition-colors group-hover:text-ink-primary">
              {title}
            </span>
            <div
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                ICON_TONE_CLASSES[tone]
              )}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="text-[20px] font-bold leading-7 tracking-tight text-ink-primary tabular-nums">
              {value}
            </div>
            <p
              className={cn(
                "truncate text-[11px] font-medium tabular-nums",
                trendType === "positive" && "text-status-success-text",
                trendType === "negative" && "text-status-danger-text",
                trendType === "warning" && "text-status-warning-text",
                trendType === "neutral" && "text-ink-muted"
              )}
            >
              {trendText}
            </p>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
