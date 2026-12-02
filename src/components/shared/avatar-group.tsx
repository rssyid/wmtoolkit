"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface AvatarGroupItem {
  id?: string;
  name: string;
  avatarUrl?: string | null;
  role?: string;
}

export interface AvatarGroupProps {
  users: AvatarGroupItem[];
  max?: number;
  size?: "xs" | "sm" | "md";
  emptyLabel?: string;
  className?: string;
}

const SIZE_MAP = {
  xs: { box: "h-6 w-6 text-[10px]", px: 24, overlap: "-space-x-1.5" },
  sm: { box: "h-7 w-7 text-[11px]", px: 28, overlap: "-space-x-2" },
  md: { box: "h-8 w-8 text-xs", px: 32, overlap: "-space-x-2" },
} as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AvatarGroup({
  users,
  max = 3,
  size = "xs",
  emptyLabel = "Belum ditugaskan",
  className,
}: AvatarGroupProps) {
  const [failedUrls, setFailedUrls] = React.useState<Record<string, boolean>>({});
  if (!users || users.length === 0) {
    return (
      <span className={cn("text-xs text-ink-muted whitespace-nowrap", className)}>
        {emptyLabel}
      </span>
    );
  }

  const safeMax = Math.max(1, max);
  const visible = users.slice(0, safeMax);
  const overflow = users.slice(safeMax);
  const sizeCfg = SIZE_MAP[size];

  return (
    <div
      className={cn("inline-flex items-center", sizeCfg.overlap, className)}
      role="group"
      aria-label={`Personel terlibat: ${users.map((u) => u.name).join(", ")}`}
    >
      {visible.map((user, index) => {
        const titleText = user.role ? `${user.name} (${user.role})` : user.name;
        const key = user.id ?? `${user.name}-${index}`;
        const avatarSrc = user.avatarUrl || undefined;
        const showImage = Boolean(avatarSrc) && !failedUrls[avatarSrc as string];

        return (
          <div
            key={key}
            title={titleText}
            className={cn(
              "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-brand-border bg-brand-subtle font-semibold text-brand-subtle-text ring-2 ring-surface select-none",
              sizeCfg.box
            )}
          >
            {showImage && avatarSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarSrc}
                alt={user.name}
                width={sizeCfg.px}
                height={sizeCfg.px}
                loading="lazy"
                onError={() =>
                  setFailedUrls((prev) => ({
                    ...prev,
                    [avatarSrc]: true,
                  }))
                }
                className="h-full w-full object-cover"
              />
            ) : (
              <span aria-hidden="true">{getInitials(user.name)}</span>
            )}
          </div>
        );
      })}

      {overflow.length > 0 && (
        <div
          title={overflow.map((u) => (u.role ? `${u.name} (${u.role})` : u.name)).join(", ")}
          className={cn(
            "relative inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-surface-active font-semibold text-ink-primary ring-2 ring-surface tabular-nums select-none",
            sizeCfg.box
          )}
        >
          <span aria-hidden="true">+{overflow.length}</span>
          <span className="sr-only">
            {overflow.length} personel lainnya: {overflow.map((u) => u.name).join(", ")}
          </span>
        </div>
      )}
    </div>
  );
}
