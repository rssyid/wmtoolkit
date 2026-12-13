"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Clock } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { StatusPill } from "@/components/shared/status-pill";
import { CurrencyText } from "@/components/shared/currency-text";
import { EmptyState } from "@/components/shared/empty-state";
import { AfceBudgetBar } from "@/components/shared/afce-budget-bar";
import { SmartActionStepper } from "@/components/workspace/smart-action-stepper";
import { ProjectClosingDialog } from "@/components/workspace/project-closing-dialog";

import { AFCEActionDialog } from "@/components/afce/afce-action-dialog";
import { AFCECreateDialog } from "@/components/afce/afce-create-dialog";
import { AFCEEditDialog } from "@/components/afce/afce-edit-dialog";
import { PRRecordDialog } from "@/components/procurement/pr-record-dialog";
import { VendorEvaluationDialog } from "@/components/procurement/vendor-evaluation-dialog";
import { POCreateDialog } from "@/components/procurement/po-create-dialog";
import { USPKCreateDialog } from "@/components/services/uspk-create-dialog";
import { TechnicalEvaluationDialog } from "@/components/services/technical-evaluation-dialog";
import { SPKCreateDialog } from "@/components/services/spk-create-dialog";
import { DailyProgressDialog } from "@/components/progress/daily-progress-dialog";

import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { formatIDDate } from "@/lib/utils";
import { selectPrimaryAfceForProject } from "@/lib/afce-selection";
import { PurchaseRequisition, USPKItem } from "@/types";
import { toast } from "sonner";

export default function ProjectOverviewTab() {
  const params = useParams();
  const projectId = params?.projectId as string;
  const {
    projects,
    afces,
    prs,
    pos,
    vendorEvaluations,
    uspks,
    technicalEvaluations,
    spkContracts,
    dailyProgress,
    submitAfceApproval,
  } = useProjectsWorkflowState();
  const { canApproveProject, canManageProject, isViewerOnly } = useUserUiState();

  const currentProject = projects.find((p) => p.id === projectId);
  const canEditProjects = canManageProject(currentProject);
  const canApproveAfce = canApproveProject(currentProject);

  const {
    project,
    afce,
    projectPrs,
    projectPos,
    projectVendorEvals,
    projectUspks,
    projectTechEvals,
    projectSpks,
    projectLogs,
  } = useMemo(() => {
    const proj = currentProject;
    const activeAfce = selectPrimaryAfceForProject(afces, projectId);
    const prList = prs.filter((p) => p.projectId === projectId && !p.deletedAt);
    const prIdSet = new Set(prList.map((p) => p.id));
    const poList = pos.filter((p) => p.projectId === projectId && !p.deletedAt);
    const vendorEvalList = vendorEvaluations.filter((ve) => prIdSet.has(ve.prId));
    const uspkList = uspks.filter((u) => u.projectId === projectId && !u.deletedAt);
    const uspkIdSet = new Set(uspkList.map((u) => u.id));
    const techEvalList = technicalEvaluations.filter(
      (te) => te.projectId === projectId && uspkIdSet.has(te.uspkId)
    );
    const spkList = spkContracts.filter((s) => s.projectId === projectId && !s.deletedAt);
    const logs = dailyProgress.filter((d) => d.projectId === projectId).slice(0, 5);
    return {
      project: proj,
      afce: activeAfce,
      projectPrs: prList,
      projectPos: poList,
      projectVendorEvals: vendorEvalList,
      projectUspks: uspkList,
      projectTechEvals: techEvalList,
      projectSpks: spkList,
      projectLogs: logs,
    };
  }, [
    currentProject,
    afces,
    prs,
    pos,
    vendorEvaluations,
    uspks,
    technicalEvaluations,
    spkContracts,
    dailyProgress,
    projectId,
  ]);

  const [afceDialogOpen, setAfceDialogOpen] = useState(false);
  const [afceEditDialogOpen, setAfceEditDialogOpen] = useState(false);
  const [afceCreateDialogOpen, setAfceCreateDialogOpen] = useState(false);
  const [prDialogOpen, setPrDialogOpen] = useState(false);
  const [vendorEvalDialogOpen, setVendorEvalDialogOpen] = useState(false);
  const [selectedPrForEval, setSelectedPrForEval] = useState<PurchaseRequisition | null>(null);
  const [poDialogOpen, setPoDialogOpen] = useState(false);
  const [selectedPrIdForPo, setSelectedPrIdForPo] = useState<string | undefined>(undefined);
  const [uspkDialogOpen, setUspkDialogOpen] = useState(false);
  const [techEvalDialogOpen, setTechEvalDialogOpen] = useState(false);
  const [selectedUspkForEval, setSelectedUspkForEval] = useState<USPKItem | null>(null);
  const [spkDialogOpen, setSpkDialogOpen] = useState(false);
  const [selectedUspkForSpk, setSelectedUspkForSpk] = useState<USPKItem | null>(null);
  const [progressDialogOpen, setProgressDialogOpen] = useState(false);
  const [closingDialogOpen, setClosingDialogOpen] = useState(false);
  const [isSubmittingAfce, setIsSubmittingAfce] = useState(false);

  if (!project) return null;

  const handleSubmitDraftAfce = async () => {
    if (!afce || isSubmittingAfce) return;
    setIsSubmittingAfce(true);
    try {
      const ok = await submitAfceApproval(
        afce.id,
        "Pengajuan dokumen AFCE dari ringkasan proyek."
      );
      if (ok) {
        toast.success("Pengajuan persetujuan AFCE sudah dikirim.");
      }
    } finally {
      setIsSubmittingAfce(false);
    }
  };

  return (
    <div className="space-y-5">
      <SmartActionStepper
        project={project}
        afce={afce}
        prs={projectPrs}
        pos={projectPos}
        vendorEvaluations={projectVendorEvals}
        uspks={projectUspks}
        technicalEvaluations={projectTechEvals}
        spkContracts={projectSpks}
        onSubmitDraftAfce={() => void handleSubmitDraftAfce()}
        onOpenAfceAction={() => setAfceDialogOpen(true)}
        onOpenAfceEdit={() => setAfceEditDialogOpen(true)}
        onOpenCreateAfce={() => setAfceCreateDialogOpen(true)}
        onOpenPrDialog={() => setPrDialogOpen(true)}
        onOpenVendorEvalDialog={(pr) => {
          setSelectedPrForEval(pr);
          setVendorEvalDialogOpen(true);
        }}
        onOpenPoDialog={(prId) => {
          setSelectedPrIdForPo(prId);
          setPoDialogOpen(true);
        }}
        onOpenUspkDialog={() => setUspkDialogOpen(true)}
        onOpenTechEvalDialog={(uspk) => {
          setSelectedUspkForEval(uspk);
          setTechEvalDialogOpen(true);
        }}
        onOpenSpkDialog={(uspkId) => {
          const matchUspk = projectUspks.find((u) => u.id === uspkId);
          setSelectedUspkForSpk(matchUspk || null);
          setSpkDialogOpen(true);
        }}
        onOpenProgressDialog={() => setProgressDialogOpen(true)}
        onOpenCloseProject={() => setClosingDialogOpen(true)}
        canApproveAfce={canApproveAfce}
        canEditProjects={canEditProjects}
        isViewerOnly={isViewerOnly}
      />

      <AfceBudgetBar
        projectId={projectId}
        afces={afces}
        pos={pos}
        spkContracts={spkContracts}
      />

      {/* 4 Kartu Metrik Ringkas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4 border-line bg-surface">
          <span className="text-xs text-ink-secondary font-medium block">
            Nilai anggaran AFCE
          </span>
          <span className="text-lg font-bold font-mono tabular-nums text-ink-primary mt-1 block">
            <CurrencyText value={project.afceValue} />
          </span>
          <div className="flex items-center justify-between text-[11px] mt-2 pt-2 border-t border-line-subtle text-ink-secondary">
            <span className="font-mono tabular-nums">Dokumen: {project.afceNumber}</span>
            <StatusPill status={project.afceStatus} size="sm" />
          </div>
        </Card>

        <Card className="p-4 border-line bg-surface">
          <span className="text-xs text-ink-secondary font-medium block">
            Durasi dan target selesai
          </span>
          <span className="text-lg font-bold font-mono tabular-nums text-ink-primary mt-1 block">
            {project.durationDays} hari
          </span>
          <div className="flex items-center justify-between text-[11px] mt-2 pt-2 border-t border-line-subtle text-ink-secondary tabular-nums">
            <span className="font-mono tabular-nums">Target: {formatIDDate(project.targetEndDate)}</span>
            {project.scheduleVarianceDays > 7 ? (
              <span className="text-status-danger-text font-semibold font-mono tabular-nums">
                +{project.scheduleVarianceDays} hari
              </span>
            ) : (
              <span className="text-brand-subtle-text font-semibold">
                Tepat waktu
              </span>
            )}
          </div>
        </Card>

        <Card className="p-4 border-line bg-surface">
          <span className="text-xs text-ink-secondary font-medium block">
            Pengadaan dan kontrak
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-lg font-bold font-mono tabular-nums text-ink-primary">
              {projectPrs.length} PR / {projectPos.length} PO
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] mt-2 pt-2 border-t border-line-subtle text-ink-secondary tabular-nums">
            <span>Jasa: {projectSpks.length} SPK</span>
            <Link
              href={`/workspace/${projectId}/procurement`}
              className="text-brand-subtle-text hover:underline font-medium"
            >
              Buka pengadaan
            </Link>
          </div>
        </Card>

        <Card className="p-4 border-line bg-surface">
          <span className="text-xs text-ink-secondary font-medium block">
            Progres fisik lapangan
          </span>
          <span className="text-lg font-bold font-mono tabular-nums text-brand-subtle-text mt-1 block">
            {project.progress}%
          </span>
          <div className="mt-2 pt-2 border-t border-line-subtle">
            <Progress value={project.progress} className="h-1.5" />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <Card className="border-line bg-surface">
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Progres item pekerjaan (WBS)
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Kemajuan fisik tiap item pekerjaan berbobot.
                </p>
              </div>
              <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                <Link href={`/workspace/${projectId}/execution?tab=work-items`}>
                  Kelola WBS
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="p-4 space-y-3.5">
              {(project.workItems || []).length === 0 ? (
                <EmptyState
                  title="Belum ada item pekerjaan yang terdaftar"
                  description="Tambahkan item pekerjaan (WBS) di tab Pelaksanaan dan Kurva-S."
                />
              ) : (
                (project.workItems || []).map((wi) => (
                  <div key={wi.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink-primary">{wi.name}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-ink-muted font-mono tabular-nums">
                          Bobot: {wi.weight}%
                        </span>
                        <span className="font-mono tabular-nums font-bold text-ink-primary">
                          {wi.progress}%
                        </span>
                      </div>
                    </div>
                    <Progress
                      value={wi.progress}
                      className="h-2"
                      indicatorClassName={
                        wi.progress >= 100
                          ? "bg-brand"
                          : wi.progress > 0
                          ? "bg-status-info-dot"
                          : "bg-surface-active"
                      }
                    />
                    <div className="flex items-center justify-between text-[11px] text-ink-secondary">
                      <span className="font-mono tabular-nums">
                        Jadwal: {formatIDDate(wi.startDate)} sampai {formatIDDate(wi.endDate)}
                      </span>
                      <StatusPill status={wi.status} size="sm" showDot={false} />
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="border-line bg-surface">
            <CardHeader className="pb-2 border-b border-line-subtle">
              <CardTitle className="text-sm font-semibold text-ink-primary">
                Spesifikasi dan uraian teknis proyek
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 text-xs space-y-3 leading-relaxed text-ink-secondary">
              <p>{project.description || "Belum ada uraian teknis proyek."}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-line-subtle pt-3 text-ink-primary">
                <div>
                  <span className="text-ink-muted block text-[11px]">
                    Lokasi kebun dan blok
                  </span>
                  <div className="flex flex-wrap items-center gap-1 mt-0.5">
                    {project.locationNames && project.locationNames.length > 0 ? (
                      <span className="font-semibold text-ink-primary text-xs">
                        {project.locationNames.join(", ")}
                      </span>
                    ) : (
                      <span className="font-semibold">{project.locationName || "-"}</span>
                    )}
                    {project.blockCodes && project.blockCodes.length > 0 ? (
                      <span className="text-ink-muted font-mono tabular-nums text-[11px]">
                        ({project.blockCodes.join(", ")})
                      </span>
                    ) : project.blockCode ? (
                      <span className="text-ink-muted font-mono tabular-nums text-[11px]">
                        ({project.blockCode})
                      </span>
                    ) : null}
                  </div>
                </div>
                <div>
                  <span className="text-ink-muted block text-[11px]">
                    PIC proyek
                  </span>
                  <span className="font-semibold">{project.picName || "-"}</span>
                </div>
                <div>
                  <span className="text-ink-muted block text-[11px]">
                    Kategori proyek
                  </span>
                  <span className="font-semibold text-brand-subtle-text">
                    {project.projectCategoryName || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-ink-muted block text-[11px]">
                    Jenis dan pengadaan
                  </span>
                  <span className="font-semibold">
                    {project.projectType} / {project.procurementType}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="border-status-warning-border bg-surface">
            <CardHeader className="pb-2 border-b border-line-subtle">
              <CardTitle className="text-sm font-semibold text-ink-primary">Status persetujuan AFCE</CardTitle>
            </CardHeader>
            <CardContent className="p-3.5 space-y-2 text-xs">
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-semibold text-ink-primary block">
                    {project.approvalStatus}
                  </span>
                  <span className="text-[11px] text-ink-muted mt-0.5 block">
                    Tingkat penyetuju: {afce?.currentApproverRole || "Water Management"}
                  </span>
                </div>
                <StatusPill status={project.afceStatus} size="sm" />
              </div>

              {project.afceStatus !== "Approved" ? (
                <div className="pt-2">
                  <Button
                    asChild
                    size="sm"
                    className="w-full text-xs h-9 border border-status-warning-border bg-status-warning-bg text-status-warning-text hover:bg-status-warning-bg/80 font-semibold"
                  >
                    <Link href={`/workspace/${projectId}/afce`}>
                      {project.afceStatus === "Pending Approval"
                        ? "Catat persetujuan AFCE"
                        : "Buka modul AFCE"}
                    </Link>
                  </Button>
                </div>
              ) : (
                <div className="pt-1.5 flex items-center justify-between text-[11px] text-ink-secondary border-t border-line-subtle">
                  <span>Tanggal disahkan</span>
                  <span className="font-mono tabular-nums font-bold text-brand-subtle-text">
                    {formatIDDate(afce?.approvedAt || project.lastUpdated)}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-line bg-surface">
            <CardHeader className="pb-2 border-b border-line-subtle flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Aktivitas lapangan terbaru
                </CardTitle>
              </div>
              <Link
                href={`/workspace/${projectId}/execution?tab=progress`}
                className="text-xs text-brand-subtle-text hover:underline font-medium"
              >
                Lihat semua
              </Link>
            </CardHeader>
            <CardContent className="p-3 divide-y divide-line-subtle">
              {projectLogs.length === 0 ? (
                <p className="text-xs text-ink-muted py-4 text-center">
                  Belum ada catatan aktivitas harian.
                </p>
              ) : (
                projectLogs.map((log) => (
                  <div key={log.id} className="py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between text-ink-muted">
                      <span className="font-mono tabular-nums text-[11px]">{formatIDDate(log.date)}</span>
                      <span className="text-[11px] bg-sidebar border border-line-subtle text-ink-secondary px-1.5 py-0.5 rounded font-medium">
                        {log.weather}
                      </span>
                    </div>
                    <p className="font-medium text-ink-primary">{log.activity}</p>
                    <div className="flex items-center gap-3 text-[11px] text-ink-secondary tabular-nums">
                      {log.manpower !== undefined && <span>Tenaga: {log.manpower} orang</span>}
                      <span>Progres WBS: {log.progressPercent}%</span>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {afce && (
        <>
          <AFCEActionDialog
            open={afceDialogOpen}
            onOpenChange={setAfceDialogOpen}
            afce={afce}
          />
          <AFCEEditDialog
            open={afceEditDialogOpen}
            onOpenChange={setAfceEditDialogOpen}
            afce={afce}
          />
        </>
      )}
      <AFCECreateDialog
        open={afceCreateDialogOpen}
        onOpenChange={setAfceCreateDialogOpen}
        project={project}
      />
      <PRRecordDialog open={prDialogOpen} onOpenChange={setPrDialogOpen} project={project} />
      {selectedPrForEval && (
        <VendorEvaluationDialog
          open={vendorEvalDialogOpen}
          onOpenChange={setVendorEvalDialogOpen}
          project={project}
          pr={selectedPrForEval}
        />
      )}
      <POCreateDialog
        open={poDialogOpen}
        onOpenChange={setPoDialogOpen}
        project={project}
        preselectedPrId={selectedPrIdForPo}
      />
      <USPKCreateDialog open={uspkDialogOpen} onOpenChange={setUspkDialogOpen} project={project} />
      <TechnicalEvaluationDialog
        open={techEvalDialogOpen}
        onOpenChange={setTechEvalDialogOpen}
        project={project}
        uspk={selectedUspkForEval}
      />
      <SPKCreateDialog
        open={spkDialogOpen}
        onOpenChange={setSpkDialogOpen}
        project={project}
        preselectedUspk={selectedUspkForSpk}
      />
      <DailyProgressDialog
        open={progressDialogOpen}
        onOpenChange={setProgressDialogOpen}
        project={project}
      />
      <ProjectClosingDialog
        open={closingDialogOpen}
        onOpenChange={setClosingDialogOpen}
        project={project}
      />
    </div>
  );
}
