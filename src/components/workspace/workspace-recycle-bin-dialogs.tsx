"use client";

import React, { useState } from "react";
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
import { CurrencyText } from "@/components/shared/currency-text";
import type { Project } from "@/types";

export function SoftDeleteProjectDialog({
  open,
  onOpenChange,
  project,
  onConfirmDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project | null;
  onConfirmDelete: (projectId: string) => Promise<boolean>;
}) {
  const [isDeleting, setIsDeleting] = useState(false);

  if (!project) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-line bg-surface-elevated text-ink-primary">
        <DialogHeader>
          <div className="flex items-center gap-2 text-status-danger-text">
            <Trash2 className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            <DialogTitle className="text-base font-semibold">
              Pindahkan Proyek ke Recycle Bin
            </DialogTitle>
          </div>
          <DialogDescription className="pt-1 text-xs text-ink-secondary">
            Apakah Anda yakin ingin memindahkan proyek ini ke Recycle Bin?
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1 rounded-lg border border-status-danger-border bg-status-danger-bg p-3 text-xs text-status-danger-text">
          <p className="font-semibold">
            <span className="font-mono tabular-nums">{project.code}</span> - {project.name}
          </p>
          <p className="tabular-nums">
            Lokasi: {project.locationName} / Nilai:{" "}
            <CurrencyText value={project.afceValue} />
          </p>
        </div>

        <p className="text-[11px] leading-relaxed text-ink-secondary">
          Proyek ini tidak akan dihapus permanen. Anda dapat memulihkannya kapan saja melalui tab{" "}
          <strong>Recycle Bin</strong> di halaman Workspace.
        </p>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isDeleting}
            onClick={() => onOpenChange(false)}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            isLoading={isDeleting}
            disabled={isDeleting}
            onClick={async () => {
              if (isDeleting) return;
              setIsDeleting(true);
              try {
                const ok = await onConfirmDelete(project.id);
                if (ok) {
                  onOpenChange(false);
                }
              } finally {
                setIsDeleting(false);
              }
            }}
          >
            Pindahkan ke Recycle Bin
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function HardDeleteProjectDialog({
  open,
  onOpenChange,
  project,
  onConfirmHardDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project | null;
  onConfirmHardDelete: (projectId: string) => Promise<boolean>;
}) {
  const [isHardDeleting, setIsHardDeleting] = useState(false);

  if (!project) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-status-danger-border bg-surface-elevated text-ink-primary">
        <DialogHeader>
          <div className="flex items-center gap-2 text-status-danger-text">
            <AlertTriangle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            <DialogTitle className="text-base font-semibold text-status-danger-text">
              Hapus Proyek Secara Permanen
            </DialogTitle>
          </div>
          <DialogDescription className="pt-1 text-xs text-ink-secondary">
            Tindakan ini bersifat destruktif dan <strong>tidak dapat dibatalkan</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1 rounded-lg border border-status-danger-border bg-status-danger-bg p-3 text-xs text-status-danger-text">
          <p className="font-semibold">
            <span className="font-mono tabular-nums">{project.code}</span> - {project.name}
          </p>
          <p className="tabular-nums">
            Lokasi: {project.locationName} / Nilai AFCE:{" "}
            <CurrencyText value={project.afceValue} />
          </p>
        </div>

        <div className="space-y-1.5 rounded-md border border-line-subtle bg-sidebar p-3 text-[11px] leading-relaxed text-ink-secondary">
          <p className="font-semibold text-ink-primary">
            Data yang akan dihapus permanen dari database:
          </p>
          <ul className="list-disc space-y-0.5 pl-4">
            <li>Struktur Rincian Kerja (WBS) &amp; Bobot Fisik</li>
            <li>Rencana Anggaran Biaya (BOQ) &amp; Estimasi Item</li>
            <li>Dokumen AFCE &amp; Riwayat Otorisasi Berjenjang</li>
            <li>Seluruh transaksi PR, PO, USPK, SPK, dan BAST</li>
            <li>Jurnal harian/mingguan dan seluruh berkas lampiran</li>
          </ul>
        </div>

        <DialogFooter className="gap-2 pt-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isHardDeleting}
            onClick={() => onOpenChange(false)}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            isLoading={isHardDeleting}
            onClick={async () => {
              setIsHardDeleting(true);
              try {
                await onConfirmHardDelete(project.id);
                onOpenChange(false);
              } finally {
                setIsHardDeleting(false);
              }
            }}
            className="gap-1.5"
          >
            {!isHardDeleting && (
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{isHardDeleting ? "Menghapus..." : "Ya, Hapus Permanen"}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EmptyRecycleBinDialog({
  open,
  onOpenChange,
  deletedCount,
  onConfirmEmpty,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deletedCount: number;
  onConfirmEmpty: () => Promise<boolean>;
}) {
  const [isEmptying, setIsEmptying] = useState(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-status-danger-border bg-surface-elevated text-ink-primary">
        <DialogHeader>
          <div className="flex items-center gap-2 text-status-danger-text">
            <AlertTriangle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            <DialogTitle className="text-base font-semibold text-status-danger-text">
              Kosongkan Seluruh Recycle Bin
            </DialogTitle>
          </div>
          <DialogDescription className="pt-1 text-xs text-ink-secondary tabular-nums">
            Apakah Anda yakin ingin menghapus permanen semua ({deletedCount}) proyek yang ada di tempat sampah?
          </DialogDescription>
        </DialogHeader>

        <p className="text-xs leading-relaxed text-ink-secondary tabular-nums">
          Seluruh data transaksi dan berkas yang terhubung dengan{" "}
          <strong className="text-ink-primary">{deletedCount} proyek</strong> ini akan
          dibersihkan selamanya dari database Neon PostgreSQL. Tindakan ini tidak dapat dibatalkan.
        </p>

        <DialogFooter className="gap-2 pt-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isEmptying}
            onClick={() => onOpenChange(false)}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            isLoading={isEmptying}
            onClick={async () => {
              setIsEmptying(true);
              try {
                await onConfirmEmpty();
                onOpenChange(false);
              } finally {
                setIsEmptying(false);
              }
            }}
            className="gap-1.5"
          >
            {!isEmptying && (
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>
              {isEmptying ? "Mengosongkan..." : "Ya, Kosongkan Recycle Bin"}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
