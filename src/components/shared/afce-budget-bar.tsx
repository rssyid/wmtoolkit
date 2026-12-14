"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert, Wallet } from "lucide-react";
import { AFCEDocument, PurchaseOrder, SPKContract } from "@/types";
import { cn } from "@/lib/utils";
import { CurrencyText } from "@/components/shared/currency-text";
import { Progress } from "@/components/ui/progress";

export interface ProjectBudgetSummary {
  approvedAfceValue: number;
  committedPoValue: number;
  committedSpkValue: number;
  totalCommitted: number;
  remainingBudget: number;
  utilizationPercent: number;
  isOverBudget: boolean;
}

export function computeProjectBudgetSummary(params: {
  projectId: string;
  afces: AFCEDocument[];
  pos: PurchaseOrder[];
  spkContracts: SPKContract[];
}): ProjectBudgetSummary {
  const { projectId, afces, pos, spkContracts } = params;

  const approvedAfceValue = afces
    .filter((a) => a.projectId === projectId && !a.deletedAt && a.status === "Approved")
    .reduce((sum, a) => sum + Number(a.value || 0), 0);

  const committedPoValue = pos
    .filter((p) => p.projectId === projectId && !p.deletedAt && p.status !== "Cancelled")
    .reduce((sum, p) => sum + Number(p.poValue || 0), 0);

  const committedSpkValue = spkContracts
    .filter((s) => s.projectId === projectId && !s.deletedAt)
    .reduce((sum, s) => sum + Number(s.value || 0), 0);

  const totalCommitted = committedPoValue + committedSpkValue;
  const remainingBudget = approvedAfceValue - totalCommitted;
  const utilizationPercent =
    approvedAfceValue > 0 ? Math.round((totalCommitted / approvedAfceValue) * 100) : 0;
  const isOverBudget = approvedAfceValue > 0 && totalCommitted > approvedAfceValue;

  return {
    approvedAfceValue,
    committedPoValue,
    committedSpkValue,
    totalCommitted,
    remainingBudget,
    utilizationPercent,
    isOverBudget,
  };
}

interface AfceBudgetBarProps {
  projectId: string;
  afces: AFCEDocument[];
  pos: PurchaseOrder[];
  spkContracts: SPKContract[];
  compact?: boolean;
  className?: string;
}

export function AfceBudgetBar({
  projectId,
  afces,
  pos,
  spkContracts,
  compact = false,
  className,
}: AfceBudgetBarProps) {
  const summary = computeProjectBudgetSummary({ projectId, afces, pos, spkContracts });

  if (summary.approvedAfceValue <= 0) {
    return (
      <div
        className={cn(
          "rounded-lg border border-line bg-surface px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs",
          className
        )}
      >
        <div className="flex items-center gap-2 text-ink-secondary">
          <Wallet className="h-4 w-4 text-ink-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>
            Plafon anggaran AFCE: <strong className="text-ink-primary">Belum ada AFCE disetujui</strong>
          </span>
        </div>
        {summary.totalCommitted > 0 && (
          <span className="font-mono tabular-nums text-status-warning-text font-semibold">
            Komitmen tercatat: <CurrencyText value={summary.totalCommitted} />
          </span>
        )}
      </div>
    );
  }

  const isNearLimit = !summary.isOverBudget && summary.utilizationPercent >= 85;
  const clampedPercent = Math.min(100, Math.max(0, summary.utilizationPercent));

  return (
    <div
      className={cn(
        "rounded-lg border px-3.5 py-3 space-y-2 text-xs",
        summary.isOverBudget
          ? "border-status-danger-border bg-status-danger-bg"
          : isNearLimit
          ? "border-status-warning-border bg-status-warning-bg"
          : "border-line bg-surface",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {summary.isOverBudget ? (
            <ShieldAlert
              className="h-4 w-4 text-status-danger-text shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          ) : isNearLimit ? (
            <AlertTriangle
              className="h-4 w-4 text-status-warning-text shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              className="h-4 w-4 text-status-success-text shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}
          <span className="font-semibold text-ink-primary">
            Kontrol anggaran AFCE (PO + SPK)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
          <span className="text-ink-secondary">
            AFCE: <strong className="text-ink-primary"><CurrencyText value={summary.approvedAfceValue} /></strong>
          </span>
          <span className="text-ink-secondary">
            Komitmen:{" "}
            <strong
              className={
                summary.isOverBudget ? "text-status-danger-text" : "text-ink-primary"
              }
            >
              <CurrencyText value={summary.totalCommitted} />
            </strong>{" "}
            <span className="text-[11px] text-ink-muted">({summary.utilizationPercent}%)</span>
          </span>
          <span className="text-ink-secondary">
            {summary.isOverBudget ? "Selisih melebihi anggaran:" : "Sisa anggaran:"}{" "}
            <strong
              className={
                summary.isOverBudget
                  ? "text-status-danger-text"
                  : isNearLimit
                  ? "text-status-warning-text"
                  : "text-status-success-text"
              }
            >
              <CurrencyText value={Math.abs(summary.remainingBudget)} />
            </strong>
          </span>
        </div>
      </div>

      <Progress
        value={clampedPercent}
        aria-label={`Serapan anggaran AFCE ${clampedPercent}%`}
        className="h-1.5 bg-surface-active"
        indicatorClassName={
          summary.isOverBudget
            ? "bg-status-danger-text"
            : isNearLimit
            ? "bg-status-warning-text"
            : "bg-brand"
        }
      />

      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-secondary font-mono tabular-nums">
          <span>
            PO barang: <strong className="text-ink-primary"><CurrencyText value={summary.committedPoValue} /></strong>
          </span>
          <span>
            SPK jasa: <strong className="text-ink-primary"><CurrencyText value={summary.committedSpkValue} /></strong>
          </span>
        </div>
      )}
    </div>
  );
}
