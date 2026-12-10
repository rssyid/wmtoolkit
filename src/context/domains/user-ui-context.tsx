"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  canApproveProject as canApproveProjectHelper,
  canManageProject as canManageProjectHelper,
  normalizeAssignedCompanyIds,
} from "@/lib/access-control";
import { updateCurrentUserProfileAction } from "@/server/actions/users";
import {
  DEFAULT_USER_PROFILE,
  type OnboardingState,
  type Project,
  type SystemRole,
  type UserProfile,
} from "@/types";
import { useMasterDataState } from "@/context/domains/master-data-context";
import {
  formatErrorMessage,
  type InitialAppStatePayload,
} from "@/context/domains/shared-helpers";

const STORAGE_KEY = "wm_toolkit_prefs_v2";

export interface UserUiContextValue {
  isLoading: boolean;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
  loadError: string | null;
  setLoadError: React.Dispatch<React.SetStateAction<string | null>>;
  activeUserId: string | null;
  tableDensity: "comfortable" | "compact";
  setTableDensity: (density: "comfortable" | "compact") => void;
  userProfile: UserProfile;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile>>;
  updateUserProfile: (profile: Partial<UserProfile>) => Promise<boolean>;
  syncOnboardingStateLocal: (next: OnboardingState | null) => void;
  activeRole: SystemRole;
  isAdmin: boolean;
  isPic: boolean;
  isApprover: boolean;
  isViewer: boolean;
  canEditProjects: boolean;
  canApproveAfce: boolean;
  canManageSystem: boolean;
  isViewerOnly: boolean;
  hasCompanyAccess: boolean;
  canManageProject: (
    project:
      | Pick<Project, "picId" | "createdById" | "companyId" | "locationId" | "locationIds">
      | null
      | undefined
  ) => boolean;
  canApproveProject: (
    project:
      | Pick<Project, "picId" | "createdById" | "companyId" | "locationId" | "locationIds">
      | null
      | undefined
  ) => boolean;
}

const UserUiContext = createContext<UserUiContextValue | undefined>(undefined);

export function UserUiProvider({
  children,
  initialState,
}: {
  children: React.ReactNode;
  initialState?: InitialAppStatePayload | null;
}) {
  const { data: session, status: sessionStatus, update: updateSession } = useSession();
  const { locations, refreshMasterDataSlice } = useMasterDataState();
  const hasInitialData = Boolean(initialState?.success && initialState.data);

  const [mounted, setMounted] = useState(false);
  const [isLoading, setIsLoading] = useState(
    !hasInitialData && sessionStatus !== "unauthenticated"
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tableDensity, setTableDensity] = useState<"comfortable" | "compact">("comfortable");
  const [userProfile, setUserProfile] = useState<UserProfile>(
    () => initialState?.activeUserProfile ?? DEFAULT_USER_PROFILE
  );

  useEffect(() => {
    try {
      localStorage.removeItem("wm_toolkit_state_v1");
      localStorage.removeItem("wm_toolkit_state");
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.tableDensity === "comfortable" || parsed.tableDensity === "compact") {
          setTableDensity(parsed.tableDensity);
        }
      }
    } catch {
      // Abaikan jika penyimpanan lokal tidak tersedia
    }
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ tableDensity }));
    } catch {
      // Abaikan kuota penyimpanan
    }
  }, [mounted, tableDensity]);

  const sessionUser = session?.user as
    | {
        id?: string;
        name?: string | null;
        email?: string | null;
        role?: SystemRole;
        jabatan?: string | null;
        estateName?: string | null;
      }
    | undefined;

  const activeUserId: string | null = sessionUser?.id ?? null;
  const activeRole: SystemRole = sessionUser?.role || userProfile.systemRole || "VIEWER";
  const isAdmin = activeRole === "ADMIN";
  const isPic = activeRole === "PIC";
  const isApprover = activeRole === "APPROVER";
  const isViewer = activeRole === "VIEWER";
  const canEditProjects = activeRole === "PIC" || activeRole === "ADMIN";
  const canApproveAfce =
    activeRole === "APPROVER" || activeRole === "PIC" || activeRole === "ADMIN";
  const canManageSystem = activeRole === "ADMIN";
  const isViewerOnly = activeRole === "VIEWER";

  const assignedCompanyIds = useMemo(
    () => normalizeAssignedCompanyIds(userProfile.assignedCompanyIds),
    [userProfile.assignedCompanyIds]
  );
  const hasCompanyAccess = isAdmin || assignedCompanyIds.length > 0;

  const locationCompanyById = useMemo(() => {
    const map = new Map<string, string>();
    for (const loc of locations) {
      if (loc.id && loc.companyId) {
        map.set(loc.id, loc.companyId);
      }
    }
    return map;
  }, [locations]);

  const currentAccessUser = useMemo(
    () => ({
      id: activeUserId,
      role: activeRole,
      systemRole: activeRole,
      assignedCompanyIds,
    }),
    [activeUserId, activeRole, assignedCompanyIds]
  );

  const canManageProject = useCallback(
    (
      project:
        | Pick<Project, "picId" | "createdById" | "companyId" | "locationId" | "locationIds">
        | null
        | undefined
    ) => canManageProjectHelper(currentAccessUser, project, locationCompanyById),
    [currentAccessUser, locationCompanyById]
  );

  const canApproveProject = useCallback(
    (
      project:
        | Pick<Project, "picId" | "createdById" | "companyId" | "locationId" | "locationIds">
        | null
        | undefined
    ) => canApproveProjectHelper(currentAccessUser, project, locationCompanyById),
    [currentAccessUser, locationCompanyById]
  );

  const updateUserProfile = useCallback(
    async (updates: Partial<UserProfile>): Promise<boolean> => {
      const previous = userProfile;
      const next = { ...previous, ...updates };
      setUserProfile(next);

      try {
        const res = await updateCurrentUserProfileAction(updates);
        if (!res.success) {
          setUserProfile(previous);
          toast.error(res.error || "Gagal menyimpan profil pengguna. Periksa isian Anda lalu coba lagi.");
          return false;
        }

        await updateSession({
          name: next.fullName,
          email: next.email,
          jabatan: next.role,
          estateName: next.selectedLocation,
        });
        await refreshMasterDataSlice({ broadcast: true });
        return true;
      } catch (err) {
        setUserProfile(previous);
        toast.error(
          formatErrorMessage(err, "Gagal menyimpan profil pengguna. Periksa isian Anda lalu coba lagi.")
        );
        return false;
      }
    },
    [userProfile, updateSession, refreshMasterDataSlice]
  );

  const syncOnboardingStateLocal = useCallback((next: OnboardingState | null) => {
    setUserProfile((prev) => ({
      ...prev,
      onboardingState: next,
    }));
  }, []);

  const value = useMemo<UserUiContextValue>(
    () => ({
      isLoading,
      setIsLoading,
      loadError,
      setLoadError,
      activeUserId,
      tableDensity,
      setTableDensity,
      userProfile,
      setUserProfile,
      updateUserProfile,
      syncOnboardingStateLocal,
      activeRole,
      isAdmin,
      isPic,
      isApprover,
      isViewer,
      canEditProjects,
      canApproveAfce,
      canManageSystem,
      isViewerOnly,
      hasCompanyAccess,
      canManageProject,
      canApproveProject,
    }),
    [
      isLoading,
      loadError,
      activeUserId,
      tableDensity,
      userProfile,
      updateUserProfile,
      syncOnboardingStateLocal,
      activeRole,
      isAdmin,
      isPic,
      isApprover,
      isViewer,
      canEditProjects,
      canApproveAfce,
      canManageSystem,
      isViewerOnly,
      hasCompanyAccess,
      canManageProject,
      canApproveProject,
    ]
  );

  return <UserUiContext.Provider value={value}>{children}</UserUiContext.Provider>;
}

export function useUserUiState(): UserUiContextValue {
  const ctx = useContext(UserUiContext);
  if (!ctx) {
    throw new Error("useUserUiState harus digunakan di dalam AppStateProvider.");
  }
  return ctx;
}
