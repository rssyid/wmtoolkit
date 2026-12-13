"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { Project } from "@/types";
import {
  DEFAULT_ONBOARDING_STORAGE,
  ONBOARDING_STEPS,
  OnboardingDetectionContext,
  OnboardingStepId,
  OnboardingStepView,
  OnboardingStoragePayload,
  buildResetOnboardingState,
  clearLegacyOnboardingStorage,
  computeOnboardingSteps,
  normalizeOnboardingState,
  pickReferenceProject,
} from "@/lib/onboarding-guide";
import { updateCurrentUserOnboardingAction } from "@/server/actions/users";
import { resetAllUsersOnboardingAction } from "@/server/actions/admin";

interface ResetAllOnboardingResult {
  success: boolean;
  affectedUsers?: number;
  error?: string;
}

interface OnboardingContextType {
  hydrated: boolean;
  steps: OnboardingStepView[];
  completedCount: number;
  totalSteps: number;
  progressPercent: number;
  isAllCompleted: boolean;
  nextRecommendedStep: OnboardingStepView | null;
  referenceProject: Project | null;
  welcomeModalOpen: boolean;
  welcomeDismissed: boolean;
  dashboardWidgetHidden: boolean;
  openWelcomeModal: () => void;
  dismissWelcomeModal: () => void;
  toggleManualStep: (stepId: OnboardingStepId) => void;
  setDashboardWidgetHidden: (hidden: boolean) => void;
  resetOnboarding: () => Promise<boolean>;
  resetAllUsersOnboarding: (options?: {
    showWelcomeModal?: boolean;
  }) => Promise<ResetAllOnboardingResult>;
}

const FALLBACK_ONBOARDING_CONTEXT: OnboardingContextType = {
  hydrated: false,
  steps: [],
  completedCount: 0,
  totalSteps: ONBOARDING_STEPS.length,
  progressPercent: 0,
  isAllCompleted: false,
  nextRecommendedStep: null,
  referenceProject: null,
  welcomeModalOpen: false,
  welcomeDismissed: false,
  dashboardWidgetHidden: false,
  openWelcomeModal: () => {},
  dismissWelcomeModal: () => {},
  toggleManualStep: () => {},
  setDashboardWidgetHidden: () => {},
  resetOnboarding: async () => false,
  resetAllUsersOnboarding: async () => ({ success: false }),
};

const OnboardingContext = createContext<OnboardingContextType>(
  FALLBACK_ONBOARDING_CONTEXT
);

export function OnboardingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "";
  const {
    isLoading,
    activeUserId,
    userProfile,
    syncOnboardingStateLocal,
  } = useUserUiState();
  const {
    projects,
    afces,
    prs,
    vendorEvaluations,
    pos,
    goodsHandovers,
    uspks,
    technicalEvaluations,
    spkContracts,
    dailyProgress,
    weeklyProgress,
  } = useProjectsWorkflowState();
  const { refreshMasterDataSlice } = useMasterDataState();

  const [storage, setStorage] = useState<OnboardingStoragePayload>({
    ...DEFAULT_ONBOARDING_STORAGE,
    manualCompletedStepIds: [],
  });
  const storageRef = useRef<OnboardingStoragePayload>(storage);
  storageRef.current = storage;

  const [hydratedForUserId, setHydratedForUserId] = useState<string | null>(
    null
  );
  const [welcomeModalOpen, setWelcomeModalOpen] = useState(false);
  const autoOpenedUserRef = useRef<string | null>(null);
  const lastSyncedSignatureRef = useRef<string | null>(null);
  const persistSeqRef = useRef<number>(0);

  const hydrated = Boolean(
    activeUserId && !isLoading && hydratedForUserId === activeUserId
  );

  // Hidrasi state onboarding per pengguna dari database setelah pemuatan awal selesai
  useEffect(() => {
    if (!activeUserId) {
      persistSeqRef.current += 1;
      const emptyState: OnboardingStoragePayload = {
        ...DEFAULT_ONBOARDING_STORAGE,
        manualCompletedStepIds: [],
      };
      storageRef.current = emptyState;
      setStorage(emptyState);
      setHydratedForUserId(null);
      setWelcomeModalOpen(false);
      autoOpenedUserRef.current = null;
      lastSyncedSignatureRef.current = null;
      return;
    }

    if (isLoading) {
      return;
    }

    const rawOnboarding = userProfile.onboardingState ?? null;
    const signature = `${activeUserId}:${JSON.stringify(rawOnboarding)}`;

    if (lastSyncedSignatureRef.current !== signature) {
      lastSyncedSignatureRef.current = signature;
      clearLegacyOnboardingStorage(activeUserId);
      const loaded = normalizeOnboardingState(rawOnboarding);
      storageRef.current = loaded;
      setStorage(loaded);
    }

    setHydratedForUserId(activeUserId);
  }, [activeUserId, isLoading, userProfile.onboardingState]);

  const persistStorage = useCallback(
    async (
      updater: (prev: OnboardingStoragePayload) => OnboardingStoragePayload
    ): Promise<boolean> => {
      if (!activeUserId) return false;
      const requestSeq = ++persistSeqRef.current;
      const previous = storageRef.current;
      const next = normalizeOnboardingState({
        ...updater(previous),
        updatedAt: new Date().toISOString(),
      });

      storageRef.current = next;
      lastSyncedSignatureRef.current = `${activeUserId}:${JSON.stringify(next)}`;
      setStorage(next);
      syncOnboardingStateLocal(next);

      try {
        const res = await updateCurrentUserOnboardingAction({
          welcomeDismissed: next.welcomeDismissed,
          welcomeDismissedAt: next.welcomeDismissedAt,
          dashboardWidgetHidden: next.dashboardWidgetHidden,
          manualCompletedStepIds: next.manualCompletedStepIds,
          visitedReports: next.visitedReports,
        });
        if (!res.success) {
          if (persistSeqRef.current === requestSeq) {
            storageRef.current = previous;
            lastSyncedSignatureRef.current = `${activeUserId}:${JSON.stringify(previous)}`;
            setStorage(previous);
            syncOnboardingStateLocal(previous);
          }
          toast.error(res.error || "Progres panduan belum tersimpan. Silakan coba lagi.");
          return false;
        }
        return true;
      } catch {
        if (persistSeqRef.current === requestSeq) {
          storageRef.current = previous;
          lastSyncedSignatureRef.current = `${activeUserId}:${JSON.stringify(previous)}`;
          setStorage(previous);
          syncOnboardingStateLocal(previous);
        }
        toast.error("Progres panduan belum tersimpan ke server. Periksa koneksi Anda lalu coba lagi.");
        return false;
      }
    },
    [activeUserId, syncOnboardingStateLocal]
  );

  const detectionContext: OnboardingDetectionContext = useMemo(
    () => ({
      activeUserId,
      userProfile,
      projects,
      afces,
      prs,
      vendorEvaluations,
      pos,
      goodsHandovers,
      uspks,
      technicalEvaluations,
      spkContracts,
      dailyProgress,
      weeklyProgress,
      visitedReports: storage.visitedReports,
    }),
    [
      activeUserId,
      userProfile,
      projects,
      afces,
      prs,
      vendorEvaluations,
      pos,
      goodsHandovers,
      uspks,
      technicalEvaluations,
      spkContracts,
      dailyProgress,
      weeklyProgress,
      storage.visitedReports,
    ]
  );

  const referenceProject = useMemo(
    () => pickReferenceProject(projects, activeUserId),
    [projects, activeUserId]
  );

  const steps: OnboardingStepView[] = useMemo(
    () => computeOnboardingSteps(detectionContext, storage),
    [detectionContext, storage]
  );

  const totalSteps = steps.length;
  const completedCount = useMemo(
    () => steps.filter((s) => s.isCompleted).length,
    [steps]
  );
  const progressPercent =
    totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;
  const isAllCompleted = totalSteps > 0 && completedCount === totalSteps;

  const nextRecommendedStep = useMemo(
    () => steps.find((s) => !s.isCompleted) ?? null,
    [steps]
  );

  // Munculkan modal sambutan sekali saat login pertama jika belum pernah dilewati
  useEffect(() => {
    if (
      !hydrated ||
      isLoading ||
      !activeUserId ||
      pathname === "/login" ||
      storage.welcomeDismissed ||
      isAllCompleted
    ) {
      return;
    }

    if (autoOpenedUserRef.current === activeUserId) {
      return;
    }

    autoOpenedUserRef.current = activeUserId;
    setWelcomeModalOpen(true);
  }, [
    hydrated,
    isLoading,
    activeUserId,
    pathname,
    storage.welcomeDismissed,
    isAllCompleted,
  ]);

  const openWelcomeModal = useCallback(() => {
    setWelcomeModalOpen(true);
  }, []);

  const dismissWelcomeModal = useCallback(() => {
    setWelcomeModalOpen(false);
    void persistStorage((prev) => ({
      ...prev,
      welcomeDismissed: true,
      welcomeDismissedAt: prev.welcomeDismissedAt || new Date().toISOString(),
    }));
  }, [persistStorage]);

  const toggleManualStep = useCallback(
    (stepId: OnboardingStepId) => {
      void persistStorage((prev) => {
        const exists = prev.manualCompletedStepIds.includes(stepId);
        const manualCompletedStepIds = exists
          ? prev.manualCompletedStepIds.filter((id) => id !== stepId)
          : [...prev.manualCompletedStepIds, stepId];
        return {
          ...prev,
          manualCompletedStepIds,
        };
      });
    },
    [persistStorage]
  );

  const setDashboardWidgetHidden = useCallback(
    (hidden: boolean) => {
      void persistStorage((prev) => ({
        ...prev,
        dashboardWidgetHidden: hidden,
      }));
    },
    [persistStorage]
  );

  const resetOnboarding = useCallback(async (): Promise<boolean> => {
    return persistStorage(() =>
      buildResetOnboardingState({ welcomeDismissed: true })
    );
  }, [persistStorage]);

  const resetAllUsersOnboarding = useCallback(
    async (options?: {
      showWelcomeModal?: boolean;
    }): Promise<ResetAllOnboardingResult> => {
      try {
        const res = await resetAllUsersOnboardingAction({
          showWelcomeModal: Boolean(options?.showWelcomeModal),
        });
        if (!res.success || !res.onboardingState) {
          return {
            success: false,
            error: res.error || "Gagal mengatur ulang panduan semua pengguna.",
          };
        }

        const next = normalizeOnboardingState(res.onboardingState);
        if (activeUserId) {
          clearLegacyOnboardingStorage(activeUserId);
          lastSyncedSignatureRef.current = `${activeUserId}:${JSON.stringify(next)}`;
        }
        storageRef.current = next;
        setStorage(next);
        syncOnboardingStateLocal(next);

        if (options?.showWelcomeModal) {
          setWelcomeModalOpen(true);
        }

        await refreshMasterDataSlice({ broadcast: true });
        return {
          success: true,
          affectedUsers: res.affectedUsers,
        };
      } catch {
        return {
          success: false,
          error: "Gagal mengatur ulang panduan semua pengguna.",
        };
      }
    },
    [activeUserId, syncOnboardingStateLocal, refreshMasterDataSlice]
  );

  const value = useMemo<OnboardingContextType>(
    () => ({
      hydrated,
      steps,
      completedCount,
      totalSteps,
      progressPercent,
      isAllCompleted,
      nextRecommendedStep,
      referenceProject,
      welcomeModalOpen,
      welcomeDismissed: storage.welcomeDismissed,
      dashboardWidgetHidden: storage.dashboardWidgetHidden,
      openWelcomeModal,
      dismissWelcomeModal,
      toggleManualStep,
      setDashboardWidgetHidden,
      resetOnboarding,
      resetAllUsersOnboarding,
    }),
    [
      hydrated,
      steps,
      completedCount,
      totalSteps,
      progressPercent,
      isAllCompleted,
      nextRecommendedStep,
      referenceProject,
      welcomeModalOpen,
      storage.welcomeDismissed,
      storage.dashboardWidgetHidden,
      openWelcomeModal,
      dismissWelcomeModal,
      toggleManualStep,
      setDashboardWidgetHidden,
      resetOnboarding,
      resetAllUsersOnboarding,
    ]
  );

  return (
    <OnboardingContext.Provider value={value}>
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding(): OnboardingContextType {
  return useContext(OnboardingContext);
}
