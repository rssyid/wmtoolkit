"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Calendar,
  FileCheck2,
  FileText,
  ListTodo,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { StatusPill } from "@/components/shared/status-pill";
import { PriorityFlag, type PriorityLevel } from "@/components/shared/priority-flag";
import { AvatarGroup, type AvatarGroupItem } from "@/components/shared/avatar-group";
import { SlideOverDrawer } from "@/components/shared/slide-over-drawer";
import { CurrencyText } from "@/components/shared/currency-text";
import { EmptyState } from "@/components/shared/empty-state";
import { ApprovalSheetDownloadButton } from "@/components/workspace/approval-sheet-download-button";
import { cn, formatIDDate } from "@/lib/utils";
import type { AFCEDocument, AppUser, Project, WorkItem } from "@/types";

export function resolveProjectPriority(p: Project): PriorityLevel {
  if (p.scheduleVarianceDays > 7 || p.ewsStatus === "Critical") return "urgent";
  if (p.scheduleVarianceDays > 0 || p.ewsStatus === "Warning") return "high";
  if (p.status === "In Progress") return "normal";
  return "low";
}

export function resolveProjectAssignees(
  p: Project,
  users: AppUser[]
): AvatarGroupItem[] {
  const matchedUser = p.picId
    ? users.find((u) => u.id === p.picId)
    : users.find((u) => u.name === p.picName);
  if (matchedUser) {
    return [
      {
        id: matchedUser.id,
        name: matchedUser.name,
        avatarUrl: matchedUser.avatarUrl,
        role: matchedUser.jabatan || matchedUser.role,
      },
    ];
  }
  if (p.picName) {
    return [{ name: p.picName, role: "PIC Proyek" }];
  }
  return [];
}

export function ProjectPreviewDrawer({
  project,
  afceDoc,
  users,
  generatedBy,
  open,
  onOpenChange,
}: {
  project: Project | null;
  afceDoc?: AFCEDocument;
  users: AppUser[];
  generatedBy?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [hideCompleted, setHideCompleted] = useState(false);
  const projectId = project?.id ?? null;

  useEffect(() => {
    setHideCompleted(false);
  }, [projectId]);

  const workItems = useMemo(() => project?.workItems || [], [project]);
  const completedCount = workItems.filter(
    (w) => w.status === "Completed" || w.progress >= 100
  ).length;
  const openCount = workItems.length - completedCount;
  const totalWeight = workItems.reduce((acc, curr) => acc + (curr.weight || 0), 0);

  const filteredWorkItems = useMemo(() => {
    if (hideCompleted) {
      return workItems.filter((w) => w.status !== "Completed" && w.progress < 100);
    }
    return workItems;
  }, [workItems, hideCompleted]);

  if (!project) return null;

  const latestApproval =
    afceDoc && afceDoc.history && afceDoc.history.length > 0
      ? afceDoc.history[afceDoc.history.length - 1]
      : null;

  const isDelayed = project.scheduleVarianceDays > 7;
  const assignees = resolveProjectAssignees(project, users);

  return (
    <SlideOverDrawer
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      code={project.code}
      title={project.name}
      description={`${project.locationName}${project.companyName ? ` / ${project.companyName}` : ""}${project.blockCode ? ` / Blok ${project.blockCode}` : ""}`}
      status={<StatusPill status={project.status} size="sm" />}
      footer={
        <>
          <ApprovalSheetDownloadButton
            project={project}
            afce={afceDoc}
            generatedBy={generatedBy}
            size="sm"
            compactLabel
            align="end"
            className="h-10 sm:h-7 text-xs"
          />
          <Button asChild variant="outline" size="sm">
            <Link href={`/workspace/${project.id}/execution?tab=work-items`}>
              <ListTodo className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Kelola WBS</span>
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/workspace/${project.id}/afce`}>
              <FileText className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Dokumen AFCE</span>
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href={`/workspace/${project.id}`}>
              <span>Buka proyek</span>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-line-subtle bg-sidebar p-3 text-xs">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              PIC dan urgensi
            </span>
            <div className="flex items-center gap-2">
              <AvatarGroup users={assignees} size="xs" />
              <PriorityFlag
                priority={resolveProjectPriority(project)}
                variant="pill"
                size="sm"
              />
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              Target dan deviasi
            </span>
            <div className="font-medium text-ink-primary tabular-nums">
              {formatIDDate(project.targetEndDate)}
            </div>
            <div
              className={cn(
                "text-[11px] font-medium tabular-nums",
                isDelayed ? "text-status-danger-text" : "text-status-success-text"
              )}
            >
              {project.scheduleVarianceDays > 0
                ? `+${project.scheduleVarianceDays} hari terlambat`
                : "Sesuai jadwal"}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              Nomor AFCE dan nilai
            </span>
            <div className="font-mono font-medium text-ink-primary tabular-nums">
              {project.afceNumber}
            </div>
            <div className="font-semibold text-ink-primary">
              <CurrencyText value={project.afceValue} />
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              Nomor SAP dan persetujuan
            </span>
            <div className="font-mono text-ink-primary tabular-nums">
              {project.sapDocNumber || afceDoc?.sapDocNumber || "Draf"}
            </div>
            <div className="pt-0.5">
              <StatusPill status={project.afceStatus} size="sm" showDot={false} />
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-line-subtle bg-surface p-3 text-xs">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-ink-primary">
            <FileCheck2 className="h-3.5 w-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
            <span>Catatan persetujuan AFCE</span>
          </div>
          {latestApproval ? (
            <p className="text-ink-secondary">
              <span className="font-medium text-ink-primary">
                {latestApproval.approverName} ({latestApproval.approverRole}):
              </span>{" "}
              &ldquo;{latestApproval.note || "Disetujui"}&rdquo;
            </p>
          ) : (
            <p className="text-ink-muted">
              {project.approvalStatus || "Menunggu verifikasi lapangan."}
            </p>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-2">
            <div>
              <h3 className="text-xs font-semibold text-ink-primary">
                Item pekerjaan (WBS)
              </h3>
              <p className="text-[11px] text-ink-muted tabular-nums">
                {completedCount} dari {workItems.length} selesai ({openCount} berjalan) | Bobot{" "}
                {totalWeight}%
              </p>
            </div>

            <label className="flex cursor-pointer select-none items-center gap-2 text-xs text-ink-secondary hover:text-ink-primary">
              <Switch
                checked={hideCompleted}
                onCheckedChange={setHideCompleted}
                className="scale-90"
              />
              <span>Sembunyikan selesai</span>
            </label>
          </div>

          {workItems.length === 0 ? (
            <EmptyState
              compact
              title="Belum ada item pekerjaan (WBS)"
              description="Tambahkan item pekerjaan agar progres fisik dan pengadaan proyek bisa dipantau."
              icon={<ListTodo className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
              actionLabel="Tambah item pekerjaan"
              actionHref={`/workspace/${project.id}/execution?tab=work-items`}
              className="bg-sidebar/50"
            />
          ) : filteredWorkItems.length === 0 ? (
            <EmptyState
              compact
              title="Semua item pekerjaan sudah selesai"
              description="Seluruh item pekerjaan sudah mencapai 100%. Matikan opsi sembunyikan selesai untuk melihat daftar lengkap."
              icon={<ListTodo className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
              actionLabel="Tampilkan semua item"
              onAction={() => setHideCompleted(false)}
              className="bg-sidebar/50"
            />
          ) : (
            <div className="space-y-2">
              {filteredWorkItems.map((wi: WorkItem) => (
                <div
                  key={wi.id}
                  className="space-y-2 rounded-md border border-line-subtle bg-surface p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink-primary" title={wi.name}>
                        {wi.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted tabular-nums">
                        <span className="rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0 font-mono text-[10px] font-medium text-ink-secondary">
                          Bobot {wi.weight}%
                        </span>
                        <span>{wi.type === "Physical" ? "Fisik" : "Material"}</span>
                        <span>/</span>
                        <span>{wi.procurementType}</span>
                        <span>/</span>
                        <span>{wi.progressMode === "Daily" ? "Harian" : "Mingguan"}</span>
                      </div>
                    </div>
                    <StatusPill status={wi.status} size="sm" className="shrink-0" />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-ink-secondary">Realisasi progres</span>
                      <span className="font-mono font-semibold text-ink-primary">
                        {wi.progress}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-active">
                      <div
                        className="h-full bg-brand transition-[width] duration-150"
                        style={{ width: `${Math.min(100, Math.max(0, wi.progress))}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-line-subtle pt-1.5 text-[11px] text-ink-muted tabular-nums">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Calendar className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        {formatIDDate(wi.startDate)} - {formatIDDate(wi.endDate)}
                      </span>
                    </span>
                    {wi.phase && <span className="truncate max-w-[120px]">{wi.phase}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SlideOverDrawer>
  );
}
