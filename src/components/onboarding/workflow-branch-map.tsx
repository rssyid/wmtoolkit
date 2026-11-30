"use client";

import React from "react";
import {
  ArrowDown,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Circle,
  Compass,
  Package,
} from "lucide-react";
import { OnboardingStepId, OnboardingStepView } from "@/lib/onboarding-guide";
import { cn } from "@/lib/utils";

interface WorkflowBranchMapProps {
  steps: OnboardingStepView[];
  selectedStepId: OnboardingStepId;
  onSelectStep: (stepId: OnboardingStepId) => void;
}

function StepNodeButton({
  step,
  isSelected,
  onSelect,
  subtitle,
  tone = "neutral",
}: {
  step?: OnboardingStepView;
  isSelected: boolean;
  onSelect: (id: OnboardingStepId) => void;
  subtitle?: string;
  tone?: "neutral" | "barang" | "jasa";
}) {
  if (!step) return null;

  const statusText = step.isCompleted
    ? "Selesai"
    : isSelected
    ? "Dipilih"
    : "Belum";

  return (
    <button
      type="button"
      onClick={() => onSelect(step.id)}
      aria-pressed={isSelected}
      className={cn(
        "w-full min-h-[44px] text-left rounded-lg border p-3 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
        isSelected
          ? "border-brand ring-2 ring-[var(--focus-ring)] bg-brand-subtle"
          : tone === "barang"
          ? "border-status-info-border bg-surface hover:bg-status-info-bg/50"
          : tone === "jasa"
          ? "border-brand-border bg-surface hover:bg-brand-subtle/50"
          : "border-line bg-surface hover:bg-surface-hover"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-mono tabular-nums font-semibold text-ink-muted">
          Tahap {step.order} &bull; {step.phase}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0",
            step.isCompleted
              ? "border-status-success-border bg-status-success-bg text-status-success-text"
              : isSelected
              ? "border-brand-border bg-brand-subtle text-brand-subtle-text"
              : "border-line bg-sidebar text-ink-muted"
          )}
        >
          {step.isCompleted ? (
            <CheckCircle2 className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
          ) : isSelected ? (
            <Compass className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Circle className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>{statusText}</span>
        </span>
      </div>

      <p className="mt-1 text-xs font-bold text-ink-primary leading-snug">
        {step.title}
      </p>
      {subtitle && (
        <p className="mt-1 text-[11px] text-ink-secondary leading-relaxed">
          {subtitle}
        </p>
      )}
    </button>
  );
}

export function WorkflowBranchMap({
  steps,
  selectedStepId,
  onSelectStep,
}: WorkflowBranchMapProps) {
  const byId = new Map(steps.map((s) => [s.id, s]));

  const step1 = byId.get("profile-setup");
  const step2 = byId.get("create-project");
  const step3 = byId.get("afce-approval");
  const step4 = byId.get("goods-track");
  const step5 = byId.get("service-track");
  const step6 = byId.get("execution-progress");
  const step7 = byId.get("reports-monitoring");

  return (
    <div className="rounded-lg border border-line bg-surface p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-ink-primary">
            Peta Alur Kerja End-to-End WM-Toolkit
          </h2>
          <p className="text-xs text-ink-secondary">
            Pilih salah satu tahap di bawah untuk membaca langkah praktik dan aturan sistemnya.
          </p>
        </div>
        <span className="text-[11px] font-medium text-ink-muted">
          Satu proyek dapat menjalankan Jalur Barang dan Jalur Jasa secara paralel
        </span>
      </div>

      {/* Fase 1: Pra-Otorisasi */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
        <StepNodeButton
          step={step1}
          isSelected={selectedStepId === "profile-setup"}
          onSelect={onSelectStep}
          subtitle="Profil PIC, unit kebun, dan notifikasi"
        />
        <StepNodeButton
          step={step2}
          isSelected={selectedStepId === "create-project"}
          onSelect={onSelectStep}
          subtitle="Wizard 4 langkah + WBS 100% + AFCE awal"
        />
        <StepNodeButton
          step={step3}
          isSelected={selectedStepId === "afce-approval"}
          onSelect={onSelectStep}
          subtitle="Catat persetujuan SAP hingga status Approved"
        />
      </div>

      {/* Titik Percabangan */}
      <div className="flex items-center gap-3 py-1">
        <div className="h-px flex-1 bg-line" />
        <div className="inline-flex items-center gap-1.5 rounded-md border border-status-warning-border bg-status-warning-bg px-3 py-1 text-[11px] font-semibold text-status-warning-text">
          <ArrowDown className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>AFCE Approved: Percabangan Paralel Terbuka</span>
        </div>
        <div className="h-px flex-1 bg-line" />
      </div>

      {/* Fase 2: Dua Cabang Paralel */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Cabang Jalur Barang */}
        <div className="rounded-lg border border-status-info-border bg-status-info-bg/40 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-status-info-text">
              <Package className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Cabang 1: Jalur Pengadaan Barang</span>
            </div>
            <span className="text-[10px] font-mono tabular-nums text-status-info-text">
              1 PR : N PO
            </span>
          </div>

          <StepNodeButton
            step={step4}
            isSelected={selectedStepId === "goods-track"}
            onSelect={onSelectStep}
            tone="barang"
            subtitle="PR SAP -> Evaluasi Vendor (Recommended) -> PO -> GR & BAST (Progres Material Otomatis)"
          />

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-status-info-text pt-0.5">
            <span>PR Rilis</span>
            <ArrowRight className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Evaluasi Vendor</span>
            <ArrowRight className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>PO Material</span>
            <ArrowRight className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>GR &amp; BAST</span>
          </div>
        </div>

        {/* Cabang Jalur Jasa */}
        <div className="rounded-lg border border-brand-border bg-brand-subtle/40 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-brand-subtle-text">
              <Briefcase className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Cabang 2: Jalur Pekerjaan Jasa</span>
            </div>
            <span className="text-[10px] font-mono tabular-nums text-brand-subtle-text">
              1 USPK : 1 SPK
            </span>
          </div>

          <div className="space-y-2">
            <StepNodeButton
              step={step5}
              isSelected={selectedStepId === "service-track"}
              onSelect={onSelectStep}
              tone="jasa"
              subtitle="USPK (Vendor / Swakelola) -> Evaluasi Teknis -> Kontrak SPK Aktif"
            />
            <StepNodeButton
              step={step6}
              isSelected={selectedStepId === "execution-progress"}
              onSelect={onSelectStep}
              tone="jasa"
              subtitle="Progres Fisik Terpadu (Harian/Mingguan), Kurva-S Otomatis, Gantt & Berkas Drive"
            />
          </div>
        </div>
      </div>

      {/* Fase 3: Pelaporan & Penutupan */}
      <div className="pt-1">
        <StepNodeButton
          step={step7}
          isSelected={selectedStepId === "reports-monitoring"}
          onSelect={onSelectStep}
          subtitle="Pantau EWS di Dashboard, tindak lanjuti Notifikasi, lalu ekspor Laporan Portofolio Excel/CSV"
        />
      </div>
    </div>
  );
}
