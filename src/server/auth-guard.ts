import { auth } from "@/auth";
import { db } from "@/server/db";
import { Role } from "@/generated/prisma/enums";
import {
  canAccessCompany,
  canApproveProject,
  canManageProject,
  canViewProject,
  normalizeAssignedCompanyIds,
  resolveProjectCompanyId,
} from "@/lib/access-control";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  jabatan?: string;
  estateName?: string;
  assignedCompanyIds: string[];
}

export interface ProjectAccessRecord {
  id: string;
  name: string;
  projectCode: string;
  picId: string | null;
  createdById: string | null;
  companyId: string | null;
  locationId: string | null;
  locationIds: unknown;
  deletedAt: Date | null;
  resolvedCompanyId: string | null;
}

const USER_AUTH_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  jabatan: true,
  estateName: true,
  assignedCompanyIds: true,
  isActive: true,
} as const;

export async function getCurrentUser(): Promise<SessionUser | null> {
  // Hanya untuk skrip uji lokal; dinonaktifkan di produksi.
  if (process.env.TEST_AUTH_USER_ID && process.env.NODE_ENV !== "production") {
    const testUser = await db.user.findUnique({
      where: { id: process.env.TEST_AUTH_USER_ID },
      select: USER_AUTH_SELECT,
    });
    if (testUser && testUser.isActive) {
      return {
        id: testUser.id,
        name: testUser.name,
        email: testUser.email,
        role: testUser.role,
        jabatan: testUser.jabatan || undefined,
        estateName: testUser.estateName || undefined,
        assignedCompanyIds: normalizeAssignedCompanyIds(testUser.assignedCompanyIds),
      };
    }
    return null;
  }

  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  // Peran dan status aktif dibaca dari database, bukan dari token sesi yang bisa usang.
  const dbUser = await db.user.findUnique({
    where: { id: session.user.id },
    select: USER_AUTH_SELECT,
  });
  if (!dbUser || !dbUser.isActive) {
    return null;
  }
  return {
    id: dbUser.id,
    name: dbUser.name,
    email: dbUser.email,
    role: dbUser.role,
    jabatan: dbUser.jabatan || undefined,
    estateName: dbUser.estateName || undefined,
    assignedCompanyIds: normalizeAssignedCompanyIds(dbUser.assignedCompanyIds),
  };
}

export async function requireAuth(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("UNAUTHORIZED: Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.");
  }
  return user;
}

export async function requireRole(allowedRoles: Role[]): Promise<SessionUser> {
  const user = await requireAuth();
  if (!allowedRoles.includes(user.role)) {
    throw new Error(
      `FORBIDDEN: Peran ${user.role} belum memiliki izin untuk tindakan ini. Diperlukan peran ${allowedRoles.join(", ")}. Hubungi Admin jika Anda membutuhkan akses.`
    );
  }
  return user;
}

export function requireCompanyAccess(user: SessionUser, companyId: string | null | undefined): void {
  if (!canAccessCompany(user, companyId)) {
    throw new Error(
      "FORBIDDEN: Akun Anda belum memiliki akses ke perusahaan (PT) proyek ini. Hubungi Admin untuk meminta penambahan akses."
    );
  }
}

async function fetchProjectAccessRecord(projectId: string): Promise<ProjectAccessRecord | null> {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      name: true,
      projectCode: true,
      picId: true,
      createdById: true,
      companyId: true,
      locationId: true,
      locationIds: true,
      deletedAt: true,
    },
  });
  if (!project) return null;

  let resolvedCompanyId = project.companyId?.trim() || null;
  if (!resolvedCompanyId) {
    const candidateLocationIds: string[] = [];
    if (project.locationId?.trim()) candidateLocationIds.push(project.locationId.trim());
    if (Array.isArray(project.locationIds)) {
      for (const item of project.locationIds) {
        if (typeof item === "string" && item.trim()) {
          candidateLocationIds.push(item.trim());
        }
      }
    }
    if (candidateLocationIds.length > 0) {
      const locations = await db.estateLocation.findMany({
        where: { id: { in: candidateLocationIds } },
        select: { id: true, companyId: true },
      });
      const locMap = new Map(locations.map((loc) => [loc.id, loc.companyId]));
      resolvedCompanyId = resolveProjectCompanyId(project, locMap);
    }
  }

  return {
    ...project,
    resolvedCompanyId,
  };
}

export async function requireProjectReadAccess(
  user: SessionUser,
  projectId: string
): Promise<ProjectAccessRecord | null> {
  const project = await fetchProjectAccessRecord(projectId);
  if (!project) return null;

  const locMap =
    project.resolvedCompanyId && project.locationId
      ? new Map([[project.locationId, project.resolvedCompanyId]])
      : undefined;
  const projectWithCompany = {
    ...project,
    companyId: project.companyId || project.resolvedCompanyId,
  };

  if (!canViewProject(user, projectWithCompany, locMap)) {
    throw new Error(
      "FORBIDDEN: Akun Anda belum memiliki akses ke perusahaan (PT) proyek ini. Hubungi Admin untuk meminta akses."
    );
  }
  return project;
}

export async function requireProjectManageAccess(
  user: SessionUser,
  projectId: string
): Promise<ProjectAccessRecord | null> {
  const project = await requireProjectReadAccess(user, projectId);
  if (!project) return null;

  const projectWithCompany = {
    ...project,
    companyId: project.companyId || project.resolvedCompanyId,
  };
  if (!canManageProject(user, projectWithCompany)) {
    throw new Error(
      "FORBIDDEN: Perubahan data proyek hanya dapat dilakukan oleh Admin atau PIC proyek ini. Hubungi PIC atau Admin jika ada pembaruan data."
    );
  }
  return project;
}

export async function requireProjectApproveAccess(
  user: SessionUser,
  projectId: string
): Promise<ProjectAccessRecord | null> {
  const project = await requireProjectReadAccess(user, projectId);
  if (!project) return null;

  const projectWithCompany = {
    ...project,
    companyId: project.companyId || project.resolvedCompanyId,
  };
  if (!canApproveProject(user, projectWithCompany)) {
    throw new Error(
      "FORBIDDEN: Tindakan ini hanya dapat dilakukan oleh Admin, Approver perusahaan (PT) ini, atau PIC proyek. Hubungi PIC atau Admin untuk membantu proses ini."
    );
  }
  return project;
}
