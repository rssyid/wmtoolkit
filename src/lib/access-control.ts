export interface AccessControlUser {
  id?: string | null;
  role?: string | null;
  systemRole?: string | null;
  assignedCompanyIds?: unknown;
}

export interface AccessControlProject {
  picId?: string | null;
  createdById?: string | null;
  companyId?: string | null;
  locationId?: string | null;
  locationIds?: unknown;
}

function getEffectiveRole(user: AccessControlUser | null | undefined): string {
  if (!user) return "";
  return String(user.systemRole || user.role || "")
    .trim()
    .toUpperCase();
}

/**
 * Menormalkan nilai JSON `assignedCompanyIds` menjadi array string unik non-kosong.
 */
export function normalizeAssignedCompanyIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        result.push(trimmed);
      }
    }
  }
  return result;
}

/**
 * Menentukan `companyId` proyek secara langsung atau fallback melalui `locationId`/`locationIds`
 * pada peta lokasi kebun (`locationCompanyById`).
 */
export function resolveProjectCompanyId(
  project: Pick<AccessControlProject, "companyId" | "locationId" | "locationIds"> | null | undefined,
  locationCompanyById?: Map<string, string>
): string | null {
  if (!project) return null;
  if (typeof project.companyId === "string" && project.companyId.trim()) {
    return project.companyId.trim();
  }
  if (!locationCompanyById) return null;

  if (typeof project.locationId === "string" && project.locationId.trim()) {
    const mapped = locationCompanyById.get(project.locationId.trim());
    if (mapped) return mapped;
  }

  if (Array.isArray(project.locationIds)) {
    for (const locId of project.locationIds) {
      if (typeof locId === "string" && locId.trim()) {
        const mapped = locationCompanyById.get(locId.trim());
        if (mapped) return mapped;
      }
    }
  }

  return null;
}

/**
 * Memeriksa apakah pengguna berhak mengakses PT/Perusahaan tertentu.
 * `ADMIN` selalu diizinkan; peran non-Admin bersifat fail-closed terhadap `assignedCompanyIds`.
 */
export function canAccessCompany(
  user: AccessControlUser | null | undefined,
  companyId: string | null | undefined
): boolean {
  if (!user) return false;
  if (getEffectiveRole(user) === "ADMIN") return true;
  if (typeof companyId !== "string" || !companyId.trim()) return false;

  const assigned = normalizeAssignedCompanyIds(user.assignedCompanyIds);
  if (assigned.length === 0) return false;
  return assigned.includes(companyId.trim());
}

/**
 * Memeriksa apakah pengguna berhak melihat proyek (berbasis PT yang ditugaskan).
 */
export function canViewProject(
  user: AccessControlUser | null | undefined,
  project: AccessControlProject | null | undefined,
  locationCompanyById?: Map<string, string>
): boolean {
  if (!user || !project) return false;
  if (getEffectiveRole(user) === "ADMIN") return true;
  const companyId = resolveProjectCompanyId(project, locationCompanyById);
  return canAccessCompany(user, companyId);
}

/**
 * Memeriksa apakah `userId` adalah penanggung jawab/pemilik proyek.
 * Mengutamakan `picId`, dengan fallback `createdById` jika `picId` belum diisi.
 */
export function isProjectOwner(
  userId: string | null | undefined,
  project: Pick<AccessControlProject, "picId" | "createdById"> | null | undefined
): boolean {
  if (!userId || !project) return false;
  if (typeof project.picId === "string" && project.picId.trim()) {
    return project.picId.trim() === userId;
  }
  if (typeof project.createdById === "string" && project.createdById.trim()) {
    return project.createdById.trim() === userId;
  }
  return false;
}

/**
 * Memeriksa apakah pengguna berhak mengelola proyek (edit, hapus, pulihkan, tutup, dan mutasi dokumen turunan).
 * `ADMIN` selalu boleh; `PIC` wajib memiliki akses PT dan menjadi pemilik proyek; `APPROVER` & `VIEWER` tidak boleh.
 */
export function canManageProject(
  user: AccessControlUser | null | undefined,
  project: AccessControlProject | null | undefined,
  locationCompanyById?: Map<string, string>
): boolean {
  if (!user || !project) return false;
  const role = getEffectiveRole(user);
  if (role === "ADMIN") return true;
  if (role !== "PIC") return false;
  return canViewProject(user, project, locationCompanyById) && isProjectOwner(user.id, project);
}

/**
 * Memeriksa apakah pengguna berhak mencatat keputusan approval AFCE / evaluasi teknis pada proyek.
 * `ADMIN` selalu boleh; `APPROVER` wajib memiliki akses PT; `PIC` wajib mengelola proyek; `VIEWER` ditolak.
 */
export function canApproveProject(
  user: AccessControlUser | null | undefined,
  project: AccessControlProject | null | undefined,
  locationCompanyById?: Map<string, string>
): boolean {
  if (!user || !project) return false;
  const role = getEffectiveRole(user);
  if (role === "ADMIN") return true;
  if (role === "APPROVER") return canViewProject(user, project, locationCompanyById);
  if (role === "PIC") return canManageProject(user, project, locationCompanyById);
  return false;
}
