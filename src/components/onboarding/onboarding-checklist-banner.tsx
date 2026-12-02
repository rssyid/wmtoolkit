"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  EyeOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { StatusPill } from "@/components/shared/status-pill";
import { useAppState } from "@/context/app-state-context";
import { useOnboarding } from "@/context/onboarding-context";
import { cn } from "@/lib/utils";

interface OnboardingChecklistBannerProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function OnboardingChecklistBanner({
  open,
  onOpenChange,
}: OnboardingChecklistBannerProps = {}) {
  const { isLoading } = useAppState();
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
    toggleManualStep,
    setDashboardWidgetHidden,
  } = useOnboarding();

  const [internalOpen, setInternalOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const isOpen = open ?? internalOpen;

  if (!isOpen) {
    return null;
  }

  if (isLoading) {
    return (
      <div
        role="status"
        aria-label="Memuat checklist onboarding"
        className="space-y-2.5 rounded-lg border border-line bg-surface p-4"
      >
        <div className="h-4 w-56 animate-pulse rounded-xs bg-surface-active" />
        <div className="h-2 w-full animate-pulse rounded-xs bg-surface-active" />
      </div>
    );
  }

  if (!hydrated || dashboardWidgetHidden || isAllCompleted) {
    return null;
  }

  return (
    <section
      aria-label="Checklist onboarding pengguna baru"
      className="overflow-hidden rounded-lg border border-brand-border bg-surface"
    >
      <div className="flex flex-col justify-between gap-3 bg-brand-subtle/40 p-4 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <BookOpen
              className="h-4 w-4 shrink-0 text-brand-subtle-text"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h2 className="text-sm font-semibold text-ink-primary">
              Panduan Awal Operasional PIC
            </h2>
            <StatusPill
              tone="success"
              label={`${completedCount}/${totalSteps} langkah selesai`}
              size="sm"
              showDot={false}
              className="font-mono tabular-nums"
            />
          </div>

          <div className="flex max-w-xl items-center gap-3">
            <Progress
              value={progressPercent}
              aria-label={`Progres onboarding ${progressPercent} persen`}
              className="h-2 flex-1 bg-surface-active"
              indicatorClassName="bg-brand"
            />
            <span className="shrink-0 font-mono text-[11px] font-semibold text-ink-primary tabular-nums">
              {progressPercent}%
            </span>
          </div>

          {nextRecommendedStep && (
            <p className="text-xs text-ink-secondary">
              Langkah berikutnya:{" "}
              <span className="font-semibold text-ink-primary tabular-nums">
                {nextRecommendedStep.order}. {nextRecommendedStep.title}
              </span>
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {nextRecommendedStep && !expanded && (
            <Button
              asChild
              size="sm"
              className="h-10 gap-1.5 text-xs sm:h-8"
            >
              <Link href={nextRecommendedStep.resolvedHref}>
                <span>{nextRecommendedStep.resolvedActionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="h-10 gap-1.5 text-xs sm:h-8"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Ringkas</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Tampilkan Daftar</span>
              </>
            )}
          </Button>

          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-10 gap-1.5 text-xs sm:h-8"
          >
            <Link href="/guide">
              <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Buka Panduan Lengkap</span>
            </Link>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setDashboardWidgetHidden(true);
              if (onOpenChange) {
                onOpenChange(false);
              } else {
                setInternalOpen(false);
              }
            }}
            className="h-10 gap-1.5 text-xs text-ink-secondary hover:text-ink-primary sm:h-8"
          >
            <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Sembunyikan</span>
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="divide-y divide-line-subtle border-t border-line bg-surface">
          {referenceProject && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-sidebar px-4 py-2 text-[11px] text-ink-secondary">
              <span>
                Proyek acuan tautan cepat:{" "}
                <strong className="font-mono font-semibold text-ink-primary tabular-nums">
                  {referenceProject.code}
                </strong>{" "}
                - {referenceProject.name}
              </span>
              <Link
                href={`/workspace/${referenceProject.id}`}
                className="font-medium text-brand hover:underline rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                Lihat Ringkasan Proyek
              </Link>
            </div>
          )}

          {steps.map((step) => (
            <div
              key={step.id}
              className={cn(
                "flex flex-col justify-between gap-3 px-4 py-3 transition-colors sm:flex-row sm:items-center",
                step.isCompleted && "bg-sidebar/60"
              )}
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <button
                  type="button"
                  aria-pressed={step.isCompleted}
                  aria-label={
                    step.isCompleted
                      ? `Batalkan tanda selesai untuk ${step.title}`
                      : `Tandai selesai untuk ${step.title}`
                  }
                  onClick={() => toggleManualStep(step.id)}
                  title="Klik untuk menandai selesai atau belum"
                  className={cn(
                    "mt-0.5 flex h-11 w-11 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-xs border text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    step.isCompleted
                      ? "border-brand bg-brand text-ink-on-accent"
                      : "border-line-strong bg-surface hover:border-brand"
                  )}
                >
                  {step.isCompleted ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                      {step.order}
                    </span>
                  )}
                </button>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "text-xs font-semibold tabular-nums",
                        step.isCompleted
                          ? "text-ink-muted line-through"
                          : "text-ink-primary"
                      )}
                    >
                      {step.order}. {step.title}
                    </span>
                    <StatusPill
                      tone={
                        step.branch === "barang"
                          ? "info"
                          : step.branch === "jasa"
                          ? "success"
                          : "neutral"
                      }
                      label={step.phase}
                      size="sm"
                      showDot={false}
                    />
                  </div>
                  <p className="text-[11px] leading-relaxed text-ink-secondary">
                    {step.shortSummary}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 pl-9 sm:pl-0">
                <Button
                  asChild
                  size="sm"
                  variant={step.isCompleted ? "outline" : "default"}
                  className="h-9 text-xs sm:h-8"
                >
                  <Link href={step.resolvedHref}>{step.resolvedActionLabel}</Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
