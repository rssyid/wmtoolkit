"use client";

import React, { useState, useRef } from "react";
import {
  Camera,
  X,
  CheckCircle2,
  KeyRound,
  Eye,
  EyeOff,
  Lock,
  Loader2,
  Smile,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { AvatarPickerDialog } from "@/components/shared/avatar-picker-dialog";
import { useAppState } from "@/context/app-state-context";
import { AFCEApprovalRole } from "@/types";
import { changeCurrentUserPasswordAction } from "@/server/actions/users";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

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

export function ProfileTab() {
  const { locations, userProfile, updateUserProfile, activeRole } = useAppState();

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Profile Form States
  const [fullName, setFullName] = useState(userProfile.fullName);
  const [email, setEmail] = useState(userProfile.email);
  const [username, setUsername] = useState(userProfile.username);
  const [role, setRole] = useState(userProfile.role);
  const [timeZone, setTimeZone] = useState(userProfile.timeZone);
  const [selectedLocation, setSelectedLocation] = useState(userProfile.selectedLocation);
  const [bio, setBio] = useState(userProfile.bio);
  const [avatarUrl, setAvatarUrl] = useState(userProfile.avatarUrl || "");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);

  // Password Form States
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [isSubmittingPass, setIsSubmittingPass] = useState(false);

  // Sync if context updates
  React.useEffect(() => {
    setFullName(userProfile.fullName);
    setEmail(userProfile.email);
    setUsername(userProfile.username);
    setRole(userProfile.role);
    setTimeZone(userProfile.timeZone);
    setSelectedLocation(userProfile.selectedLocation);
    setBio(userProfile.bio);
    setAvatarUrl(userProfile.avatarUrl || "");
  }, [userProfile]);

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Format berkas harus berupa gambar (JPEG, PNG, atau WebP)");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Ukuran foto profil tidak boleh melebihi 5 MB");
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
      toast.error(err instanceof Error ? err.message : "Gagal memproses foto profil.");
    } finally {
      setIsUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveAvatar = async () => {
    const ok = await updateUserProfile({ avatarUrl: "" });
    if (ok) {
      setAvatarUrl("");
      toast.info("Foto profil dihapus, kembali ke inisial nama.");
    }
  };

  const handleSelectDiceBearAvatar = async (newAvatarUrl: string) => {
    const ok = await updateUserProfile({ avatarUrl: newAvatarUrl });
    if (ok) {
      setAvatarUrl(newAvatarUrl);
      toast.success("Avatar profil berhasil diperbarui.");
    }
  };

  const handleSaveProfile = async () => {
    if (!fullName.trim() || !email.trim()) {
      toast.error("Nama lengkap dan email tidak boleh kosong.");
      return;
    }

    setIsSavingProfile(true);
    try {
      const ok = await updateUserProfile({
        fullName: fullName.trim(),
        email: email.trim(),
        role: role as AFCEApprovalRole | "Procurement Officer",
        timeZone: timeZone as "WIB" | "WITA" | "WIT",
        selectedLocation,
        bio: bio.trim(),
        avatarUrl,
      });
      if (ok) {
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
    toast.info("Perubahan profil dibatalkan");
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentPassword) {
      toast.error("Kata sandi saat ini wajib diisi");
      return;
    }

    if (newPassword.length < 6) {
      toast.error("Kata sandi baru minimal 6 karakter");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("Konfirmasi kata sandi tidak cocok dengan kata sandi baru");
      return;
    }

    if (currentPassword === newPassword) {
      toast.error("Kata sandi baru tidak boleh sama dengan kata sandi saat ini");
      return;
    }

    setIsSubmittingPass(true);
    try {
      const res = await changeCurrentUserPasswordAction({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      if (res.success) {
        toast.success(res.message || "Kata sandi akun Anda berhasil diperbarui!");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        toast.error(res.error || "Gagal mengganti kata sandi");
      }
    } catch (err: any) {
      toast.error(err?.message || "Terjadi kesalahan saat mengganti kata sandi");
    } finally {
      setIsSubmittingPass(false);
    }
  };

  const getInitials = (name: string) => {
    return (name || "U")
      .split(" ")
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();
  };

  return (
    <div className="space-y-6">
      {/* Card 1: Profil Pengguna */}
      <div className="rounded-lg border border-line bg-surface text-ink-primary overflow-hidden">
        {/* Card Header */}
        <div className="p-5 border-b border-line-subtle bg-sidebar">
          <h2 className="text-base font-semibold tracking-tight text-ink-primary">
            Profil Pengguna
          </h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Kelola rincian identitas akun, jabatan operasional, kontak kedinasan, dan penugasan unit perkebunan.
          </p>
        </div>

        {/* Hidden File Input for Avatar */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png, image/jpeg, image/jpg, image/webp"
          className="hidden"
          onChange={handleAvatarFileChange}
        />

        {/* Form Content - 2-Column Rows */}
        <div className="divide-y divide-line-subtle text-xs">
          {/* Row 1: Foto Profil */}
          <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="md:w-1/3">
              <span className="font-medium text-ink-primary block text-xs">Foto Profil (Avatar)</span>
              <span className="text-[11px] text-ink-muted">
                Ditampilkan pada topbar aplikasi, riwayat progress, persetujuan AFCE, dan log aktivitas.
              </span>
            </div>
            <div className="md:w-2/3 flex items-center gap-3">
              <Avatar className="h-14 w-14 border-2 border-brand-border shadow-sm shrink-0">
                {avatarUrl ? (
                  <AvatarImage
                    src={avatarUrl}
                    alt={fullName || "Avatar"}
                    className="object-cover"
                  />
                ) : null}
                <AvatarFallback className="bg-brand text-ink-on-accent font-semibold text-base">
                  {getInitials(fullName)}
                </AvatarFallback>
              </Avatar>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs gap-1.5 border-brand-border text-brand-subtle-text hover:bg-brand-subtle"
                  onClick={() => setIsAvatarPickerOpen(true)}
                >
                  <Smile className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                  Pilih Avatar Karakter
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isUploadingAvatar}
                  className="h-9 text-xs gap-1.5"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {isUploadingAvatar ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Camera className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  {avatarUrl ? "Unggah Foto File" : "Unggah Foto"}
                </Button>
                {avatarUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 text-xs text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg gap-1"
                    onClick={handleRemoveAvatar}
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    Hapus
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="md:w-1/3">
              <label htmlFor="profile-full-name" className="font-medium text-ink-primary block text-xs">
                Nama Lengkap
              </label>
              <span className="text-[11px] text-ink-muted">
                Nama lengkap beserta gelar resmi untuk pengesahan dokumen proyek.
              </span>
            </div>
            <div className="md:w-2/3">
              <Input
                id="profile-full-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-9 text-xs max-w-lg"
                placeholder="Nama lengkap dan gelar"
              />
            </div>
          </div>

          <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="md:w-1/3">
              <label htmlFor="profile-email" className="font-medium text-ink-primary block text-xs">
                Alamat Email
              </label>
              <span className="text-[11px] text-ink-muted">
                Alamat email akun untuk masuk aplikasi dan pencatatan riwayat transaksi.
              </span>
            </div>
            <div className="md:w-2/3">
              <Input
                id="profile-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-9 text-xs max-w-lg font-mono"
                placeholder="nama@perusahaan.co.id"
              />
            </div>
          </div>

          <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="md:w-1/3">
              <label htmlFor="profile-username" className="font-medium text-ink-primary block text-xs">
                ID Pengguna (Sistem)
              </label>
              <span className="text-[11px] text-ink-muted">
                Pengenal unik akun pada database (dikelola otomatis oleh sistem).
              </span>
            </div>
            <div className="md:w-2/3">
              <div className="flex items-center max-w-lg rounded-md border border-line bg-sidebar">
                <span className="px-3 text-xs text-ink-muted select-none border-r border-line py-2">
                  @
                </span>
                <input
                  id="profile-username"
                  type="text"
                  value={username}
                  readOnly
                  aria-readonly="true"
                  className="w-full bg-transparent px-3 py-2 text-xs font-mono text-ink-muted focus:outline-none cursor-default"
                />
              </div>
            </div>
          </div>

          {/* Row 5: Detail Penugasan & Waktu */}
          <div className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="md:w-1/3">
              <span className="font-medium text-ink-primary block text-xs">Detail Penugasan Operasional</span>
              <span className="text-[11px] text-ink-muted">
                Tingkat wewenang otorisasi sistem, zona waktu server, dan penempatan unit kerja.
              </span>
            </div>
            <div className="md:w-2/3 space-y-3.5 max-w-lg">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold text-ink-primary block">
                    Peran Sistem &amp; Hak Akses (RBAC)
                  </label>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px] font-bold py-0.5 px-2 border font-mono",
                      activeRole === "ADMIN"
                        ? "bg-brand-subtle text-brand-subtle-text border-brand-border"
                        : activeRole === "PIC"
                        ? "bg-status-success-bg text-status-success-text border-status-success-border"
                        : activeRole === "APPROVER"
                        ? "bg-status-warning-bg text-status-warning-text border-status-warning-border"
                        : "bg-status-info-bg text-status-info-text border-status-info-border"
                    )}
                  >
                    {activeRole}
                  </Badge>
                </div>

                <div className="p-3 rounded-lg border border-line bg-sidebar space-y-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs font-medium gap-2">
                    <label htmlFor="profile-jabatan" className="text-ink-secondary">
                      Jabatan Kedinasan:
                    </label>
                    <Input
                      id="profile-jabatan"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="h-8 text-xs w-full sm:w-48 font-semibold text-ink-primary bg-surface"
                      placeholder="Contoh: Estate Manager"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-medium pt-1">
                    <span className="text-ink-secondary">Status Wewenang:</span>
                    <span className="text-status-success-text font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Terdaftar di Sistem
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-ink-muted mt-1.5 leading-relaxed">
                  Peran sistem (Admin, PIC, Approver, Viewer) dikelola oleh Administrator melalui Master Data Pengguna.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="profile-timezone" className="text-[11px] font-medium text-ink-secondary block mb-1">
                    Zona Waktu Kerja
                  </label>
                  <SearchableSelect
                    id="profile-timezone"
                    value={timeZone}
                    onValueChange={(val) => setTimeZone(val as "WIB" | "WITA" | "WIT")}
                    placeholder="Zona Waktu"
                    searchPlaceholder="Cari zona waktu..."
                    triggerClassName="h-9 text-xs"
                    options={[
                      { value: "WIB", label: "WIB (UTC+07:00) : Sumatera/Jawa" },
                      { value: "WITA", label: "WITA (UTC+08:00) : Kalimantan/Sulawesi" },
                      { value: "WIT", label: "WIT (UTC+09:00) : Maluku/Papua" },
                    ]}
                  />
                </div>

                <div>
                  <label htmlFor="profile-location" className="text-[11px] font-medium text-ink-secondary block mb-1">
                    Unit Kerja / Kebun Terdaftar
                  </label>
                  <SearchableSelect
                    id="profile-location"
                    value={selectedLocation}
                    onValueChange={setSelectedLocation}
                    placeholder="Pilih Kebun"
                    searchPlaceholder="Cari kebun..."
                    triggerClassName="h-9 text-xs"
                    options={locations.map((loc) => ({
                      value: loc.name,
                      label: loc.name,
                      subLabel: loc.district,
                    }))}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="md:w-1/3">
              <label htmlFor="profile-bio" className="font-medium text-ink-primary block text-xs">
                Catatan Lingkup Kerja (Bio)
              </label>
              <span className="text-[11px] text-ink-muted">
                Keterangan ringkas deskripsi tanggung jawab teknik untuk referensi tim internal.
              </span>
            </div>
            <div className="md:w-2/3 max-w-lg">
              <Textarea
                id="profile-bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                rows={3}
                className="text-xs resize-none"
                placeholder="Tulis ringkasan penugasan Anda..."
              />
            </div>
          </div>
        </div>

        <div className="p-4 bg-sidebar border-t border-line-subtle flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetProfile}
            disabled={isSavingProfile}
            className="h-9 text-xs"
          >
            Batal
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSaveProfile}
            disabled={isSavingProfile}
            className="h-9 text-xs font-medium"
          >
            {isSavingProfile ? "Menyimpan..." : "Simpan Perubahan Profil"}
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-line bg-surface text-ink-primary overflow-hidden">
        <div className="p-5 border-b border-line-subtle bg-sidebar">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-base font-semibold tracking-tight text-ink-primary">
              Keamanan Akun &amp; Ganti Kata Sandi
            </h2>
          </div>
          <p className="text-xs text-ink-secondary mt-0.5">
            Perbarui kata sandi akun resmi Anda untuk mengamankan akses proyek, data transaksi, dan wewenang approval.
          </p>
        </div>

        <form onSubmit={handleChangePassword} className="p-5 space-y-4 text-xs max-w-lg">
          <div>
            <label htmlFor="pass-current" className="font-semibold text-ink-primary block mb-1">
              Kata Sandi Saat Ini <span className="text-status-danger-text">*</span>
            </label>
            <div className="relative">
              <Input
                id="pass-current"
                type={showCurrentPass ? "text" : "password"}
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Masukkan kata sandi lama Anda"
                className="pr-10 text-xs h-9"
              />
              <button
                type="button"
                aria-label={showCurrentPass ? "Sembunyikan kata sandi saat ini" : "Tampilkan kata sandi saat ini"}
                onClick={() => setShowCurrentPass(!showCurrentPass)}
                className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center text-ink-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
              >
                {showCurrentPass ? <EyeOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" /> : <Eye className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pass-new" className="font-semibold text-ink-primary block mb-1">
                Kata Sandi Baru <span className="text-status-danger-text">*</span>
              </label>
              <div className="relative">
                <Input
                  id="pass-new"
                  type={showNewPass ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="pr-10 text-xs h-9"
                />
                <button
                  type="button"
                  aria-label={showNewPass ? "Sembunyikan kata sandi baru" : "Tampilkan kata sandi baru"}
                  onClick={() => setShowNewPass(!showNewPass)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center text-ink-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
                >
                  {showNewPass ? <EyeOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" /> : <Eye className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="pass-confirm" className="font-semibold text-ink-primary block mb-1">
                Konfirmasi Kata Sandi Baru <span className="text-status-danger-text">*</span>
              </label>
              <div className="relative">
                <Input
                  id="pass-confirm"
                  type={showConfirmPass ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang kata sandi baru"
                  className="pr-10 text-xs h-9"
                />
                <button
                  type="button"
                  aria-label={showConfirmPass ? "Sembunyikan konfirmasi kata sandi" : "Tampilkan konfirmasi kata sandi"}
                  onClick={() => setShowConfirmPass(!showConfirmPass)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center text-ink-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
                >
                  {showConfirmPass ? <EyeOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" /> : <Eye className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
                </button>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-ink-muted leading-relaxed">
            Kata sandi harus terdiri dari sekurang-kurangnya 6 karakter. Dianjurkan menggunakan kombinasi huruf dan angka.
          </p>

          <div className="pt-2">
            <Button
              type="submit"
              size="sm"
              disabled={isSubmittingPass}
              className="h-9 text-xs font-medium gap-1.5"
            >
              {isSubmittingPass ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  Memperbarui Kata Sandi...
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  Perbarui Kata Sandi
                </>
              )}
            </Button>
          </div>
        </form>
      </div>

      {/* Dialog Pemilih Avatar DiceBear */}
      <AvatarPickerDialog
        open={isAvatarPickerOpen}
        onOpenChange={setIsAvatarPickerOpen}
        currentAvatarUrl={avatarUrl}
        onSelectAvatar={handleSelectDiceBearAvatar}
        userFullName={fullName}
      />
    </div>
  );
}
