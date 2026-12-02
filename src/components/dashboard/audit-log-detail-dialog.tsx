"use client";

import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/shared/status-pill";
import { AuditLog, AuditLogAction } from "@/types";
import { formatIDDate, formatWibTime, type StatusTone } from "@/lib/utils";
import {
  ShieldCheck,
  User,
  Globe,
  Clock,
  Layers,
  FileCode,
  Terminal,
} from "lucide-react";

interface AuditLogDetailDialogProps {
  log: AuditLog | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function getAuditActionTone(action: AuditLogAction): StatusTone {
  switch (action) {
    case "CREATE":
    case "APPROVE":
      return "success";
    case "RELEASE":
    case "SUBMIT":
      return "info";
    case "UPDATE":
      return "warning";
    case "REJECT":
      return "danger";
    default:
      return "neutral";
  }
}

export function AuditLogDetailDialog({
  log,
  open,
  onOpenChange,
}: AuditLogDetailDialogProps) {
  if (!log) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-3xl overflow-x-hidden overflow-y-auto border-line bg-surface-elevated text-ink-primary">
        <DialogHeader className="min-w-0 border-b border-line-subtle pb-3">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 pr-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="shrink-0 rounded-md bg-brand-subtle p-1.5 text-brand-subtle-text">
                <ShieldCheck className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base font-semibold text-ink-primary">
                  Rincian Jejak Audit Sistem
                </DialogTitle>
                <DialogDescription className="break-all font-mono text-xs text-ink-secondary tabular-nums">
                  ID: {log.id} / Tercatat Immutable
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <StatusPill
                tone={getAuditActionTone(log.action)}
                label={log.action}
                size="sm"
                showDot={false}
              />
              <span className="rounded-xs border border-line-subtle bg-sidebar px-2 py-0.5 font-mono text-xs font-medium text-ink-secondary">
                {log.entityType}
              </span>
            </div>
          </div>
        </DialogHeader>

        {/* Metadata Header Grid */}
        <div className="grid min-w-0 grid-cols-1 gap-3 rounded-lg border border-line-subtle bg-sidebar p-3 text-xs sm:grid-cols-2 md:grid-cols-4">
          <div className="min-w-0 space-y-0.5">
            <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              <User className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              <span>Pelaku / Pengguna</span>
            </span>
            <p className="truncate font-semibold text-ink-primary">{log.userName}</p>
            <p className="truncate text-[11px] text-ink-secondary">
              {log.userJabatan || log.userRole || "User"}
            </p>
          </div>

          <div className="min-w-0 space-y-0.5">
            <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              <Globe className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              <span>Alamat IP Origin</span>
            </span>
            <p className="break-all font-mono font-medium text-ink-primary tabular-nums">
              {log.ipAddress}
            </p>
            <p className="text-[11px] text-ink-secondary">Jaringan Intranet Kebun</p>
          </div>

          <div className="min-w-0 space-y-0.5">
            <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              <Clock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              <span>Waktu Transaksi</span>
            </span>
            <p className="font-medium text-ink-primary tabular-nums">
              {formatIDDate(log.createdAt, true)}
            </p>
            <p className="font-mono text-[11px] text-ink-secondary tabular-nums">
              {formatWibTime(log.createdAt, true)} WIB
            </p>
          </div>

          <div className="min-w-0 space-y-0.5">
            <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              <Layers className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              <span>Entitas Target</span>
            </span>
            <p
              className="truncate font-semibold text-ink-primary"
              title={log.entityTitle || log.entityId}
            >
              {log.entityTitle || log.entityId}
            </p>
            <p className="break-all font-mono text-[11px] text-ink-secondary tabular-nums">
              {log.entityId}
            </p>
          </div>
        </div>

        {/* Operational Notes */}
        {log.notes && (
          <div className="min-w-0 rounded-md border border-line-subtle bg-sidebar p-3 text-xs">
            <span className="mb-0.5 block font-semibold text-ink-primary">
              Catatan Operasional:
            </span>
            <p className="break-words italic text-ink-secondary">&ldquo;{log.notes}&rdquo;</p>
          </div>
        )}

        {/* Side-by-Side Diff Inspector */}
        <div className="mt-1 min-w-0 space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
              <FileCode className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
              <span>Perbandingan Snapshot Data (Before vs After JSON Diff)</span>
            </span>
            <span className="text-[11px] text-ink-muted">
              Format Objek Database Sesuai docs/DATA-MODEL.md
            </span>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
            {/* Before Data Panel */}
            <div className="flex min-w-0 flex-col overflow-hidden rounded-md border border-status-danger-border bg-surface">
              <div className="flex items-center justify-between border-b border-status-danger-border bg-status-danger-bg px-3 py-1.5 text-xs font-semibold text-status-danger-text">
                <span>SEBELUM PERUBAHAN (BEFORE)</span>
                <span className="font-mono text-[11px] tabular-nums">
                  {log.beforeData ? `${Object.keys(log.beforeData).length} Field` : "Initial"}
                </span>
              </div>
              <div className="min-w-0 flex-1 overflow-x-hidden p-3 font-mono text-[11px] leading-relaxed">
                {log.beforeData ? (
                  <pre className="m-0 w-full max-w-full whitespace-pre-wrap break-all [overflow-wrap:anywhere] text-ink-primary">
                    {JSON.stringify(log.beforeData, null, 2)}
                  </pre>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center py-6 text-xs italic text-ink-muted">
                    <span>- Tidak Ada Data Sebelumnya -</span>
                    <span className="mt-0.5 text-[10px]">(Objek Baru Dibuat)</span>
                  </div>
                )}
              </div>
            </div>

            {/* After Data Panel */}
            <div className="flex min-w-0 flex-col overflow-hidden rounded-md border border-status-success-border bg-surface">
              <div className="flex items-center justify-between border-b border-status-success-border bg-status-success-bg px-3 py-1.5 text-xs font-semibold text-status-success-text">
                <span>SESUDAH PERUBAHAN (AFTER)</span>
                <span className="font-mono text-[11px] tabular-nums">
                  {log.afterData ? `${Object.keys(log.afterData).length} Field` : "Deleted"}
                </span>
              </div>
              <div className="min-w-0 flex-1 overflow-x-hidden p-3 font-mono text-[11px] leading-relaxed">
                {log.afterData ? (
                  <pre className="m-0 w-full max-w-full whitespace-pre-wrap break-all [overflow-wrap:anywhere] text-ink-primary">
                    {JSON.stringify(log.afterData, null, 2)}
                  </pre>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center py-6 text-xs italic text-ink-muted">
                    <span>- Data Dihapus -</span>
                    <span className="mt-0.5 text-[10px]">(Entitas Dinonaktifkan/Soft Delete)</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Technical Signature */}
        <div className="flex min-w-0 items-center gap-2 border-t border-line-subtle pt-2 text-[11px] text-ink-muted">
          <Terminal className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">Client: {log.userAgent || "Desktop Browser Intranet"}</span>
        </div>

        <DialogFooter className="min-w-0 border-t border-line-subtle pt-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
