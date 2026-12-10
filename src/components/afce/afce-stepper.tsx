"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ShieldCheck,
  FileText,
  UserCheck,
  Calendar,
  Copy,
  Check,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusPill } from "@/components/shared/status-pill";
import {
  Timeline,
  TimelineItem,
  TimelineContent,
  TimelineHeader,
  TimelineTitle,
  TimelineMeta,
  TimelineDescription,
  type TimelineStatus,
} from "@/components/ui/timeline";
import { copyAfceTimelinePngToClipboard } from "@/lib/afce-timeline-image-capture";
import { AFCEDocument, AFCEApprovalLevelItem } from "@/types";
import { cn, formatIDDate } from "@/lib/utils";

interface AFCEStepperProps {
  afce: AFCEDocument;
  projectCode?: string;
  projectName?: string;
  onOpenActionDialog?: (level: AFCEApprovalLevelItem, action: "Approve" | "Revise" | "Reject") => void;
}

function resolveTimelineStatus(status: AFCEApprovalLevelItem["status"]): TimelineStatus {
  switch (status) {
    case "Approved":
      return "completed";
    case "Pending":
      return "active";
    case "Need Revision":
      return "warning";
    case "Rejected":
      return "danger";
    default:
      return "upcoming";
  }
}

export function AFCEStepper({
  afce,
  projectCode,
  projectName,
  onOpenActionDialog,
}: AFCEStepperProps) {
  const levels = afce.approvalMatrixLevels || [];
  const [isCopyingImage, setIsCopyingImage] = useState(false);
  const [justCopied, setJustCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (levels.length === 0) {
    return null;
  }

  const approvedCount = levels.filter((level) => level.status === "Approved").length;

  const handleCopyTimelineImage = async () => {
    try {
      setIsCopyingImage(true);
      const result = await copyAfceTimelinePngToClipboard(afce, {
        projectCode,
        projectName,
        generatedAt: new Date(),
      });
      if (result.copied) {
        setJustCopied(true);
        if (copyTimerRef.current) {
          clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = setTimeout(() => {
          setJustCopied(false);
        }, 2000);
        toast.success("Gambar alur persetujuan AFCE disalin ke papan klip.");
      } else if (result.downloadedFileName) {
        toast.info(
          `Papan klip dibatasi peramban. Gambar diunduh sebagai ${result.downloadedFileName}.`
        );
      }
    } catch (err) {
      console.error("Gagal menyalin gambar timeline AFCE:", err);
      toast.error("Gambar alur persetujuan AFCE belum bisa dibuat. Silakan coba lagi.");
    } finally {
      setIsCopyingImage(false);
    }
  };

  return (
    <Card className="overflow-hidden border-line bg-surface">
      <CardHeader className="pb-3 border-b border-line-subtle bg-sidebar flex flex-row flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
          <CardTitle className="text-sm font-semibold text-ink-primary">
            Alur persetujuan berjenjang SAP
          </CardTitle>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="text-xs font-mono tabular-nums font-semibold bg-surface">
            {approvedCount}/{levels.length} tingkat disetujui
          </Badge>
          {afce.status === "Approved" ? (
            <Badge variant="outline" className="text-xs font-mono tabular-nums font-bold bg-surface">
              Selesai
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs font-mono tabular-nums font-bold bg-surface">
              Level {afce.currentLevel}: {afce.currentApproverRole}
            </Badge>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleCopyTimelineImage()}
            disabled={isCopyingImage}
            aria-label="Salin gambar seluruh timeline persetujuan AFCE"
            className="h-9 sm:h-8 gap-1.5 text-xs bg-surface"
          >
            {isCopyingImage ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            ) : justCopied ? (
              <Check className="w-3.5 h-3.5 text-status-success-text" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>
              {isCopyingImage ? "Menyalin gambar..." : justCopied ? "Tersalin" : "Salin gambar"}
            </span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div
          role="region"
          tabIndex={0}
          aria-label="Daftar tahapan persetujuan AFCE yang dapat digulir"
          className="max-h-[420px] sm:max-h-[460px] overflow-y-auto p-4 sm:p-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]"
        >
          <Timeline aria-label="Alur persetujuan berjenjang AFCE">
          {levels.map((item, index) => {
            const isApproved = item.status === "Approved";
            const isPending = item.status === "Pending";
            const isWaiting = item.status === "Waiting";
            const isNeedRevision = item.status === "Need Revision";
            const isRejected = item.status === "Rejected";
            const isLast = index === levels.length - 1;
            const timelineStatus = resolveTimelineStatus(item.status);
            const hasDecisionRecord = isApproved || isNeedRevision || isRejected;

            return (
              <TimelineItem
                key={item.id || `level-${index}`}
                status={timelineStatus}
                active={isPending || isNeedRevision}
                isLast={isLast}
              >
                <TimelineContent isLast={isLast}>
                  <TimelineHeader>
                    <span
                      className={cn(
                        "font-mono text-xs font-medium tabular-nums",
                        isWaiting ? "text-ink-muted" : "text-ink-secondary"
                      )}
                    >
                      Level {item.level}
                    </span>
                    <TimelineTitle muted={isWaiting}>{item.label}</TimelineTitle>

                    {isApproved && (
                      <StatusPill
                        tone="success"
                        label="Disetujui"
                        size="sm"
                        showDot={false}
                        className="rounded-full px-2.5"
                      />
                    )}
                    {isPending && (
                      <span className="inline-flex h-5 items-center rounded-full bg-ink-primary px-2.5 text-[11px] font-semibold text-canvas whitespace-nowrap">
                        Sedang diproses
                      </span>
                    )}
                    {isNeedRevision && (
                      <StatusPill
                        tone="warning"
                        label="Perlu revisi"
                        size="sm"
                        showDot={false}
                        className="rounded-full px-2.5"
                      />
                    )}
                    {isRejected && (
                      <StatusPill
                        tone="danger"
                        label="Ditolak"
                        size="sm"
                        showDot={false}
                        className="rounded-full px-2.5"
                      />
                    )}
                    {isWaiting && (
                      <span className="inline-flex h-5 items-center rounded-full border border-line bg-surface px-2.5 text-[11px] font-medium text-ink-muted whitespace-nowrap">
                        Menunggu giliran
                      </span>
                    )}
                  </TimelineHeader>

                  <TimelineMeta muted={isWaiting}>
                    {hasDecisionRecord && item.decidedAt && (
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Calendar className="w-3 h-3 shrink-0 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                        <span>{formatIDDate(item.decidedAt)}</span>
                      </span>
                    )}

                    {hasDecisionRecord && item.approverName && (
                      <span className="inline-flex items-center gap-1 font-medium text-ink-primary">
                        <UserCheck
                          className={cn(
                            "w-3 h-3 shrink-0",
                            isApproved
                              ? "text-status-success-text"
                              : isNeedRevision
                              ? "text-status-warning-text"
                              : "text-status-danger-text"
                          )}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>{item.approverName}</span>
                      </span>
                    )}

                    {hasDecisionRecord && item.sapDocNumber && (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 font-mono tabular-nums",
                          isApproved ? "text-status-success-text" : "text-ink-secondary"
                        )}
                      >
                        <FileText className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>{item.sapDocNumber}</span>
                      </span>
                    )}

                    {isPending && (
                      <span className="inline-flex items-center gap-1 font-medium text-ink-primary">
                        <UserCheck className="w-3 h-3 shrink-0 text-ink-secondary" strokeWidth={1.75} aria-hidden="true" />
                        <span>{item.approverJabatan || item.label}</span>
                      </span>
                    )}

                    {isWaiting && (
                      <span className="inline-flex items-center gap-1 text-ink-muted">
                        <UserCheck className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>{item.approverJabatan || item.label}</span>
                      </span>
                    )}
                  </TimelineMeta>

                  {hasDecisionRecord && item.note && (
                    <TimelineDescription>
                      &quot;{item.note}&quot;
                    </TimelineDescription>
                  )}

                  {isPending && (
                    <TimelineDescription>
                      Menunggu pencatatan hasil persetujuan SAP.
                    </TimelineDescription>
                  )}

                  {isWaiting && (
                    <TimelineDescription muted>
                      Akan aktif setelah level sebelumnya disetujui.
                    </TimelineDescription>
                  )}

                  {isPending && onOpenActionDialog && (
                    <div className="mt-2.5">
                      <Button
                        size="sm"
                        onClick={() => onOpenActionDialog(item, "Approve")}
                        className="h-10 sm:h-8 gap-1.5 text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Catat persetujuan</span>
                      </Button>
                    </div>
                  )}
                </TimelineContent>
              </TimelineItem>
            );
          })}
          </Timeline>
        </div>
      </CardContent>
    </Card>
  );
}
