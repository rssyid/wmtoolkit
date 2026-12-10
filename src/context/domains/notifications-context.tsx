"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  markNotificationAsReadAction,
  markAllNotificationsAsReadAction,
  deleteNotificationAction,
  clearAllNotificationsAction,
  updateNotificationSettingAction,
  createNotificationAction,
} from "@/server/actions/notifications";
import { getNotificationsSliceAction } from "@/server/actions/state-slices";
import type { NotificationsSliceData } from "@/server/initial-state";
import type {
  NotificationItem,
  NotificationSetting,
  NotificationType,
} from "@/types";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import {
  formatErrorMessage,
  type InitialAppStatePayload,
} from "@/context/domains/shared-helpers";
import { broadcastStateSync } from "@/context/domains/sync-channel";

export interface NotificationsContextValue {
  notifications: NotificationItem[];
  notificationSettings: NotificationSetting[];
  unreadNotificationCount: number;
  hasMoreNotifications: boolean;
  isLoadingMoreNotifications: boolean;
  applyNotificationsSlice: (data: Partial<NotificationsSliceData>) => void;
  clearNotificationsSlice: () => void;
  refreshNotificationsSlice: (options?: { broadcast?: boolean }) => Promise<void>;
  loadMoreNotifications: () => Promise<void>;
  markNotificationAsRead: (id: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearAllNotifications: () => Promise<void>;
  addNotification: (
    item: Omit<NotificationItem, "id" | "createdAt">
  ) => Promise<NotificationItem | null>;
  updateNotificationSetting: (
    type: NotificationType,
    isEnabled: boolean
  ) => Promise<void>;
  runCronDeadlineCheck: () => Promise<{
    success: boolean;
    generatedCount: number;
    message: string;
  }>;
}

const NotificationsContext = createContext<NotificationsContextValue | undefined>(undefined);

export function NotificationsProvider({
  children,
  initialState,
}: {
  children: React.ReactNode;
  initialState?: InitialAppStatePayload | null;
}) {
  const { status: sessionStatus } = useSession();
  const { activeUserId } = useUserUiState();
  const { refreshProjectsSlice } = useProjectsWorkflowState();
  const initialData = initialState?.success ? initialState.data : undefined;
  const refreshSeqRef = useRef(0);

  const [notifications, setNotifications] = useState<NotificationItem[]>(
    () => initialData?.notifications ?? []
  );
  const [notificationSettings, setNotificationSettings] = useState<NotificationSetting[]>(
    () => initialData?.notificationSettings ?? []
  );
  const [serverUnreadCount, setServerUnreadCount] = useState<number>(() => {
    if (typeof initialData?.unreadNotificationCount === "number") {
      return initialData.unreadNotificationCount;
    }
    return (initialData?.notifications ?? []).filter((n) => !n.isRead).length;
  });
  const [hasMoreNotifications, setHasMoreNotifications] = useState<boolean>(
    () => Boolean(initialData?.hasMoreNotifications)
  );
  const [isLoadingMoreNotifications, setIsLoadingMoreNotifications] = useState(false);

  const applyNotificationsSlice = useCallback((d: Partial<NotificationsSliceData>) => {
    if (Array.isArray(d.notifications)) {
      setNotifications(d.notifications);
      if (typeof d.unreadNotificationCount === "number") {
        setServerUnreadCount(d.unreadNotificationCount);
      } else {
        setServerUnreadCount(d.notifications.filter((n) => !n.isRead).length);
      }
    } else if (typeof d.unreadNotificationCount === "number") {
      setServerUnreadCount(d.unreadNotificationCount);
    }
    if (Array.isArray(d.notificationSettings)) {
      setNotificationSettings(d.notificationSettings);
    }
    if (typeof d.hasMoreNotifications === "boolean") {
      setHasMoreNotifications(d.hasMoreNotifications);
    }
  }, []);

  const clearNotificationsSlice = useCallback(() => {
    setNotifications([]);
    setNotificationSettings([]);
    setServerUnreadCount(0);
    setHasMoreNotifications(false);
  }, []);

  const refreshNotificationsSlice = useCallback(
    async (options?: { broadcast?: boolean }) => {
      if (sessionStatus !== "authenticated") return;
      const seq = ++refreshSeqRef.current;
      try {
        const res = await getNotificationsSliceAction({
          limit: Math.max(100, notifications.length || 100),
          offset: 0,
        });
        if (seq !== refreshSeqRef.current) return;
        if (res.success && res.data) {
          applyNotificationsSlice(res.data);
          if (options?.broadcast) {
            broadcastStateSync("NOTIFICATIONS");
          }
        }
      } catch (err) {
        console.warn("Gagal menyegarkan notifikasi:", err);
      }
    },
    [applyNotificationsSlice, notifications.length, sessionStatus]
  );

  const loadMoreNotifications = useCallback(async () => {
    if (sessionStatus !== "authenticated" || isLoadingMoreNotifications || !hasMoreNotifications) {
      return;
    }
    setIsLoadingMoreNotifications(true);
    try {
      const res = await getNotificationsSliceAction({
        limit: 100,
        offset: notifications.length,
      });
      if (res.success && res.data) {
        const incoming = res.data.notifications;
        setNotifications((prev) => {
          const seen = new Set(prev.map((n) => n.id));
          const merged = [...prev];
          for (const item of incoming) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });
        setServerUnreadCount(res.data.unreadNotificationCount);
        setHasMoreNotifications(res.data.hasMoreNotifications);
      } else if (!res.success) {
        toast.error(res.error || "Gagal memuat notifikasi tambahan. Coba beberapa saat lagi.");
      }
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal memuat notifikasi tambahan. Coba beberapa saat lagi.")
      );
    } finally {
      setIsLoadingMoreNotifications(false);
    }
  }, [hasMoreNotifications, isLoadingMoreNotifications, notifications.length, sessionStatus]);

  const markNotificationAsRead = useCallback(
    async (id: string) => {
      const target = notifications.find((n) => n.id === id);
      const previous = notifications;
      const prevUnread = serverUnreadCount;
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      if (target && !target.isRead) {
        setServerUnreadCount((c) => Math.max(0, c - 1));
      }

      try {
        const res = await markNotificationAsReadAction(id);
        if (!res.success) {
          setNotifications(previous);
          setServerUnreadCount(prevUnread);
          toast.error(res.error || "Gagal memperbarui status notifikasi. Coba beberapa saat lagi.");
          return;
        }
        broadcastStateSync("NOTIFICATIONS");
      } catch (err) {
        setNotifications(previous);
        setServerUnreadCount(prevUnread);
        toast.error(
          formatErrorMessage(err, "Gagal memperbarui status notifikasi. Coba beberapa saat lagi.")
        );
      }
    },
    [notifications, serverUnreadCount]
  );

  const markAllNotificationsAsRead = useCallback(async () => {
    const previous = notifications;
    const prevUnread = serverUnreadCount;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setServerUnreadCount(0);

    try {
      const res = await markAllNotificationsAsReadAction();
      if (!res.success) {
        setNotifications(previous);
        setServerUnreadCount(prevUnread);
        toast.error(res.error || "Gagal menandai semua notifikasi. Coba beberapa saat lagi.");
        return;
      }
      broadcastStateSync("NOTIFICATIONS");
      toast.success("Semua notifikasi sudah ditandai dibaca.");
    } catch (err) {
      setNotifications(previous);
      setServerUnreadCount(prevUnread);
      toast.error(
        formatErrorMessage(err, "Gagal menandai semua notifikasi. Coba beberapa saat lagi.")
      );
    }
  }, [notifications, serverUnreadCount]);

  const deleteNotification = useCallback(
    async (id: string) => {
      const target = notifications.find((n) => n.id === id);
      const previous = notifications;
      const prevUnread = serverUnreadCount;
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      if (target && !target.isRead) {
        setServerUnreadCount((c) => Math.max(0, c - 1));
      }

      try {
        const res = await deleteNotificationAction(id);
        if (!res.success) {
          setNotifications(previous);
          setServerUnreadCount(prevUnread);
          toast.error(res.error || "Gagal menghapus notifikasi. Coba beberapa saat lagi.");
          return;
        }
        broadcastStateSync("NOTIFICATIONS");
        toast.info("Notifikasi berhasil dihapus.");
      } catch (err) {
        setNotifications(previous);
        setServerUnreadCount(prevUnread);
        toast.error(formatErrorMessage(err, "Gagal menghapus notifikasi. Coba beberapa saat lagi."));
      }
    },
    [notifications, serverUnreadCount]
  );

  const clearAllNotifications = useCallback(async () => {
    const previous = notifications;
    const prevUnread = serverUnreadCount;
    setNotifications([]);
    setServerUnreadCount(0);
    setHasMoreNotifications(false);

    try {
      const res = await clearAllNotificationsAction();
      if (!res.success) {
        setNotifications(previous);
        setServerUnreadCount(prevUnread);
        toast.error(res.error || "Gagal membersihkan notifikasi. Coba beberapa saat lagi.");
        return;
      }
      broadcastStateSync("NOTIFICATIONS");
      toast.info("Semua notifikasi berhasil dibersihkan.");
    } catch (err) {
      setNotifications(previous);
      setServerUnreadCount(prevUnread);
      toast.error(formatErrorMessage(err, "Gagal membersihkan notifikasi. Coba beberapa saat lagi."));
    }
  }, [notifications, serverUnreadCount]);

  const addNotification = useCallback(
    async (
      item: Omit<NotificationItem, "id" | "createdAt">
    ): Promise<NotificationItem | null> => {
      try {
        const res = await createNotificationAction(item);
        if (!res.success || !res.notification) {
          return null;
        }
        await refreshNotificationsSlice({ broadcast: true });
        return {
          ...item,
          id: res.notification.id,
          createdAt: new Date(res.notification.createdAt).toISOString(),
        };
      } catch {
        return null;
      }
    },
    [refreshNotificationsSlice]
  );

  const updateNotificationSetting = useCallback(
    async (type: NotificationType, isEnabled: boolean) => {
      const previous = notificationSettings;
      setNotificationSettings((prev) => {
        const exists = prev.some((s) => s.notificationType === type);
        if (exists) {
          return prev.map((s) =>
            s.notificationType === type ? { ...s, isEnabled } : s
          );
        }
        return [
          ...prev,
          {
            id: `ns-temp-${type}`,
            userId: activeUserId || "",
            notificationType: type,
            isEnabled,
          },
        ];
      });

      try {
        const res = await updateNotificationSettingAction(type, isEnabled);
        if (!res.success) {
          setNotificationSettings(previous);
          toast.error(res.error || "Gagal memperbarui pengaturan notifikasi. Coba beberapa saat lagi.");
          return;
        }
        broadcastStateSync("NOTIFICATIONS");
        toast.success("Pengaturan notifikasi berhasil diperbarui.");
      } catch (err) {
        setNotificationSettings(previous);
        toast.error(
          formatErrorMessage(err, "Gagal memperbarui pengaturan notifikasi. Coba beberapa saat lagi.")
        );
      }
    },
    [activeUserId, notificationSettings]
  );

  const runCronDeadlineCheck = useCallback(async () => {
    try {
      const response = await fetch("/api/cron/check-deadlines", { method: "POST" });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        const errorMsg =
          payload?.error || "Gagal memeriksa pengingat tenggat. Coba beberapa saat lagi.";
        toast.error(errorMsg);
        return { success: false, generatedCount: 0, message: errorMsg };
      }

      const generatedCount = Number(payload.summary?.newNotificationsCreated || 0);
      await Promise.all([
        refreshNotificationsSlice({ broadcast: false }),
        refreshProjectsSlice({ broadcast: false }),
      ]);
      broadcastStateSync("ALL");

      const msg =
        generatedCount > 0
          ? `Pemeriksaan selesai. ${generatedCount} pengingat baru dibuat.`
          : "Pemeriksaan selesai. Seluruh proyek dan persetujuan sudah terpantau.";
      if (generatedCount > 0) {
        toast.success(msg);
      } else {
        toast.info(msg);
      }
      return { success: true, generatedCount, message: msg };
    } catch (err) {
      const errorMsg = formatErrorMessage(
        err,
        "Gagal menghubungi layanan pengingat server. Coba beberapa saat lagi."
      );
      toast.error(errorMsg);
      return { success: false, generatedCount: 0, message: errorMsg };
    }
  }, [refreshNotificationsSlice, refreshProjectsSlice]);

  const actionsRef = useRef({
    applyNotificationsSlice,
    clearNotificationsSlice,
    refreshNotificationsSlice,
    loadMoreNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    deleteNotification,
    clearAllNotifications,
    addNotification,
    updateNotificationSetting,
    runCronDeadlineCheck,
  });
  actionsRef.current = {
    applyNotificationsSlice,
    clearNotificationsSlice,
    refreshNotificationsSlice,
    loadMoreNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    deleteNotification,
    clearAllNotifications,
    addNotification,
    updateNotificationSetting,
    runCronDeadlineCheck,
  };

  const stableActions = useMemo(
    () => ({
      applyNotificationsSlice: ((...a: Parameters<typeof applyNotificationsSlice>) =>
        actionsRef.current.applyNotificationsSlice(...a)) as typeof applyNotificationsSlice,
      clearNotificationsSlice: (() =>
        actionsRef.current.clearNotificationsSlice()) as typeof clearNotificationsSlice,
      refreshNotificationsSlice: ((...a: Parameters<typeof refreshNotificationsSlice>) =>
        actionsRef.current.refreshNotificationsSlice(...a)) as typeof refreshNotificationsSlice,
      loadMoreNotifications: (() =>
        actionsRef.current.loadMoreNotifications()) as typeof loadMoreNotifications,
      markNotificationAsRead: ((...a: Parameters<typeof markNotificationAsRead>) =>
        actionsRef.current.markNotificationAsRead(...a)) as typeof markNotificationAsRead,
      markAllNotificationsAsRead: (() =>
        actionsRef.current.markAllNotificationsAsRead()) as typeof markAllNotificationsAsRead,
      deleteNotification: ((...a: Parameters<typeof deleteNotification>) =>
        actionsRef.current.deleteNotification(...a)) as typeof deleteNotification,
      clearAllNotifications: (() =>
        actionsRef.current.clearAllNotifications()) as typeof clearAllNotifications,
      addNotification: ((...a: Parameters<typeof addNotification>) =>
        actionsRef.current.addNotification(...a)) as typeof addNotification,
      updateNotificationSetting: ((...a: Parameters<typeof updateNotificationSetting>) =>
        actionsRef.current.updateNotificationSetting(...a)) as typeof updateNotificationSetting,
      runCronDeadlineCheck: (() =>
        actionsRef.current.runCronDeadlineCheck()) as typeof runCronDeadlineCheck,
    }),
    []
  );

  const value = useMemo<NotificationsContextValue>(
    () => ({
      notifications,
      notificationSettings,
      unreadNotificationCount: serverUnreadCount,
      hasMoreNotifications,
      isLoadingMoreNotifications,
      ...stableActions,
    }),
    [
      notifications,
      notificationSettings,
      serverUnreadCount,
      hasMoreNotifications,
      isLoadingMoreNotifications,
      stableActions,
    ]
  );

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotificationsState(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error("useNotificationsState harus digunakan di dalam AppStateProvider.");
  }
  return ctx;
}
