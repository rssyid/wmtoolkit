"use client";

import React from "react";
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  ShieldCheck,
  FileText,
  UserCheck,
  Calendar,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusPill } from "@/components/shared/status-pill";
import { AFCEDocument, AFCEApprovalLevelItem } from "@/types";
import { formatIDDate } from "@/lib/utils";

interface AFCEStepperProps {
  afce: AFCEDocument;
  onOpenActionDialog?: (level: AFCEApprovalLevelItem, action: "Approve" | "Revise" | "Reject") => void;
}

export function AFCEStepper({ afce, onOpenActionDialog }: AFCEStepperProps) {
  const levels = afce.approvalMatrixLevels || [];

  if (levels.length === 0) {
    return null;
  }

  return (
    <Card className="overflow-hidden border-line bg-surface">
      <CardHeader className="pb-3 border-b border-line-subtle bg-sidebar flex flex-row flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
          <CardTitle className="text-sm font-semibold text-ink-primary">
            Alur Persetujuan Berjenjang SAP (Approval Stepper)
          </CardTitle>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-ink-secondary">
            Tingkat Saat Ini:
          </span>
          <Badge variant="outline" className="text-xs font-mono tabular-nums font-bold bg-surface">
            Level {afce.status === "Approved" ? levels.length : afce.currentLevel} dari {levels.length} ({afce.currentApproverRole})
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5">
        <div className="relative">
          {/* Stepper Pipeline Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
            {levels.map((item, index) => {
              const isApproved = item.status === "Approved";
              const isPending = item.status === "Pending";
              const isWaiting = item.status === "Waiting";
              const isNeedRevision = item.status === "Need Revision";
              const isRejected = item.status === "Rejected";

              return (
                <div
                  key={item.id || `level-${index}`}
                  className={`relative rounded-xl border p-3.5 transition-colors duration-150 flex flex-col justify-between ${
                    isApproved
                      ? "bg-status-success-bg border-status-success-border"
                      : isPending
                      ? "bg-status-warning-bg border-status-warning-border ring-1 ring-status-warning-border"
                      : isNeedRevision
                      ? "bg-status-warning-bg border-status-warning-border"
                      : isRejected
                      ? "bg-status-danger-bg border-status-danger-border"
                      : "bg-sidebar border-line-subtle"
                  }`}
                >
                  <div>
                    {/* Top Step Header */}
                    <div className="flex items-center justify-between gap-1.5 mb-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold font-mono tabular-nums ${
                            isApproved
                              ? "border border-status-success-border bg-status-success-bg text-status-success-text"
                              : isPending
                              ? "border border-status-warning-border bg-status-warning-bg text-status-warning-text"
                              : isNeedRevision
                              ? "border border-status-warning-border bg-status-warning-bg text-status-warning-text"
                              : isRejected
                              ? "border border-status-danger-border bg-status-danger-bg text-status-danger-text"
                              : "bg-surface text-ink-secondary border border-line"
                          }`}
                        >
                          {index + 1}
                        </span>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                          Level {item.level}
                        </span>
                      </div>

                      <StatusPill status={item.status} size="sm" />
                    </div>

                    {/* Role Title */}
                    <h4 className="text-xs font-bold text-ink-primary line-clamp-1 mb-1">
                      {item.label}
                    </h4>

                    {/* Approver Details */}
                    {isApproved && item.approverName && (
                      <div className="space-y-1 text-[11px] text-ink-secondary pt-1 border-t border-status-success-border">
                        <div className="flex items-center gap-1 text-ink-primary font-medium">
                          <UserCheck className="w-3 h-3 text-status-success-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="truncate">{item.approverName}</span>
                        </div>
                        {item.decidedAt && (
                          <div className="flex items-center gap-1 text-[10px] font-mono tabular-nums">
                            <Calendar className="w-3 h-3 text-ink-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span>{formatIDDate(item.decidedAt)}</span>
                          </div>
                        )}
                        {item.sapDocNumber && (
                          <div className="flex items-center gap-1 text-[10px] font-mono tabular-nums text-status-success-text">
                            <FileText className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span className="truncate">{item.sapDocNumber}</span>
                          </div>
                        )}
                        {item.note && (
                          <p className="text-[10px] italic text-ink-secondary line-clamp-2 pt-0.5">
                            &quot;{item.note}&quot;
                          </p>
                        )}
                      </div>
                    )}

                    {isPending && (
                      <div className="text-[11px] text-ink-secondary pt-1 border-t border-status-warning-border space-y-1">
                        <p className="font-medium text-status-warning-text">
                          {item.approverJabatan || item.label}
                        </p>
                        <p className="text-[10px]">
                          Menunggu input hasil evaluasi SAP kebun/holding.
                        </p>
                      </div>
                    )}

                    {isWaiting && (
                      <div className="text-[10px] text-ink-muted pt-1 border-t border-line-subtle">
                        <p>{item.approverJabatan || item.label}</p>
                        <p className="italic">Akan aktif setelah level sebelumnya disetujui.</p>
                      </div>
                    )}
                  </div>

                  {/* Interactive Action Button on Pending Step */}
                  {isPending && onOpenActionDialog && (
                    <div className="pt-3 mt-2">
                      <Button
                        size="sm"
                        onClick={() => onOpenActionDialog(item, "Approve")}
                        className="w-full text-xs h-8 gap-1 font-semibold"
                      >
                        <CheckCircle2 className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" /> Catat Otorisasi
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
