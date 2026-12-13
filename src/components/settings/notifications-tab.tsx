"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/shared/status-pill";
import { useNotificationsState } from "@/context/domains/notifications-context";
import { cn } from "@/lib/utils";
import { NotificationType } from "@/types";

interface NotificationChannelItem {
  type: NotificationType;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  iconToneClass: string;
}

const NOTIFICATION_GROUPS: Array<{
  title: string;
  items: NotificationChannelItem[];
}> = [
  {
    title: "Pemantauan proyek dan jadwal",
    items: [
      {
        type: "LATE_PROJECT",
        label: "Peringatan keterlambatan proyek",
        description:
          "Notifikasi saat jadwal proyek melewati tanggal target selesai atau deviasi melebihi batas toleransi.",
        icon: AlertTriangle,
        iconToneClass:
          "bg-status-danger-bg border-status-danger-border text-status-danger-text",
      },
      {
        type: "DEADLINE_REMINDER",
        label: "Pengingat tenggat proyek",
        description:
          "Pengingat 3 hari sebelum target tanggal penyelesaian proyek atau tahapan pekerjaan berakhir.",
        icon: Clock,
        iconToneClass:
          "bg-status-warning-bg border-status-warning-border text-status-warning-text",
      },
    ],
  },
  {
    title: "Otorisasi dan kerja sama",
    items: [
      {
        type: "PENDING_APPROVAL",
        label: "Persetujuan AFCE tertunda",
        description:
          "Pemberitahuan otomatis saat ada dokumen AFCE yang masih menunggu pencatatan keputusan otorisasi.",
        icon: CheckCircle2,
        iconToneClass:
          "bg-status-warning-bg border-status-warning-border text-status-warning-text",
      },
      {
        type: "NEW_TASK",
        label: "Diskusi, sebutkan (@mention), dan penugasan",
        description:
          "Peringatan saat Anda disebut (@mention) pada diskusi proyek atau menerima tindak lanjut baru.",
        icon: Bell,
        iconToneClass:
          "bg-status-info-bg border-status-info-border text-status-info-text",
      },
    ],
  },
];

const ALL_CHANNEL_TYPES: NotificationType[] = NOTIFICATION_GROUPS.flatMap((g) =>
  g.items.map((item) => item.type)
);

export function NotificationsTab() {
  const { notificationSettings, updateNotificationSetting } = useNotificationsState();
  const [savingTypes, setSavingTypes] = useState<
    Partial<Record<NotificationType, boolean>>
  >({});
  const [isBatchUpdating, setIsBatchUpdating] = useState(false);

  const isTypeEnabled = (type: NotificationType): boolean => {
    const found = notificationSettings.find((s) => s.notificationType === type);
    return found ? found.isEnabled : true;
  };

  const enabledCount = useMemo(
    () =>
      ALL_CHANNEL_TYPES.filter((type) => {
        const found = notificationSettings.find(
          (s) => s.notificationType === type
        );
        return found ? found.isEnabled : true;
      }).length,
    [notificationSettings]
  );

  const allEnabled = enabledCount === ALL_CHANNEL_TYPES.length;

  const handleToggleSingle = async (type: NotificationType, checked: boolean) => {
    if (savingTypes[type] || isBatchUpdating) return;
    setSavingTypes((prev) => ({ ...prev, [type]: true }));
    try {
      await updateNotificationSetting(type, checked);
    } finally {
      setSavingTypes((prev) => ({ ...prev, [type]: false }));
    }
  };

  const handleToggleAll = async () => {
    if (isBatchUpdating) return;
    const targetValue = !allEnabled;
    const toChange = ALL_CHANNEL_TYPES.filter(
      (type) => isTypeEnabled(type) !== targetValue
    );
    if (toChange.length === 0) return;

    setIsBatchUpdating(true);
    try {
      for (const type of toChange) {
        setSavingTypes((prev) => ({ ...prev, [type]: true }));
        try {
          await updateNotificationSetting(type, targetValue);
        } finally {
          setSavingTypes((prev) => ({ ...prev, [type]: false }));
        }
      }
    } finally {
      setIsBatchUpdating(false);
    }
  };

  return (
    <div className="rounded-lg border border-line bg-surface text-ink-primary overflow-hidden">
      {/* Header & Ringkasan */}
      <div className="p-5 border-b border-line-subtle bg-sidebar flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-ink-primary">
              Preferensi notifikasi dan peringatan
            </h2>
            <span className="inline-flex items-center rounded-xs border border-line bg-surface px-2 py-0.5 text-[11px] font-mono tabular-nums font-medium text-ink-secondary">
              {enabledCount}/{ALL_CHANNEL_TYPES.length} saluran aktif
            </span>
          </div>
          <p className="text-xs text-ink-secondary mt-1">
            Setiap perubahan sakelar langsung tersimpan ke basis data akun Anda.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isBatchUpdating}
            disabled={isBatchUpdating}
            onClick={() => void handleToggleAll()}
            className="h-11 sm:h-8 text-xs"
          >
            {allEnabled ? "Nonaktifkan semua" : "Aktifkan semua"}
          </Button>
          <Button asChild variant="outline" size="sm" className="h-11 sm:h-8 text-xs gap-1.5">
            <Link href="/notifications">
              <span>Buka pusat notifikasi</span>
              <ExternalLink className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Daftar Saluran Berkelompok */}
      <div className="divide-y divide-line">
        {NOTIFICATION_GROUPS.map((group) => (
          <div key={group.title}>
            <div className="px-5 py-2.5 bg-canvas border-b border-line-subtle">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                {group.title}
              </h3>
            </div>

            <div className="divide-y divide-line-subtle text-xs">
              {group.items.map((channel) => {
                const Icon = channel.icon;
                const switchId = `notif-setting-${channel.type.toLowerCase()}`;
                const enabled = isTypeEnabled(channel.type);
                const isSaving = Boolean(savingTypes[channel.type]);

                return (
                  <div
                    key={channel.type}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={cn(
                          "p-2 rounded-md border shrink-0 mt-0.5",
                          channel.iconToneClass
                        )}
                      >
                        <Icon
                          className="w-4 h-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="min-w-0">
                        <label
                          htmlFor={switchId}
                          className="font-medium text-ink-primary flex items-center min-h-[44px] sm:min-h-0 text-xs cursor-pointer"
                        >
                          {channel.label}
                        </label>
                        <p className="text-[11px] text-ink-secondary mt-0.5 leading-relaxed">
                          {channel.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-3 shrink-0 min-h-[44px] sm:min-h-0">
                      {isSaving ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                          <Loader2
                            className="w-3 h-3 animate-spin"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Menyimpan...</span>
                        </span>
                      ) : (
                        <StatusPill
                          tone={enabled ? "success" : "neutral"}
                          label={enabled ? "Aktif" : "Nonaktif"}
                          size="sm"
                        />
                      )}
                      <Switch
                        id={switchId}
                        checked={enabled}
                        disabled={isSaving || isBatchUpdating}
                        onCheckedChange={(checked) => {
                          void handleToggleSingle(channel.type, checked);
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
