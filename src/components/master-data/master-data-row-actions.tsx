"use client";

import React from "react";
import { Edit2, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface MasterDataRowActionsProps {
  canManageSystem: boolean;
  isActive: boolean;
  entityName: string;
  onEdit: () => void;
  onToggleStatus?: () => void;
  onDelete: () => void;
  isToggling?: boolean;
  disableToggle?: boolean;
  disableToggleReason?: string;
  disableDelete?: boolean;
  disableDeleteReason?: string;
}

/** Tombol aksi baris standar pada tabel Master Data (Ubah, Aktifkan/Nonaktifkan, Hapus). */
export function MasterDataRowActions({
  canManageSystem,
  isActive,
  entityName,
  onEdit,
  onToggleStatus,
  onDelete,
  isToggling = false,
  disableToggle = false,
  disableToggleReason,
  disableDelete = false,
  disableDeleteReason,
}: MasterDataRowActionsProps) {
  if (!canManageSystem) {
    return <span className="text-[11px] text-ink-muted">Hanya baca</span>;
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={onEdit}
        className="min-h-[36px] sm:min-h-0 sm:h-7 text-xs px-2 gap-1"
      >
        <Edit2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        <span>Ubah</span>
      </Button>

      {onToggleStatus && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isToggling || disableToggle}
          title={disableToggle ? disableToggleReason : undefined}
          onClick={onToggleStatus}
          className={cn(
            "min-h-[36px] sm:min-h-0 sm:h-7 text-xs px-2 gap-1",
            isActive
              ? "text-status-warning-text hover:bg-status-warning-bg"
              : "text-status-success-text hover:bg-status-success-bg"
          )}
        >
          {isToggling && (
            <Loader2 className="w-3 h-3 animate-spin" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>{isActive ? "Nonaktifkan" : "Aktifkan"}</span>
        </Button>
      )}

      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disableDelete}
        aria-label={`Hapus ${entityName}`}
        title={disableDelete ? disableDeleteReason : `Hapus ${entityName}`}
        onClick={onDelete}
        className="min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 sm:h-7 px-2 text-xs text-status-danger-text hover:bg-status-danger-bg"
      >
        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
      </Button>
    </div>
  );
}
