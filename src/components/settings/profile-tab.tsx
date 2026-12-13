"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Smile,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { AvatarPickerDialog } from "@/components/shared/avatar-picker-dialog";
import { StatusPill } from "@/components/shared/status-pill";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import {
  getIncompleteProfileTarget,
  isProfileDirty,
  validateProfileForm,
} from "@/lib/settings-utils";
import { AFCEApprovalRole } from "@/types";
import { toast } from "sonner";

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_SIZE = 300;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_SIZE) {
            height = Math.round((height * MAX_SIZE) / width);
            width = MAX_SIZE;
          }
        } else {
          if (height > MAX_SIZE) {
            width = Math.round((width * MAX_SIZE) / height);
            height = MAX_SIZE;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/webp", 0.85);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error("Gagal membaca berkas gambar"));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error("Gagal membaca berkas gambar"));
    reader.readAsDataURL(file);
  });
}

function getInitials(name: string) {
  return (name || "U")
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function ProfileTab() {
  const { activeUserId, userProfile, updateUserProfile } = useUserUiState();
  const { locations } = useMasterDataState();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState(userProfile.fullName);
  const [email, setEmail] = useState(userProfile.email);
  const [username, setUsername] = useState(userProfile.username);
  const [role, setRole] = useState(userProfile.role);
  const [timeZone, setTimeZone] = useState(userProfile.timeZone);
  const [selectedLocation, setSelectedLocation] = useState(
    userProfile.selectedLocation
  );
  const [bio, setBio] = useState(userProfile.bio);
  const [avatarUrl, setAvatarUrl] = useState(userProfile.avatarUrl || "");

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isRemovingAvatar, setIsRemovingAvatar] = useState(false);
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);
  const [copiedUsername, setCopiedUsername] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const prevUserIdRef = useRef(activeUserId);
  const prevProfileRef = useRef(userProfile);
  const formDraftRef = useRef({
    fullName,
    email,
    role,
    timeZone,
    selectedLocation,
    bio,
  });
  formDraftRef.current = {
    fullName,
    email,
    role,
    timeZone,
    selectedLocation,
    bio,
  };

  React.useEffect(() => {
    const userChanged = prevUserIdRef.current !== activeUserId;
    const prev = prevProfileRef.current;
    const draft = formDraftRef.current;

    const hasUnsavedFieldDraft =
      draft.fullName !== prev.fullName ||
      draft.email !== prev.email ||
      draft.role !== prev.role ||
      draft.timeZone !== prev.timeZone ||
      draft.selectedLocation !== prev.selectedLocation ||
      draft.bio !== prev.bio;

    prevUserIdRef.current = activeUserId;
    prevProfileRef.current = userProfile;

    setUsername(userProfile.username);
    setAvatarUrl(userProfile.avatarUrl || "");

    if (userChanged || !hasUnsavedFieldDraft) {
      setFullName(userProfile.fullName);
      setEmail(userProfile.email);
      setRole(userProfile.role);
      setTimeZone(userProfile.timeZone);
      setSelectedLocation(userProfile.selectedLocation);
      setBio(userProfile.bio);
    }
  }, [activeUserId, userProfile]);

  const dirty = useMemo(
    () =>
      isProfileDirty(
        {
          fullName,
          email,
          role,
          timeZone,
          selectedLocation,
          bio,
          avatarUrl,
        },
        {
          fullName: userProfile.fullName,
          email: userProfile.email,
          role: userProfile.role,
          timeZone: userProfile.timeZone,
          selectedLocation: userProfile.selectedLocation,
          bio: userProfile.bio,
          avatarUrl: userProfile.avatarUrl || "",
        }
      ),
    [fullName, email, role, timeZone, selectedLocation, bio, avatarUrl, userProfile]
  );

  const validation = useMemo(
    () => validateProfileForm({ fullName, email, bio }),
    [fullName, email, bio]
  );

  const completeness = useMemo(
    () =>
      getIncompleteProfileTarget({
        role,
        selectedLocation,
        bio,
      }),
    [role, selectedLocation, bio]
  );

  const handleAvatarFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Format berkas harus berupa gambar (JPEG, PNG, atau WebP).");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Ukuran foto profil maksimal 5 MB.");
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const compressedDataUrl = await compressImage(file);
      const ok = await updateUserProfile({ avatarUrl: compressedDataUrl });
      if (ok) {
        setAvatarUrl(compressedDataUrl);
        toast.success("Foto profil berhasil diperbarui.");
      }
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memproses foto profil."
      );
    } finally {
      setIsUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveAvatar = async () => {
    if (isRemovingAvatar || isUploadingAvatar) return;
    setIsRemovingAvatar(true);
    try {
      const ok = await updateUserProfile({ avatarUrl: "" });
      if (ok) {
        setAvatarUrl("");
        toast.info("Foto profil dihapus. Tampilan kembali memakai inisial nama.");
      }
    } finally {
      setIsRemovingAvatar(false);
    }
  };

  const handleSelectDiceBearAvatar = async (newAvatarUrl: string) => {
    const ok = await updateUserProfile({ avatarUrl: newAvatarUrl });
    if (ok) {
      setAvatarUrl(newAvatarUrl);
      toast.success("Avatar profil berhasil diperbarui.");
    }
  };

  const handleCopyUsername = async () => {
    if (!username) return;
    try {
      await navigator.clipboard.writeText(username);
      setCopiedUsername(true);
      toast.success(`ID pengguna @${username} disalin.`);
      window.setTimeout(() => setCopiedUsername(false), 1800);
    } catch {
      toast.error("Gagal menyalin ID pengguna ke clipboard.");
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);

    if (!validation.isValid) {
      toast.error("Periksa kembali kolom profil yang belum valid.");
      return;
    }

    setIsSavingProfile(true);
    try {
      const ok = await updateUserProfile({
        fullName: fullName.trim(),
        email: email.trim(),
        role: role as AFCEApprovalRole | "Procurement Officer" | "Estate Engineer",
        timeZone: timeZone as "WIB" | "WITA" | "WIT",
        selectedLocation,
        bio: bio.trim(),
        avatarUrl,
      });
      if (ok) {
        setFullName(fullName.trim());
        setEmail(email.trim());
        setBio(bio.trim());
        setShowErrors(false);
        toast.success("Profil akun berhasil diperbarui dan disimpan.");
      }
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleResetProfile = () => {
    setFullName(userProfile.fullName);
    setEmail(userProfile.email);
    setUsername(userProfile.username);
    setRole(userProfile.role);
    setTimeZone(userProfile.timeZone);
    setSelectedLocation(userProfile.selectedLocation);
    setBio(userProfile.bio);
    setAvatarUrl(userProfile.avatarUrl || "");
    setShowErrors(false);
    toast.info("Perubahan profil dibatalkan.");
  };

  const nameError = showErrors ? validation.errors.fullName : undefined;
  const emailError = showErrors ? validation.errors.email : undefined;
  const bioError =
    showErrors || bio.length > 1000 ? validation.errors.bio : undefined;

  return (
    <form
      onSubmit={handleSaveProfile}
      noValidate
      className="rounded-lg border border-line bg-surface text-ink-primary overflow-hidden"
    >
      {/* Header Panel */}
      <div className="p-5 border-b border-line-subtle bg-sidebar flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-ink-primary">
            Profil pengguna
          </h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Identitas ini dicatat pada pengesahan dokumen AFCE, riwayat progres, dan log aktivitas proyek.
          </p>
        </div>
        <StatusPill
          tone={completeness.isIncomplete ? "warning" : "success"}
          label={completeness.isIncomplete ? "Perlu dilengkapi" : "Profil lengkap"}
          size="sm"
        />
      </div>

      {/* Hidden File Input for Avatar */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png, image/jpeg, image/jpg, image/webp"
        className="hidden"
        onChange={handleAvatarFileChange}
      />

      {/* Band Identitas & Foto Profil */}
      <div className="p-5 border-b border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-canvas/40">
        <div className="flex items-center gap-4 min-w-0">
          <Avatar className="h-16 w-16 border border-brand-border shrink-0">
            {avatarUrl ? (
              <AvatarImage
                src={avatarUrl}
                alt={fullName || "Avatar pengguna"}
                className="object-cover"
              />
            ) : null}
            <AvatarFallback className="bg-brand text-ink-on-accent font-semibold text-base">
              {getInitials(fullName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold text-ink-primary truncate">
              {fullName.trim() || "Nama pengguna"}
            </p>
            <p className="text-xs font-mono text-ink-secondary truncate">
              @{username} - {email.trim() || "email belum diisi"}
            </p>
            <p className="text-[11px] text-ink-muted">
              Format gambar JPG, PNG, atau WebP (maks. 5 MB).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isUploadingAvatar || isRemovingAvatar}
            className="h-11 sm:h-9 text-xs gap-1.5 border-brand-border text-brand-subtle-text hover:bg-brand-subtle"
            onClick={() => setIsAvatarPickerOpen(true)}
          >
            <Smile className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Pilih karakter</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isUploadingAvatar || isRemovingAvatar}
            className="h-11 sm:h-9 text-xs gap-1.5"
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploadingAvatar ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Camera className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{avatarUrl ? "Ganti foto" : "Unggah foto"}</span>
          </Button>
          {avatarUrl && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isRemovingAvatar || isUploadingAvatar}
              className="h-11 sm:h-9 text-xs text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg gap-1"
              onClick={handleRemoveAvatar}
            >
              {isRemovingAvatar ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{isRemovingAvatar ? "Menghapus..." : "Hapus"}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Seksi 1: Identitas Kedinasan */}
      <div className="p-5 border-b border-line-subtle space-y-4">
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
            Identitas kedinasan
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label
              htmlFor="profile-full-name"
              className="font-medium text-ink-primary block mb-1.5"
            >
              Nama lengkap <span className="text-status-danger-text">*</span>
            </label>
            <Input
              id="profile-full-name"
              value={fullName}
              error={Boolean(nameError)}
              aria-describedby={nameError ? "profile-full-name-error" : undefined}
              onChange={(e) => setFullName(e.target.value)}
              className="h-11 sm:h-9 text-xs"
              placeholder="Contoh: Rasyid Dalimunthe, S.T."
            />
            {nameError && (
              <p
                id="profile-full-name-error"
                className="text-[11px] text-status-danger-text mt-1 flex items-center gap-1"
              >
                <AlertCircle className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{nameError}</span>
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="profile-email"
              className="font-medium text-ink-primary block mb-1.5"
            >
              Alamat email <span className="text-status-danger-text">*</span>
            </label>
            <Input
              id="profile-email"
              type="email"
              value={email}
              error={Boolean(emailError)}
              aria-describedby={emailError ? "profile-email-error" : undefined}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 sm:h-9 text-xs font-mono"
              placeholder="Contoh: nama@perusahaan.co.id"
            />
            {emailError && (
              <p
                id="profile-email-error"
                className="text-[11px] text-status-danger-text mt-1 flex items-center gap-1"
              >
                <AlertCircle className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{emailError}</span>
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="profile-username"
              className="font-medium text-ink-primary block mb-1.5"
            >
              ID pengguna (sistem)
            </label>
            <div className="flex items-center rounded-md border border-line-strong bg-sidebar h-11 sm:h-9 overflow-hidden focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 focus-within:ring-offset-surface">
              <span className="px-2.5 text-xs text-ink-muted select-none border-r border-line h-full inline-flex items-center">
                @
              </span>
              <input
                id="profile-username"
                type="text"
                value={username}
                readOnly
                aria-readonly="true"
                className="w-full min-w-0 bg-transparent px-2.5 text-xs font-mono text-ink-muted focus-visible:outline-none cursor-default"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Salin ID pengguna"
                onClick={handleCopyUsername}
                className="h-full rounded-none border-l border-line px-2.5 text-[11px] text-ink-secondary hover:text-ink-primary shrink-0 gap-1"
              >
                {copiedUsername ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-status-success-text" strokeWidth={1.75} aria-hidden="true" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Salin</span>
                  </>
                )}
              </Button>
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-jabatan"
              className="font-medium text-ink-primary block mb-1.5"
            >
              Jabatan kedinasan
            </label>
            <Input
              id="profile-jabatan"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="h-11 sm:h-9 text-xs"
              placeholder="Contoh: Estate Manager"
            />
          </div>
        </div>
      </div>

      {/* Seksi 2: Penugasan Wilayah & Lingkup Kerja */}
      <div className="p-5 space-y-4 text-xs">
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
            Penugasan wilayah dan lingkup kerja
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="profile-location"
              className="font-medium text-ink-primary block mb-1.5"
            >
              Unit kerja atau kebun
            </label>
            <SearchableSelect
              id="profile-location"
              value={selectedLocation}
              onValueChange={setSelectedLocation}
              placeholder="Pilih kebun"
              searchPlaceholder="Cari kebun..."
              triggerClassName="h-11 sm:h-9 text-xs"
              options={locations.map((loc) => ({
                value: loc.name,
                label: loc.name,
                subLabel: loc.district,
              }))}
            />
          </div>

          <div>
            <label
              htmlFor="profile-timezone"
              className="font-medium text-ink-primary block mb-1.5"
            >
              Zona waktu kerja
            </label>
            <SearchableSelect
              id="profile-timezone"
              value={timeZone}
              onValueChange={(val) =>
                setTimeZone(val as "WIB" | "WITA" | "WIT")
              }
              placeholder="Zona waktu"
              searchPlaceholder="Cari zona waktu..."
              triggerClassName="h-11 sm:h-9 text-xs"
              options={[
                { value: "WIB", label: "WIB (UTC+07:00) : Sumatera/Jawa" },
                {
                  value: "WITA",
                  label: "WITA (UTC+08:00) : Kalimantan/Sulawesi",
                },
                { value: "WIT", label: "WIT (UTC+09:00) : Maluku/Papua" },
              ]}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="profile-bio"
              className="font-medium text-ink-primary block"
            >
              Catatan lingkup kerja
            </label>
            <span className="text-[11px] font-mono tabular-nums text-ink-muted">
              {bio.length}/1000
            </span>
          </div>
          <Textarea
            id="profile-bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            maxLength={1000}
            aria-invalid={Boolean(bioError) || undefined}
            aria-describedby={bioError ? "profile-bio-error" : undefined}
            className="text-xs resize-none"
            placeholder="Contoh: Mengawasi proyek drainase dan jalan di Afdeling II"
          />
          {bioError && (
            <p
              id="profile-bio-error"
              className="text-[11px] text-status-danger-text mt-1 flex items-center gap-1"
            >
              <AlertCircle className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{bioError}</span>
            </p>
          )}
        </div>
      </div>

      {/* Footer Dirty-State */}
      <div className="px-5 py-3.5 bg-sidebar border-t border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          {dirty ? (
            <>
              <span
                className="h-2 w-2 rounded-full bg-status-warning-dot shrink-0"
                aria-hidden="true"
              />
              <span className="text-status-warning-text font-medium">
                Ada perubahan belum disimpan
              </span>
            </>
          ) : (
            <>
              <CheckCircle2
                className="w-3.5 h-3.5 text-status-success-text shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="text-ink-secondary">
                Semua perubahan profil tersimpan
              </span>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetProfile}
            disabled={!dirty || isSavingProfile}
            className="h-11 sm:h-9 text-xs"
          >
            Batalkan
          </Button>
          <Button
            type="submit"
            size="sm"
            isLoading={isSavingProfile}
            disabled={!dirty || isSavingProfile}
            className="h-11 sm:h-9 text-xs font-medium"
          >
            {isSavingProfile ? "Menyimpan..." : "Simpan perubahan profil"}
          </Button>
        </div>
      </div>

      {/* Dialog Pemilih Avatar DiceBear */}
      <AvatarPickerDialog
        open={isAvatarPickerOpen}
        onOpenChange={setIsAvatarPickerOpen}
        currentAvatarUrl={avatarUrl}
        onSelectAvatar={handleSelectDiceBearAvatar}
        userFullName={fullName}
      />
    </form>
  );
}
