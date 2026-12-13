export type SettingsTabId =
  | "profile"
  | "security"
  | "appearance"
  | "calendar"
  | "notifications"
  | "maintenance";

export const SETTINGS_TAB_IDS: readonly SettingsTabId[] = [
  "profile",
  "security",
  "appearance",
  "calendar",
  "notifications",
  "maintenance",
];

/**
 * Memvalidasi parameter query `?tab=` dan menerapkan pembatasan akses
 * agar tab Pemeliharaan Sistem hanya terbuka bagi akun dengan hak kelola sistem.
 */
export function resolveSettingsTab(
  rawTab: string | null | undefined,
  canManageSystem: boolean
): SettingsTabId {
  const normalized = (rawTab ?? "").trim().toLowerCase() as SettingsTabId;
  if (!SETTINGS_TAB_IDS.includes(normalized)) {
    return "profile";
  }
  if (normalized === "maintenance" && !canManageSystem) {
    return "profile";
  }
  return normalized;
}

export type IncompleteProfileFieldId =
  | "profile-jabatan"
  | "profile-location"
  | "profile-bio";

export interface IncompleteProfileResult {
  isIncomplete: boolean;
  missingFields: string[];
  firstTargetId: IncompleteProfileFieldId | null;
}

/**
 * Mengidentifikasi field profil operasional yang masih kosong beserta target input
 * pertama yang harus difokuskan saat pengguna menekan tombol lengkapi profil.
 */
export function getIncompleteProfileTarget(profile: {
  role?: string | null;
  selectedLocation?: string | null;
  bio?: string | null;
}): IncompleteProfileResult {
  const missingFields: string[] = [];
  let firstTargetId: IncompleteProfileFieldId | null = null;

  if (!profile.role?.trim()) {
    missingFields.push("Jabatan kedinasan");
    firstTargetId = firstTargetId ?? "profile-jabatan";
  }
  if (!profile.selectedLocation?.trim()) {
    missingFields.push("Unit kerja atau kebun");
    firstTargetId = firstTargetId ?? "profile-location";
  }
  if (!profile.bio?.trim()) {
    missingFields.push("Catatan lingkup kerja");
    firstTargetId = firstTargetId ?? "profile-bio";
  }

  return {
    isIncomplete: missingFields.length > 0,
    missingFields,
    firstTargetId,
  };
}

export interface ProfileFormErrors {
  fullName?: string;
  email?: string;
  bio?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validasi input formulir profil selaras dengan `UpdateUserProfileSchema` di server.
 */
export function validateProfileForm(input: {
  fullName: string;
  email: string;
  bio: string;
}): { isValid: boolean; errors: ProfileFormErrors } {
  const errors: ProfileFormErrors = {};
  const cleanName = input.fullName.trim();
  const cleanEmail = input.email.trim();

  if (cleanName.length < 2) {
    errors.fullName = "Nama lengkap minimal 2 karakter.";
  }

  if (!cleanEmail) {
    errors.email = "Alamat email wajib diisi.";
  } else if (!EMAIL_PATTERN.test(cleanEmail)) {
    errors.email = "Format alamat email tidak valid.";
  }

  if (input.bio.length > 1000) {
    errors.bio = "Catatan lingkup kerja maksimal 1.000 karakter.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface ProfileEditableSnapshot {
  fullName: string;
  email: string;
  role: string;
  timeZone: string;
  selectedLocation: string;
  bio: string;
  avatarUrl?: string;
}

/**
 * Membandingkan draf formulir profil dengan snapshot tersimpan untuk mendeteksi
 * perubahan yang belum dikirim ke server.
 */
export function isProfileDirty(
  draft: ProfileEditableSnapshot,
  original: ProfileEditableSnapshot
): boolean {
  return (
    draft.fullName.trim() !== original.fullName.trim() ||
    draft.email.trim().toLowerCase() !== original.email.trim().toLowerCase() ||
    draft.role.trim() !== original.role.trim() ||
    draft.timeZone !== original.timeZone ||
    draft.selectedLocation !== original.selectedLocation ||
    draft.bio.trim() !== original.bio.trim() ||
    (draft.avatarUrl || "") !== (original.avatarUrl || "")
  );
}

export interface PasswordCriteriaResult {
  minLength: boolean;
  differentFromCurrent: boolean;
  matchesConfirm: boolean;
  isReady: boolean;
}

/**
 * Mengevaluasi kriteria kata sandi baru secara langsung selaras dengan
 * `ChangePasswordSchema` dan `changeCurrentUserPasswordAction`.
 */
export function evaluatePasswordCriteria(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): PasswordCriteriaResult {
  const minLength = input.newPassword.length >= 6;
  const differentFromCurrent =
    input.newPassword.length > 0 &&
    input.currentPassword.length > 0 &&
    input.newPassword !== input.currentPassword;
  const matchesConfirm =
    input.confirmPassword.length > 0 &&
    input.newPassword === input.confirmPassword;

  return {
    minLength,
    differentFromCurrent,
    matchesConfirm,
    isReady:
      input.currentPassword.length > 0 &&
      minLength &&
      differentFromCurrent &&
      matchesConfirm,
  };
}
