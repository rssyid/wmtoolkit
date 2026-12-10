"use client";

import React from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface MasterDataDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  entityLabel: string;
  entityName?: string;
  entityCode?: string;
  description?: string;
  usageWarning?: string | null;
  isDeleting: boolean;
  onConfirm: () => void;
  onDeactivateInstead?: () => void;
  confirmLabel?: string;
}

/** Dialog konfirmasi hapus terstandar dengan peringatan relasi aktif dan opsi nonaktifkan. */
export function MasterDataDeleteDialog({
  open,
  onOpenChange,
  title,
  entityLabel,
  entityName,
  entityCode,
  description,
  usageWarning,
  isDeleting,
  onConfirm,
  onDeactivateInstead,
  confirmLabel = "Hapus permanen",
}: MasterDataDeleteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base flex items-center gap-2 text-status-danger-text">
            <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed pt-1">
            {description ?? (
              <>
                Hapus {entityLabel}{" "}
                <span className="font-medium text-ink-primary">{entityName}</span>
                {entityCode ? (
                  <>
                    {" "}
                    (<span className="font-mono">{entityCode}</span>)
                  </>
                ) : null}
                ? Data yang sudah dihapus tidak dapat dikembalikan dan tidak lagi tersedia di pilihan proyek.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        {usageWarning && (
          <div
            role="note"
            className="rounded-md border border-status-warning-border bg-status-warning-bg px-3 py-2.5 text-xs text-status-warning-text space-y-1"
          >
            <p className="font-semibold">Catatan pemakaian data</p>
            <p className="leading-relaxed">{usageWarning}</p>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isDeleting}
            className="min-h-[40px] sm:min-h-0"
          >
            Batal
          </Button>
          {usageWarning && onDeactivateInstead && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onDeactivateInstead}
              disabled={isDeleting}
              className="min-h-[40px] sm:min-h-0"
            >
              Nonaktifkan saja
            </Button>
          )}
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={onConfirm}
            isLoading={isDeleting}
            className="min-h-[40px] sm:min-h-0 gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{confirmLabel}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
