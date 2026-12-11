import { db } from "@/server/db";
import { normalizeAssignedCompanyIds } from "@/lib/access-control";
import type { RawRow } from "@/server/state/mappers";
import {
  filterAccessibleProjectIdsFromRows,
  type ProjectScopeRow,
} from "@/server/state/pure-helpers";

export { filterAccessibleProjectIdsFromRows, type ProjectScopeRow };

export interface UserScopingContext {
  activeUser: RawRow;
  userId: string;
  role: string;
  isAdminUser: boolean;
  assignedCompanyIds: string[];
  assignedCompanySet: Set<string>;
  locations: RawRow[];
  locationCompanyById: Map<string, string>;
}

/**
 * Memuat profil user aktif dan peta lokasi->perusahaan untuk keperluan scoping PT di SQL.
 * Mengembalikan `null` jika user tidak ditemukan atau non-aktif.
 */
export async function loadActiveUserAndScoping(
  userId: string
): Promise<UserScopingContext | null> {
  if (!userId) return null;

  const rows = await db.$queryRaw<
    Array<{
      activeUser: RawRow | null;
      locations: RawRow[];
    }>
  >`
    SELECT
      (
        SELECT row_to_json(au) FROM (
          SELECT id, name, email, role, jabatan, "estateName", "assignedCompanyIds",
                 bio, "timeZone", "avatarUrl", "isActive", "onboardingState", "updatedAt"
          FROM users
          WHERE id = ${userId}
        ) au
      ) AS "activeUser",
      coalesce(
        (SELECT json_agg(lc ORDER BY lc.code ASC) FROM locations lc),
        '[]'::json
      ) AS locations
  `;

  const result = rows[0];
  const activeUser = result?.activeUser;
  if (!activeUser || !activeUser.isActive) {
    return null;
  }

  const locations = Array.isArray(result.locations) ? result.locations : [];
  const locationCompanyById = new Map<string, string>();
  for (const loc of locations) {
    if (
      typeof loc.id === "string" &&
      loc.id &&
      typeof loc.companyId === "string" &&
      loc.companyId
    ) {
      locationCompanyById.set(loc.id, loc.companyId);
    }
  }

  const assignedCompanyIds = normalizeAssignedCompanyIds(activeUser.assignedCompanyIds);
  return {
    activeUser,
    userId: String(activeUser.id || ""),
    role: String(activeUser.role || ""),
    isAdminUser: activeUser.role === "ADMIN",
    assignedCompanyIds,
    assignedCompanySet: new Set(assignedCompanyIds),
    locations,
    locationCompanyById,
  };
}

/**
 * Menentukan daftar ID proyek yang boleh dilihat pengguna.
 * Mengembalikan `null` untuk `ADMIN` (tanpa pembatasan proyek) atau `string[]` terfilter PT untuk non-Admin.
 */
export async function resolveVisibleProjectIds(
  scoping: UserScopingContext
): Promise<string[] | null> {
  if (scoping.isAdminUser) {
    return null;
  }
  if (scoping.assignedCompanyIds.length === 0) {
    return [];
  }

  const candidateRows = await db.$queryRaw<ProjectScopeRow[]>`
    SELECT p.id, p."companyId", p."locationId", p."locationIds", p."picId", p."createdById", p."deletedAt"
    FROM projects p
    WHERE (
      p."companyId" = ANY(${scoping.assignedCompanyIds}::text[])
      OR p."companyId" IS NULL
    )
    AND (
      p."deletedAt" IS NULL
      OR (
        ${scoping.role} = 'PIC'
        AND (p."picId" = ${scoping.userId} OR p."createdById" = ${scoping.userId})
      )
    )
  `;

  return filterAccessibleProjectIdsFromRows(candidateRows, scoping);
}
