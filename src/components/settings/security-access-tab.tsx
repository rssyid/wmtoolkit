"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MinusCircle,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/shared/status-pill";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { normalizeAssignedCompanyIds } from "@/lib/access-control";
import { evaluatePasswordCriteria } from "@/lib/settings-utils";
import { changeCurrentUserPasswordAction } from "@/server/actions/users";
import { cn, type StatusTone } from "@/lib/utils";
import { toast } from "sonner";
import type { SystemRole } from "@/types";

const ROLE_META: Record<
  SystemRole,
  { tone: StatusTone; summary: string }
> = {
  ADMIN: {
    tone: "success",
    summary:
      "Akses penuh ke seluruh perusahaan (PT), manajemen akun pengguna, Master data, dan pemeliharaan basis data.",
  },
  PIC: {
    tone: "info",
    summary:
      "Dapat membuat dan mengelola proyek, dokumen pengadaan, serta progres pada proyek di cakupan PT tugasnya.",
  },
  APPROVER: {
    tone: "warning",
    summary:
      "Berwenang mencatat keputusan otorisasi AFCE, evaluasi vendor, dan evaluasi teknis sesuai matriks persetujuan PT tugasnya.",
  },
  VIEWER: {
    tone: "neutral",
    summary:
      "Akses baca proyek, laporan portofolio, dan partisipasi komentar diskusi (@mention) dalam cakupan PT yang ditugaskan.",
  },
};

export function SecurityAccessTab() {
  const {
    activeRole,
    isAdmin,
    canEditProjects,
    canApproveAfce,
    canManageSystem,
    userProfile,
  } = useUserUiState();
  const { companies } = useMasterDataState();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [isSubmittingPass, setIsSubmittingPass] = useState(false);
  const [submittedOnce, setSubmittedOnce] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const assignedCompanyIds = useMemo(
    () => normalizeAssignedCompanyIds(userProfile.assignedCompanyIds),
    [userProfile.assignedCompanyIds]
  );

  const companyById = useMemo(() => {
    const map = new Map<string, { code: string; name: string }>();
    for (const c of companies) {
      map.set(c.id, { code: c.code, name: c.name });
    }
    return map;
  }, [companies]);

  const roleInfo = ROLE_META[activeRole] ?? ROLE_META.VIEWER;

  const capabilities = useMemo(
    () => [
      {
        label: "Kelola proyek dan dokumen",
        allowed: canEditProjects,
        allowedText: "Diizinkan",
        deniedText: "Baca saja",
      },
      {
        label: "Catat otorisasi AFCE dan evaluasi",
        allowed: canApproveAfce,
        allowedText: "Diizinkan",
        deniedText: "Tidak aktif",
      },
      {
        label: "Kelola Master data dan sistem",
        allowed: canManageSystem,
        allowedText: "Diizinkan",
        deniedText: "Khusus Admin",
      },
      {
        label: "Komentar proyek dan @mention",
        allowed: true,
        allowedText: "Diizinkan",
        deniedText: "Tidak aktif",
      },
    ],
    [canEditProjects, canApproveAfce, canManageSystem]
  );

  const criteria = useMemo(
    () =>
      evaluatePasswordCriteria({
        currentPassword,
        newPassword,
        confirmPassword,
      }),
    [currentPassword, newPassword, confirmPassword]
  );

  const currentPassError =
    submittedOnce && !currentPassword
      ? "Kata sandi saat ini wajib diisi."
      : undefined;

  const newPassError =
    submittedOnce && newPassword.length < 6
      ? "Kata sandi baru minimal 6 karakter."
      : submittedOnce && currentPassword && newPassword === currentPassword
      ? "Kata sandi baru harus berbeda dari kata sandi saat ini."
      : undefined;

  const confirmPassError =
    submittedOnce && newPassword !== confirmPassword
      ? "Konfirmasi kata sandi tidak cocok dengan kata sandi baru."
      : undefined;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedOnce(true);
    setServerError(null);

    if (!currentPassword) {
      toast.error("Kata sandi saat ini wajib diisi.");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("Kata sandi baru minimal 6 karakter.");
      return;
    }
    if (currentPassword === newPassword) {
      toast.error("Kata sandi baru tidak boleh sama dengan kata sandi saat ini.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Konfirmasi kata sandi tidak cocok dengan kata sandi baru.");
      return;
    }

    if (isSubmittingPass) return;

    setIsSubmittingPass(true);
    let isSigningOut = false;
    try {
      const res = await changeCurrentUserPasswordAction({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      if (res.success) {
        toast.success(
          res.message ||
            "Kata sandi berhasil diperbarui. Demi keamanan, silakan masuk kembali dengan kata sandi baru."
        );
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setSubmittedOnce(false);
        setServerError(null);

        // Sesi lama dicabut server (sessionVersion naik), jadi arahkan pengguna masuk ulang.
        isSigningOut = true;
        await new Promise<void>((resolve) => setTimeout(resolve, 1200));
        try {
          await signOut({ callbackUrl: "/login" });
        } catch (signOutErr: unknown) {
          console.error("Gagal keluar otomatis setelah ganti kata sandi:", signOutErr);
          isSigningOut = false;
          window.location.assign("/login");
        }
      } else {
        const message = res.error || "Gagal mengganti kata sandi.";
        setServerError(message);
        toast.error(message);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengganti kata sandi.";
      setServerError(message);
      toast.error(message);
    } finally {
      // Tombol tetap nonaktif selama proses keluar otomatis agar tidak terjadi kirim ganda.
      if (!isSigningOut) {
        setIsSubmittingPass(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Seksi 1: Wewenang Akun & Cakupan PT */}
      <section
        aria-labelledby="security-rbac-heading"
        className="rounded-lg border border-line bg-surface text-ink-primary overflow-hidden"
      >
        <div className="p-5 border-b border-line-subtle bg-sidebar flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck
                className="w-4 h-4 text-brand-subtle-text shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h2
                id="security-rbac-heading"
                className="text-sm font-semibold tracking-tight text-ink-primary"
              >
                Wewenang akun dan cakupan PT
              </h2>
            </div>
            <p className="text-xs text-ink-secondary mt-1">
              {roleInfo.summary}
            </p>
          </div>
          <StatusPill
            tone={roleInfo.tone}
            label={`Peran: ${activeRole}`}
            size="md"
            className="font-mono self-start sm:self-center shrink-0"
          />
        </div>

        <div className="p-5 space-y-5">
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted mb-2.5">
              Matriks hak akses operasional
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {capabilities.map((cap) => (
                <div
                  key={cap.label}
                  className="flex items-center justify-between gap-3 rounded-md border border-line-subtle bg-canvas px-3 py-2.5"
                >
                  <span className="text-xs font-medium text-ink-primary">
                    {cap.label}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 text-[11px] font-semibold shrink-0",
                      cap.allowed
                        ? "text-status-success-text"
                        : "text-ink-muted"
                    )}
                  >
                    {cap.allowed ? (
                      <CheckCircle2
                        className="w-3.5 h-3.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    ) : (
                      <MinusCircle
                        className="w-3.5 h-3.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    )}
                    <span>{cap.allowed ? cap.allowedText : cap.deniedText}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-line-subtle space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Building2
                  className="w-3.5 h-3.5 text-ink-muted"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                  Cakupan perusahaan (PT)
                </h3>
              </div>
              {isAdmin && (
                <Button asChild variant="outline" size="sm" className="h-11 sm:h-8 text-xs gap-1.5">
                  <Link href="/master-data/users">
                    <Users className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Kelola pengguna di Master data</span>
                  </Link>
                </Button>
              )}
            </div>

            {isAdmin ? (
              <div className="rounded-md border border-brand-border bg-brand-subtle px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-brand-subtle-text">
                  Akses penuh seluruh PT terdaftar
                </span>
                <span className="font-mono tabular-nums font-semibold text-brand-subtle-text">
                  {companies.length} PT aktif
                </span>
              </div>
            ) : assignedCompanyIds.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {assignedCompanyIds.map((companyId) => {
                  const company = companyById.get(companyId);
                  return (
                    <div
                      key={companyId}
                      className="rounded-md border border-line bg-sidebar px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-medium text-ink-primary truncate">
                        {company ? company.name : "Perusahaan Terdaftar"}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-ink-muted shrink-0">
                        {company ? company.code : companyId}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                role="status"
                className="rounded-md border border-status-warning-border bg-status-warning-bg px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-status-warning-text"
              >
                <AlertCircle
                  className="w-4 h-4 shrink-0 mt-0.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>
                  Belum ada PT yang ditugaskan ke akun Anda. Hubungi Admin melalui Master data pengguna untuk membuka akses proyek PT.
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Seksi 2: Ganti Kata Sandi */}
      <section
        aria-labelledby="security-password-heading"
        className="rounded-lg border border-line bg-surface text-ink-primary overflow-hidden"
      >
        <div className="p-5 border-b border-line-subtle bg-sidebar">
          <div className="flex items-center gap-2">
            <KeyRound
              className="w-4 h-4 text-brand-subtle-text shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h2
              id="security-password-heading"
              className="text-sm font-semibold tracking-tight text-ink-primary"
            >
              Keamanan akun dan ganti kata sandi
            </h2>
          </div>
          <p className="text-xs text-ink-secondary mt-1">
            Perbarui kata sandi akun resmi Anda untuk mengamankan akses proyek, data pengadaan, dan pencatatan otorisasi AFCE.
          </p>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-6 items-start">
          <div className="rounded-md border border-line-subtle bg-canvas p-3.5 space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              Kriteria kata sandi
            </h3>
            <ul className="space-y-2 text-xs">
              <li className="flex items-start gap-2">
                {criteria.minLength ? (
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-status-success-text shrink-0 mt-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="w-3.5 h-3.5 text-ink-muted shrink-0 mt-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={cn(
                    criteria.minLength ? "text-ink-primary font-medium" : "text-ink-secondary"
                  )}
                >
                  Minimal 6 karakter{" "}
                  <span className="sr-only">
                    {criteria.minLength ? "(Terpenuhi)" : "(Belum terpenuhi)"}
                  </span>
                </span>
              </li>

              <li className="flex items-start gap-2">
                {criteria.differentFromCurrent ? (
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-status-success-text shrink-0 mt-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="w-3.5 h-3.5 text-ink-muted shrink-0 mt-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={cn(
                    criteria.differentFromCurrent
                      ? "text-ink-primary font-medium"
                      : "text-ink-secondary"
                  )}
                >
                  Berbeda dari sandi saat ini{" "}
                  <span className="sr-only">
                    {criteria.differentFromCurrent
                      ? "(Terpenuhi)"
                      : "(Belum terpenuhi)"}
                  </span>
                </span>
              </li>

              <li className="flex items-start gap-2">
                {criteria.matchesConfirm ? (
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-status-success-text shrink-0 mt-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="w-3.5 h-3.5 text-ink-muted shrink-0 mt-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={cn(
                    criteria.matchesConfirm
                      ? "text-ink-primary font-medium"
                      : "text-ink-secondary"
                  )}
                >
                  Konfirmasi kata sandi cocok{" "}
                  <span className="sr-only">
                    {criteria.matchesConfirm
                      ? "(Terpenuhi)"
                      : "(Belum terpenuhi)"}
                  </span>
                </span>
              </li>
            </ul>
            <p className="text-[11px] text-ink-muted leading-relaxed pt-1 border-t border-line-subtle">
              Dianjurkan memakai kombinasi huruf dan angka yang tidak dipakai pada layanan lain.
            </p>
          </div>

          <form onSubmit={handleChangePassword} noValidate className="space-y-4 text-xs">
            {serverError && (
              <div
                role="alert"
                className="rounded-md border border-status-danger-border bg-status-danger-bg px-3 py-2.5 flex items-start gap-2 text-xs text-status-danger-text"
              >
                <AlertCircle
                  className="w-4 h-4 shrink-0 mt-0.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{serverError}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="pass-current"
                className="font-semibold text-ink-primary block mb-1.5"
              >
                Kata sandi saat ini <span className="text-status-danger-text">*</span>
              </label>
              <div className="relative">
                <Input
                  id="pass-current"
                  type={showCurrentPass ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  error={Boolean(currentPassError)}
                  aria-describedby={currentPassError ? "pass-current-error" : undefined}
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    if (serverError) setServerError(null);
                  }}
                  placeholder="Masukkan kata sandi saat ini"
                  className="pr-12 sm:pr-10 text-xs h-11 sm:h-9"
                />
                <button
                  type="button"
                  aria-label={
                    showCurrentPass
                      ? "Sembunyikan kata sandi saat ini"
                      : "Tampilkan kata sandi saat ini"
                  }
                  onClick={() => setShowCurrentPass((prev) => !prev)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center text-ink-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
                >
                  {showCurrentPass ? (
                    <EyeOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  )}
                </button>
              </div>
              {currentPassError && (
                <p
                  id="pass-current-error"
                  className="text-[11px] text-status-danger-text mt-1 flex items-center gap-1"
                >
                  <AlertCircle className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{currentPassError}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="pass-new"
                  className="font-semibold text-ink-primary block mb-1.5"
                >
                  Kata sandi baru <span className="text-status-danger-text">*</span>
                </label>
                <div className="relative">
                  <Input
                    id="pass-new"
                    type={showNewPass ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    error={Boolean(newPassError)}
                    aria-describedby={newPassError ? "pass-new-error" : undefined}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (serverError) setServerError(null);
                    }}
                    placeholder="Minimal 6 karakter"
                    className="pr-12 sm:pr-10 text-xs h-11 sm:h-9"
                  />
                  <button
                    type="button"
                    aria-label={
                      showNewPass
                        ? "Sembunyikan kata sandi baru"
                        : "Tampilkan kata sandi baru"
                    }
                    onClick={() => setShowNewPass((prev) => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center text-ink-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
                  >
                    {showNewPass ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                </div>
                {newPassError && (
                  <p
                    id="pass-new-error"
                    className="text-[11px] text-status-danger-text mt-1 flex items-center gap-1"
                  >
                    <AlertCircle className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>{newPassError}</span>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="pass-confirm"
                  className="font-semibold text-ink-primary block mb-1.5"
                >
                  Konfirmasi kata sandi baru <span className="text-status-danger-text">*</span>
                </label>
                <div className="relative">
                  <Input
                    id="pass-confirm"
                    type={showConfirmPass ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    error={Boolean(confirmPassError)}
                    aria-describedby={confirmPassError ? "pass-confirm-error" : undefined}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (serverError) setServerError(null);
                    }}
                    placeholder="Ketik ulang kata sandi baru"
                    className="pr-12 sm:pr-10 text-xs h-11 sm:h-9"
                  />
                  <button
                    type="button"
                    aria-label={
                      showConfirmPass
                        ? "Sembunyikan konfirmasi kata sandi"
                        : "Tampilkan konfirmasi kata sandi"
                    }
                    onClick={() => setShowConfirmPass((prev) => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center text-ink-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
                  >
                    {showConfirmPass ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                </div>
                {confirmPassError && (
                  <p
                    id="pass-confirm-error"
                    className="text-[11px] text-status-danger-text mt-1 flex items-center gap-1"
                  >
                    <AlertCircle className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>{confirmPassError}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle">
              <span className="text-[11px] text-ink-muted">
                {criteria.isReady
                  ? "Seluruh kriteria kata sandi terpenuhi."
                  : "Lengkapi seluruh kolom dan kriteria kata sandi."}
              </span>
              <Button
                type="submit"
                size="sm"
                isLoading={isSubmittingPass}
                disabled={isSubmittingPass}
                className="h-11 sm:h-9 text-xs font-medium gap-1.5"
              >
                {!isSubmittingPass && (
                  <Lock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                )}
                {isSubmittingPass ? "Memperbarui kata sandi..." : "Perbarui kata sandi"}
              </Button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
