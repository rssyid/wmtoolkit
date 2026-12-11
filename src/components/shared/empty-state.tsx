"use client";

import React from "react";
import Link from "next/link";
import { FolderSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  actionVariant?: "default" | "outline";
  icon?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export function EmptyState({
  title = "Belum ada data yang cocok",
  description = "Ubah kata kunci pencarian atau filter untuk menemukan data yang Anda cari.",
  actionLabel,
  onAction,
  actionHref,
  actionVariant = "outline",
  icon,
  compact = false,
  className,
}: EmptyStateProps) {
  const hasAction = Boolean(actionLabel && (onAction || actionHref));

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-line bg-surface text-center",
        compact ? "my-0 px-4 py-5" : "my-4 p-8",
        className
      )}
    >
      <div
        className={cn(
          "flex items-center justify-center rounded-lg border border-line-subtle bg-sidebar text-ink-muted",
          compact ? "mb-2 h-8 w-8" : "mb-3 h-10 w-10"
        )}
      >
        {icon || (
          <FolderSearch
            className={compact ? "h-4 w-4" : "h-5 w-5"}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        )}
      </div>
      <p
        className={cn(
          "font-semibold tracking-tight text-ink-primary",
          compact ? "mb-0.5 text-xs" : "mb-1 text-sm"
        )}
      >
        {title}
      </p>
      <p
        className={cn(
          "max-w-sm text-xs leading-relaxed text-ink-secondary",
          hasAction ? (compact ? "mb-3" : "mb-4") : "mb-0"
        )}
      >
        {description}
      </p>
      {actionLabel && actionHref ? (
        <Button asChild size={compact ? "xs" : "sm"} variant={actionVariant}>
          <Link href={actionHref}>{actionLabel}</Link>
        </Button>
      ) : actionLabel && onAction ? (
        <Button size={compact ? "xs" : "sm"} variant={actionVariant} onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}
