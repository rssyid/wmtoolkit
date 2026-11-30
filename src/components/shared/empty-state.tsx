"use client";

import React from "react";
import { FolderSearch } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export function EmptyState({
  title = "Tidak ada data yang cocok",
  description = "Coba sesuaikan kata kunci pencarian atau ubah filter untuk menemukan apa yang Anda cari.",
  actionLabel,
  onAction,
  icon,
}: EmptyStateProps) {
  return (
    <div className="my-4 flex flex-col items-center justify-center rounded-lg border border-dashed border-line bg-surface p-8 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-line-subtle bg-sidebar text-ink-muted">
        {icon || <FolderSearch className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
      </div>
      <h4 className="mb-1 text-sm font-semibold tracking-tight text-ink-primary">{title}</h4>
      <p className="mb-4 max-w-sm text-xs leading-relaxed text-ink-secondary">{description}</p>
      {actionLabel && onAction && (
        <Button size="sm" variant="outline" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
