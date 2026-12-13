"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Eye,
  LayoutGrid,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { WorkflowBranchMap } from "@/components/onboarding/workflow-branch-map";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useOnboarding } from "@/context/onboarding-context";
import {
  GlossaryItem,
  ONBOARDING_FAQ,
  ONBOARDING_GLOSSARY,
  OnboardingStepId,
} from "@/lib/onboarding-guide";
import { cn } from "@/lib/utils";

type GlossaryCategoryFilter = "Semua" | GlossaryItem["category"];

const GLOSSARY_CATEGORIES: GlossaryCategoryFilter[] = [
  "Semua",
  "Otorisasi",
  "Jalur Barang",
  "Jalur Jasa",
  "Pelaksanaan",
  "Sistem",
];

export default function GuidePage() {
  const {
    isLoading,
    loadError,
    activeRole,
    canManageSystem,
  } = useUserUiState();
  const { refreshProjectsSlice } = useProjectsWorkflowState();
  const { refreshMasterDataSlice } = useMasterDataState();

  const handleRetryLoad = async () => {
    await Promise.all([
      refreshMasterDataSlice({ broadcast: false }),
      refreshProjectsSlice({ broadcast: false }),
    ]);
  };
  const {
    hydrated,
    steps,
    completedCount,
    totalSteps,
    progressPercent,
    isAllCompleted,
    nextRecommendedStep,
    referenceProject,
    dashboardWidgetHidden,
    openWelcomeModal,
    toggleManualStep,
    setDashboardWidgetHidden,
    resetOnboarding,
    resetAllUsersOnboarding,
  } = useOnboarding();

  const [selectedStepId, setSelectedStepId] =
    useState<OnboardingStepId>("profile-setup");
  const hasInitializedSelectionRef = useRef(false);
  const stepDetailRef = useRef<HTMLDivElement | null>(null);

  const [glossarySearch, setGlossarySearch] = useState("");
  const [glossaryCategory, setGlossaryCategory] =
    useState<GlossaryCategoryFilter>("Semua");
  const [openFaqIds, setOpenFaqIds] = useState<Record<string, boolean>>({
    "faq-sap-manual": true,
  });
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [isResettingSelf, setIsResettingSelf] = useState(false);
  const [resetAllDialogOpen, setResetAllDialogOpen] = useState(false);
  const [showWelcomeOnResetAll, setShowWelcomeOnResetAll] = useState(false);
  const [isResettingAll, setIsResettingAll] = useState(false);

  // Pilih tahap berikutnya yang belum selesai saat pertama kali data siap
  useEffect(() => {
    if (!hydrated || isLoading || hasInitializedSelectionRef.current) return;
    if (nextRecommendedStep) {
      setSelectedStepId(nextRecommendedStep.id);
    } else if (steps[0]) {
      setSelectedStepId(steps[0].id);
    }
    hasInitializedSelectionRef.current = true;
  }, [hydrated, isLoading, nextRecommendedStep, steps]);

  const selectedIndex = useMemo(
    () => Math.max(0, steps.findIndex((s) => s.id === selectedStepId)),
    [steps, selectedStepId]
  );
  const selectedStep = steps[selectedIndex] ?? steps[0];
  const prevStep = selectedIndex > 0 ? steps[selectedIndex - 1] : null;
  const nextStep =
    selectedIndex < steps.length - 1 ? steps[selectedIndex + 1] : null;

  const filteredGlossary = useMemo(() => {
    const q = glossarySearch.trim().toLowerCase();
    return ONBOARDING_GLOSSARY.filter((item) => {
      if (glossaryCategory !== "Semua" && item.category !== glossaryCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.fullName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [glossarySearch, glossaryCategory]);

  const handleSelectStepAndScroll = (stepId: OnboardingStepId) => {
    setSelectedStepId(stepId);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      stepDetailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleToggleFaq = (faqId: string) => {
    setOpenFaqIds((prev) => ({
      ...prev,
      [faqId]: !prev[faqId],
    }));
  };

  const handleConfirmReset = async () => {
    setIsResettingSelf(true);
    try {
      const ok = await resetOnboarding();
      if (ok) {
        setSelectedStepId("profile-setup");
        setResetDialogOpen(false);
        toast.success("Daftar panduan berhasil diatur ulang ke 0/7.");
      }
    } finally {
      setIsResettingSelf(false);
    }
  };

  const handleConfirmResetAllUsers = async () => {
    setIsResettingAll(true);
    try {
      const res = await resetAllUsersOnboarding({
        showWelcomeModal: showWelcomeOnResetAll,
      });
      if (res.success) {
        setSelectedStepId("profile-setup");
        setResetAllDialogOpen(false);
        setShowWelcomeOnResetAll(false);
        toast.success(
          `Progres Panduan PIC untuk ${res.affectedUsers ?? 0} akun pengguna berhasil diatur ulang ke 0/7.`
        );
      } else {
        toast.error(res.error || "Gagal mengatur ulang panduan semua pengguna.");
      }
    } finally {
      setIsResettingAll(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-8">
      {/* Header Halaman */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-brand-subtle-text">
            <BookOpen className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Panduan operasional pengguna baru</span>
          </div>
          <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary">
            Panduan operasional PIC
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary max-w-3xl leading-relaxed">
            Alur pencatatan proyek kebun sawit dari pembuatan proyek dan WBS, otorisasi AFCE berbasis SAP, pengadaan barang dan jasa, hingga progres fisik dan laporan portofolio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openWelcomeModal}
            className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1.5"
          >
            <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Ringkasan awal</span>
          </Button>

          {dashboardWidgetHidden && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setDashboardWidgetHidden(false);
                toast.success("Daftar panduan kembali ditampilkan di Dasbor.");
              }}
              className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Tampilkan daftar di Dasbor</span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setResetDialogOpen(true)}
            className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Atur ulang progres</span>
          </Button>

          {canManageSystem && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setShowWelcomeOnResetAll(false);
                setResetAllDialogOpen(true);
              }}
              className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1.5 border-status-warning-border text-status-warning-text bg-status-warning-bg/50 hover:bg-status-warning-bg"
            >
              <Users className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Atur ulang semua pengguna (0/7)</span>
            </Button>
          )}
        </div>
      </div>

      {/* State Memuat Data / Gangguan Server */}
      {isLoading ? (
        <div className="space-y-4" aria-label="Memuat data panduan">
          <div className="rounded-lg border border-line bg-surface p-5 space-y-3">
            <div className="h-5 w-64 rounded bg-line-subtle animate-pulse" />
            <div className="h-2.5 w-full rounded bg-line-subtle animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
              <div className="h-24 rounded-lg bg-line-subtle animate-pulse" />
              <div className="h-24 rounded-lg bg-line-subtle animate-pulse" />
              <div className="h-24 rounded-lg bg-line-subtle animate-pulse" />
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 h-72 rounded-lg border border-line bg-surface animate-pulse" />
            <div className="lg:col-span-8 h-72 rounded-lg border border-line bg-surface animate-pulse" />
          </div>
        </div>
      ) : loadError ? (
        <div className="rounded-lg border border-status-danger-border bg-status-danger-bg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="w-5 h-5 text-status-danger-text shrink-0 mt-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="space-y-1 text-xs">
              <h2 className="font-bold text-ink-primary">
                Gagal memuat status panduan dari server
              </h2>
              <p className="text-ink-secondary leading-relaxed">{loadError}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleRetryLoad()}
            className="min-h-[44px] sm:min-h-0 h-9 text-xs gap-1.5 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Muat ulang data</span>
          </Button>
        </div>
      ) : (
        <>
          {/* Konteks Role jika bukan PIC */}
          {activeRole !== "PIC" && (
            <div className="rounded-lg border border-status-info-border bg-status-info-bg/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2.5">
                <ShieldCheck
                  className="w-4 h-4 text-status-info-text shrink-0 mt-0.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="font-bold text-ink-primary">
                    Anda masuk sebagai peran {activeRole}
                  </p>
                  <p className="text-ink-secondary leading-relaxed">
                    {activeRole === "ADMIN"
                      ? "Panduan ini menjelaskan alur kerja harian PIC. Sebagai Admin, pastikan Master data kebun, kategori proyek, pengguna, dan matriks persetujuan sudah siap sebelum tim mencatat proyek."
                      : activeRole === "APPROVER"
                      ? "Panduan ini menjelaskan alur lengkap PIC. Fokus tugas Anda ada di tahap 3 (Otorisasi AFCE) untuk mencatat persetujuan SAP."
                      : "Panduan ini menjelaskan alur lengkap PIC. Akun Viewer Anda memakai mode lihat saja untuk meninjau progres proyek, Dasbor, dan Laporan."}
                  </p>
                </div>
              </div>
              {activeRole === "ADMIN" && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button asChild size="sm" variant="outline" className="h-9 text-xs">
                    <Link href="/master-data/locations">Master data kebun</Link>
                  </Button>
                  <Button asChild size="sm" variant="outline" className="h-9 text-xs">
                    <Link href="/master-data/approval-matrix">Matriks persetujuan</Link>
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Blok 1: Ringkasan Progres + Peta Alur Dua Cabang */}
          <div className="space-y-4">
            <div className="rounded-lg border border-line bg-surface p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-ink-primary">
                    Progres panduan Anda
                  </h2>
                  <Badge
                    variant="outline"
                    className="text-[11px] font-mono tabular-nums font-semibold border-brand-border bg-brand-subtle text-brand-subtle-text"
                  >
                    {completedCount} dari {totalSteps} tahap selesai ({progressPercent}%)
                  </Badge>
                </div>

                <Progress
                  value={progressPercent}
                  aria-label={`Progres panduan ${progressPercent}%`}
                  className="h-2.5 max-w-2xl"
                />

                <p className="text-xs text-ink-secondary">
                  {referenceProject ? (
                    <>
                      Proyek acuan tautan langsung:{" "}
                      <Link
                        href={`/workspace/${referenceProject.id}`}
                        className="font-mono font-semibold text-ink-primary hover:text-brand underline-offset-2 hover:underline rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                      >
                        {referenceProject.code}
                      </Link>{" "}
                      ({referenceProject.name})
                    </>
                  ) : (
                    "Belum ada proyek aktif di portofolio proyek. Mulai dari tahap 2 untuk membuat proyek pertama Anda."
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isAllCompleted ? (
                  <div className="inline-flex items-center gap-2 rounded-lg border border-status-success-border bg-status-success-bg px-3.5 py-2 text-xs font-semibold text-status-success-text">
                    <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Semua tahap panduan telah selesai</span>
                  </div>
                ) : (
                  nextRecommendedStep && (
                    <Button
                      asChild
                      size="sm"
                      className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1.5 font-semibold"
                    >
                      <Link href={nextRecommendedStep.resolvedHref}>
                        <span>Lanjut: {nextRecommendedStep.resolvedActionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </Link>
                    </Button>
                  )
                )}
              </div>
            </div>

            <WorkflowBranchMap
              steps={steps}
              selectedStepId={selectedStepId}
              onSelectStep={handleSelectStepAndScroll}
            />
          </div>

          {/* Blok 2: Panduan Langkah demi Langkah (Split Panel) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Daftar Tahap Kiri */}
            <aside
              aria-label="Daftar tahapan panduan"
              className="lg:col-span-4 lg:sticky lg:top-20 rounded-lg border border-line bg-surface p-3 space-y-1.5"
            >
              <p className="px-2 py-1 text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
                Daftar 7 tahap operasional
              </p>
              {steps.map((step) => {
                const isActive = step.id === selectedStepId;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setSelectedStepId(step.id)}
                    aria-current={isActive ? "step" : undefined}
                    className={cn(
                      "w-full min-h-[44px] flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      isActive
                        ? "border-brand bg-brand-subtle"
                        : "border-transparent hover:bg-surface-hover"
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold font-mono tabular-nums",
                        step.isCompleted
                          ? "bg-brand text-ink-on-accent"
                          : isActive
                          ? "border-2 border-brand text-brand-subtle-text"
                          : "bg-sidebar text-ink-muted border border-line"
                      )}
                    >
                      {step.isCompleted ? (
                        <Check className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                      ) : (
                        step.order
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold text-ink-muted">
                          {step.phase}
                        </span>
                      </div>
                      <p
                        className={cn(
                          "text-xs leading-snug mt-0.5",
                          isActive
                            ? "font-bold text-ink-primary"
                            : "font-medium text-ink-primary"
                        )}
                      >
                        {step.title}
                      </p>
                    </div>
                  </button>
                );
              })}
            </aside>

            {/* Detail Tahap Kanan */}
            {selectedStep && (
              <section
                ref={stepDetailRef}
                aria-label={`Detail ${selectedStep.title}`}
                className="lg:col-span-8 rounded-lg border border-line bg-surface p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-line-subtle">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[11px] font-semibold font-mono tabular-nums",
                          selectedStep.branch === "barang"
                            ? "border-status-info-border bg-status-info-bg text-status-info-text"
                            : selectedStep.branch === "jasa"
                            ? "border-brand-border bg-brand-subtle text-brand-subtle-text"
                            : "border-line bg-sidebar text-ink-primary"
                        )}
                      >
                        Tahap {selectedStep.order} &bull; {selectedStep.phase}
                      </Badge>
                      <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted tabular-nums">
                        <Clock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Estimasi {selectedStep.estimatedMinutes} menit</span>
                      </span>
                    </div>

                    <h2 className="text-lg sm:text-xl font-bold text-ink-primary leading-snug">
                      {selectedStep.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                      {selectedStep.objective}
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant={selectedStep.isCompleted ? "outline" : "default"}
                    onClick={() => toggleManualStep(selectedStep.id)}
                    className={cn(
                      "min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1.5 shrink-0",
                      selectedStep.isCompleted && "border-brand-border text-brand-subtle-text bg-brand-subtle"
                    )}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {selectedStep.isCompleted ? "Selesai" : "Tandai selesai"}
                    </span>
                  </Button>
                </div>

                {/* Prasyarat */}
                {selectedStep.prerequisites.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-bold text-ink-primary uppercase tracking-wider">
                      Prasyarat sebelum memulai
                    </h3>
                    <ul className="list-disc pl-5 space-y-1 text-xs text-ink-secondary leading-relaxed">
                      {selectedStep.prerequisites.map((req, idx) => (
                        <li key={idx}>{req}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Aturan & Guardrail Sistem */}
                {selectedStep.guardrails.length > 0 && (
                  <div className="rounded-lg border border-status-warning-border bg-status-warning-bg p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-status-warning-text">
                      <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>Aturan penting sistem</span>
                    </div>
                    <ul className="list-disc pl-5 space-y-1 text-xs text-ink-primary leading-relaxed">
                      {selectedStep.guardrails.map((rule, idx) => (
                        <li key={idx}>{rule}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Langkah Praktik */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold text-ink-primary uppercase tracking-wider">
                    Langkah praktik di WM-Toolkit
                  </h3>
                  <ol className="space-y-2.5">
                    {selectedStep.actions.map((act, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-3 rounded-lg border border-line bg-sidebar p-3 text-xs leading-relaxed text-ink-primary"
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-surface font-mono tabular-nums text-[11px] font-bold text-ink-primary border border-line">
                          {idx + 1}
                        </span>
                        <span>{act}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Footer Navigasi Tahap */}
                <div className="pt-4 border-t border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <Button
                    asChild
                    size="sm"
                    className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1.5 font-semibold"
                  >
                    <Link href={selectedStep.resolvedHref}>
                      <span>{selectedStep.resolvedActionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                  </Button>

                  <div className="flex items-center justify-between sm:justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!prevStep}
                      onClick={() => prevStep && setSelectedStepId(prevStep.id)}
                      className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Tahap sebelumnya</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!nextStep}
                      onClick={() => nextStep && setSelectedStepId(nextStep.id)}
                      className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1"
                    >
                      <span>Tahap berikutnya</span>
                      <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </section>
            )}
          </div>

          {/* Blok 3: Glosarium Istilah & Pertanyaan Umum */}
          <section
            aria-label="Referensi istilah dan pertanyaan umum"
            className="rounded-lg border border-line bg-surface p-4 sm:p-5 space-y-4"
          >
            <Tabs defaultValue="glosarium" className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line-subtle pb-3">
                <div>
                  <h2 className="text-base font-bold text-ink-primary">
                    Referensi operasional
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Arti singkatan SAP dan perkebunan sawit serta jawaban atas kendala umum di lapangan.
                  </p>
                </div>
                <TabsList variant="view-switcher" className="w-full sm:w-auto h-11">
                  <TabsTrigger value="glosarium" className="text-xs tabular-nums">
                    Glosarium istilah ({ONBOARDING_GLOSSARY.length})
                  </TabsTrigger>
                  <TabsTrigger value="faq" className="text-xs tabular-nums">
                    Pertanyaan umum ({ONBOARDING_FAQ.length})
                  </TabsTrigger>
                </TabsList>
              </div>

              {/* Tab Glosarium */}
              <TabsContent value="glosarium" className="space-y-4 mt-0">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                  <div className="w-full md:max-w-sm space-y-1">
                    <label
                      htmlFor="glossary-search"
                      className="text-xs font-semibold text-ink-primary block"
                    >
                      Cari istilah operasional
                    </label>
                    <div className="relative">
                      <Search
                        className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <Input
                        id="glossary-search"
                        value={glossarySearch}
                        onChange={(e) => setGlossarySearch(e.target.value)}
                        placeholder="Contoh: AFCE, BAST, USPK, Kurva-S"
                        className="pl-8 h-9 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {GLOSSARY_CATEGORIES.map((cat) => {
                      const active = glossaryCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setGlossaryCategory(cat)}
                          aria-pressed={active}
                          className={cn(
                            "px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                            active
                              ? "border-brand bg-brand text-ink-on-accent"
                              : "border-line bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                          )}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {filteredGlossary.length === 0 ? (
                  <EmptyState
                    icon={<Search className="w-7 h-7 opacity-60" strokeWidth={1.75} aria-hidden="true" />}
                    title="Istilah tidak ditemukan"
                    description={`Tidak ada istilah yang cocok dengan kata kunci "${glossarySearch}". Ubah atau hapus kata kunci pencarian.`}
                    actionLabel="Reset pencarian"
                    onAction={() => {
                      setGlossarySearch("");
                      setGlossaryCategory("Semua");
                    }}
                  />
                ) : (
                  <div className="divide-y divide-line-subtle rounded-lg border border-line bg-surface">
                    {filteredGlossary.map((item) => (
                      <div
                        key={item.term}
                        className="p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-start"
                      >
                        <div className="md:col-span-4 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-ink-primary">
                              {item.term}
                            </span>
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5">
                              {item.category}
                            </Badge>
                          </div>
                          <p className="text-[11px] font-medium text-ink-secondary">
                            {item.fullName}
                          </p>
                        </div>
                        <p className="md:col-span-8 text-xs text-ink-primary leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* Tab FAQ Operasional */}
              <TabsContent value="faq" className="space-y-2.5 mt-0">
                {ONBOARDING_FAQ.map((faq) => {
                  const isOpen = Boolean(openFaqIds[faq.id]);
                  return (
                    <div
                      key={faq.id}
                      className="rounded-lg border border-line bg-surface overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => handleToggleFaq(faq.id)}
                        className="w-full min-h-[44px] flex items-center justify-between gap-3 px-4 py-3 text-left text-xs font-semibold text-ink-primary hover:bg-surface-hover transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                      >
                        <span>{faq.question}</span>
                        <ChevronDown
                          className={cn(
                            "w-4 h-4 shrink-0 text-ink-muted transition-transform duration-150",
                            isOpen && "rotate-180"
                          )}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <div className="px-4 pb-3.5 pt-2 text-xs text-ink-secondary leading-relaxed border-t border-line-subtle space-y-2 bg-sidebar/50">
                          <p>{faq.answer}</p>
                          {faq.relatedStepId && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                handleSelectStepAndScroll(faq.relatedStepId!)
                              }
                              className="h-8 text-[11px] gap-1"
                            >
                              <Compass className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                              <span>Lihat tahap terkait</span>
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </TabsContent>
            </Tabs>
          </section>
        </>
      )}

      {/* Dialog Konfirmasi Atur Ulang Checklist */}
      <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Atur ulang progres panduan?
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed pt-1">
              Progres 7 tahap panduan akun Anda akan kembali ke 0/7 dan panel panduan di Dasbor ditampilkan lagi. Data proyek dan transaksi tidak berubah.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isResettingSelf}
              onClick={() => setResetDialogOpen(false)}
              className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs"
            >
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isResettingSelf}
              onClick={handleConfirmReset}
              className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1.5"
            >
              {isResettingSelf && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>Atur ulang ke 0/7</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Konfirmasi Admin Reset Panduan Semua Pengguna */}
      <Dialog open={resetAllDialogOpen} onOpenChange={setResetAllDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Atur ulang panduan semua pengguna (0/7)?
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed pt-1">
              Progres panduan seluruh akun pengguna akan kembali ke 0/7 di semua perangkat dan panel panduan di Dasbor ditampilkan lagi. Data proyek dan transaksi tidak berubah.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-start justify-between gap-3 rounded-lg border border-line bg-sidebar p-3">
            <div className="space-y-0.5">
              <label
                htmlFor="guide-reset-all-welcome"
                className="text-xs font-medium text-ink-primary cursor-pointer"
              >
                Tampilkan dialog sambutan awal untuk semua pengguna
              </label>
              <p className="text-[11px] text-ink-secondary">
                Jika aktif, dialog sambutan WM-Toolkit muncul kembali saat setiap pengguna membuka aplikasi.
              </p>
            </div>
            <Switch
              id="guide-reset-all-welcome"
              checked={showWelcomeOnResetAll}
              onCheckedChange={setShowWelcomeOnResetAll}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isResettingAll}
              onClick={() => setResetAllDialogOpen(false)}
              className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs"
            >
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isResettingAll}
              onClick={handleConfirmResetAllUsers}
              className="min-h-[44px] sm:min-h-0 h-10 sm:h-9 text-xs gap-1.5"
            >
              {isResettingAll && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>Atur ulang semua pengguna</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
