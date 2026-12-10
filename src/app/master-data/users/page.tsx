"use client";

import React, { Suspense, useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  Plus,
  Search,
  Shield,
  Users2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AvatarPickerDialog } from "@/components/shared/avatar-picker-dialog";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { SlideOverDrawer } from "@/components/shared/slide-over-drawer";
import { StatusPill } from "@/components/shared/status-pill";
import {
  MasterDataDeleteDialog,
  MasterDataFormField,
  MasterDataPageHeader,
  MasterDataRowActions,
  MasterDataToolbar,
} from "@/components/master-data";
import { useAppState } from "@/context/app-state-context";
import {
  buildUserUsageCounts,
  compareTextId,
  matchesStatusFilter,
  normalizeLookupKey,
  toggleSortState,
  type SortState,
  type StatusFilterValue,
} from "@/lib/master-data-utils";
import { cn, formatIDDate } from "@/lib/utils";
import type { AppUser, SystemRole } from "@/types";

type UserSortKey = "name" | "role" | "projects" | "status" | "updatedAt";
type RoleFilterValue = "ALL" | SystemRole;

function resolveSystemRole(roleStr?: string): SystemRole {
  const normalized = (roleStr || "").toUpperCase();
  if (normalized.includes("ADMIN")) return "ADMIN";
  if (normalized.includes("APPROVER")) return "APPROVER";
  if (normalized.includes("VIEWER")) return "VIEWER";
  return "PIC";
}

function getRoleBadge(roleStr: string): {
  status: SystemRole;
  label: string;
  tone: "neutral" | "info" | "success" | "warning" | "danger";
} {
  const role = resolveSystemRole(roleStr);
  if (role === "ADMIN") return { status: "ADMIN", label: "Admin", tone: "neutral" };
  if (role === "APPROVER") return { status: "APPROVER", label: "Approver", tone: "warning" };
  if (role === "VIEWER") return { status: "VIEWER", label: "Viewer", tone: "info" };
  return { status: "PIC", label: "PIC", tone: "success" };
}

function getInitials(name?: string) {
  if (!name) return "U";
  return name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function MasterDataUsersContent() {
  const searchParams = useSearchParams();
  const scopeParam = searchParams?.get("scope") ?? null;

  const {
    users,
    companies,
    locations,
    projects,
    activeUserId,
    isLoading,
    loadError,
    refreshFromDatabase,
    tableDensity,
    canManageSystem,
    addMasterDataUser,
    updateMasterDataUser,
    deleteMasterDataUser,
  } = useAppState();

  const formId = useId();
  const nameId = useId();
  const emailId = useId();
  const roleId = useId();
  const jabatanId = useId();
  const estateId = useId();
  const estateListId = useId();
  const companySearchId = useId();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilterValue>("ALL");
  const [companyFilter, setCompanyFilter] = useState<string>(() =>
    scopeParam === "unassigned" ? "UNASSIGNED" : "ALL"
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>(() =>
    scopeParam === "unassigned" ? "Active" : "ALL"
  );
  const [sort, setSort] = useState<SortState<UserSortKey>>({
    key: "name",
    direction: "asc",
  });

  useEffect(() => {
    if (scopeParam === "unassigned") {
      setCompanyFilter("UNASSIGNED");
      setStatusFilter("Active");
    }
  }, [scopeParam]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AppUser | null>(null);
  const [editingItem, setEditingItem] = useState<AppUser | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<SystemRole>("PIC");
  const [jabatan, setJabatan] = useState("");
  const [estateName, setEstateName] = useState("");
  const [assignedCompanyIds, setAssignedCompanyIds] = useState<string[]>([]);
  const [companySearch, setCompanySearch] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    role?: string;
  }>({});

  const userProjectCounts = useMemo(
    () => buildUserUsageCounts(projects),
    [projects]
  );

  const statusCounts = useMemo(() => {
    const active = users.filter((u) => u.status === "Active").length;
    return {
      all: users.length,
      active,
      inactive: users.length - active,
    };
  }, [users]);

  const summaryStats = useMemo(() => {
    const activeUsers = users.filter((u) => u.status === "Active");
    let admin = 0;
    let pic = 0;
    let approver = 0;
    let viewer = 0;
    let unassignedNonAdmins = 0;

    for (const u of activeUsers) {
      const r = resolveSystemRole(u.systemRole || u.role);
      if (r === "ADMIN") admin += 1;
      else if (r === "PIC") pic += 1;
      else if (r === "APPROVER") approver += 1;
      else viewer += 1;

      if (r !== "ADMIN" && (u.assignedCompanyIds ?? []).length === 0) {
        unassignedNonAdmins += 1;
      }
    }

    const totalPicProjects = Object.values(userProjectCounts).reduce(
      (sum, c) => sum + c,
      0
    );

    return {
      admin,
      pic,
      approver,
      viewer,
      unassignedNonAdmins,
      totalPicProjects,
    };
  }, [users, userProjectCounts]);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = users.filter((u) => {
      if (!matchesStatusFilter(u.status, statusFilter)) return false;

      const userRole = resolveSystemRole(u.systemRole || u.role);
      if (roleFilter !== "ALL" && userRole !== roleFilter) return false;

      if (companyFilter === "UNASSIGNED") {
        if (userRole === "ADMIN" || (u.assignedCompanyIds ?? []).length > 0) {
          return false;
        }
      } else if (companyFilter !== "ALL") {
        if (
          userRole !== "ADMIN" &&
          !(u.assignedCompanyIds ?? []).includes(companyFilter)
        ) {
          return false;
        }
      }

      if (!q) return true;
      const roleText = (u.systemRole || u.role || "").toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        roleText.includes(q) ||
        (u.jabatan || "").toLowerCase().includes(q) ||
        (u.estateName || "").toLowerCase().includes(q)
      );
    });

    const dir = sort.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sort.key) {
        case "name":
          return compareTextId(a.name, b.name) * dir;
        case "role":
          return (
            compareTextId(
              resolveSystemRole(a.systemRole || a.role),
              resolveSystemRole(b.systemRole || b.role)
            ) * dir || compareTextId(a.name, b.name)
          );
        case "projects":
          return (
            ((userProjectCounts[a.id] || 0) - (userProjectCounts[b.id] || 0)) *
            dir
          );
        case "status":
          return compareTextId(a.status, b.status) * dir || compareTextId(a.name, b.name);
        case "updatedAt":
          return compareTextId(a.updatedAt, b.updatedAt) * dir;
        default:
          return 0;
      }
    });
  }, [
    users,
    search,
    statusFilter,
    roleFilter,
    companyFilter,
    sort,
    userProjectCounts,
  ]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    roleFilter !== "ALL" ||
    companyFilter !== "ALL" ||
    statusFilter !== "ALL";

  const resetFilters = () => {
    setSearch("");
    setRoleFilter("ALL");
    setCompanyFilter("ALL");
    setStatusFilter("ALL");
  };

  const filteredCompaniesInDrawer = useMemo(() => {
    const q = companySearch.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter(
      (c) =>
        c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [companies, companySearch]);

  const handleOpenAdd = () => {
    setEditingItem(null);
    setName("");
    setEmail("");
    setRole("PIC");
    setJabatan("");
    setEstateName(locations[0]?.name || "");
    setAssignedCompanyIds([]);
    setCompanySearch("");
    setAvatarUrl("");
    setErrors({});
    setDrawerOpen(true);
  };

  const handleOpenEdit = (user: AppUser) => {
    setEditingItem(user);
    setName(user.name);
    setEmail(user.email);
    setAvatarUrl(user.avatarUrl || "");
    setRole(resolveSystemRole(user.systemRole || user.role));
    setJabatan(
      user.jabatan ||
        (typeof user.role === "string" &&
        !["ADMIN", "PIC", "APPROVER", "VIEWER"].includes(user.role.toUpperCase())
          ? user.role
          : "") ||
        ""
    );
    setEstateName(user.estateName || "");
    setAssignedCompanyIds(user.assignedCompanyIds || []);
    setCompanySearch("");
    setErrors({});
    setDrawerOpen(true);
  };

  const toggleCompanyAssignment = (companyId: string) => {
    setAssignedCompanyIds((prev) =>
      prev.includes(companyId)
        ? prev.filter((id) => id !== companyId)
        : [...prev, companyId]
    );
  };

  const handleToggleStatus = async (user: AppUser) => {
    if (activeUserId && user.id === activeUserId) {
      toast.error("Anda tidak dapat menonaktifkan akun yang sedang Anda gunakan.");
      return;
    }
    const nextStatus = user.status === "Active" ? "Inactive" : "Active";
    setTogglingId(user.id);
    try {
      const ok = await updateMasterDataUser(user.id, { status: nextStatus });
      if (ok) {
        toast.success(
          `Status pengguna "${user.name}" diubah menjadi ${nextStatus === "Active" ? "Aktif" : "Nonaktif"}.`
        );
      }
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (activeUserId && deleteTarget.id === activeUserId) {
      toast.error("Anda tidak dapat menghapus akun yang sedang Anda gunakan.");
      return;
    }
    setIsDeleting(true);
    try {
      const ok = await deleteMasterDataUser(deleteTarget.id);
      if (ok) {
        toast.success(`Pengguna "${deleteTarget.name}" berhasil dihapus.`);
        setDeleteTarget(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeactivateInstead = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    await handleToggleStatus(target);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      nextErrors.name = "Nama lengkap pengguna wajib diisi.";
    }
    if (!trimmedEmail) {
      nextErrors.email = "Alamat email resmi wajib diisi.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Format alamat email belum valid. Contoh: nama@perusahaan.co.id.";
    } else {
      const duplicateEmail = users.some(
        (u) =>
          u.id !== editingItem?.id &&
          normalizeLookupKey(u.email) === normalizeLookupKey(trimmedEmail)
      );
      if (duplicateEmail) {
        nextErrors.email = `Email "${trimmedEmail}" sudah terdaftar pada akun lain.`;
      }
    }

    if (
      editingItem &&
      activeUserId &&
      editingItem.id === activeUserId &&
      role !== "ADMIN"
    ) {
      nextErrors.role =
        "Anda tidak dapat menurunkan peran akun Admin yang sedang Anda gunakan.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (editingItem) {
        const ok = await updateMasterDataUser(editingItem.id, {
          name: trimmedName,
          email: trimmedEmail,
          role,
          systemRole: role,
          jabatan: jabatan.trim() || "-",
          estateName: estateName.trim(),
          assignedCompanyIds: role === "ADMIN" ? [] : assignedCompanyIds,
          avatarUrl: avatarUrl || undefined,
        });
        if (ok) {
          toast.success("Data pengguna berhasil diperbarui.");
          setDrawerOpen(false);
        }
      } else {
        const ok = await addMasterDataUser({
          name: trimmedName,
          email: trimmedEmail,
          role,
          systemRole: role,
          jabatan: jabatan.trim() || "-",
          estateName: estateName.trim(),
          assignedCompanyIds: role === "ADMIN" ? [] : assignedCompanyIds,
          status: "Active",
          avatarUrl: avatarUrl || undefined,
        });
        if (ok) {
          toast.success("Pengguna baru berhasil ditambahkan.");
          setDrawerOpen(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const userColumns: CompactColumn<AppUser>[] = [
    {
      key: "name",
      header: "Nama lengkap",
      width: "225px",
      sortable: true,
      sortActive: sort.key === "name",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "name")),
      accessor: (u) => {
        const isSelf = Boolean(activeUserId) && u.id === activeUserId;
        return (
          <div className="flex items-center gap-2.5 whitespace-nowrap">
            <Avatar className="w-7 h-7 border border-line text-[10px] shrink-0">
              {u.avatarUrl ? (
                <AvatarImage src={u.avatarUrl} alt={u.name} className="object-cover" />
              ) : null}
              <AvatarFallback className="bg-brand-subtle text-brand-subtle-text border border-brand-border font-semibold text-[10px]">
                {getInitials(u.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-ink-primary">{u.name}</span>
                {isSelf && (
                  <span className="px-1.5 py-0.5 rounded-xs text-[10px] font-semibold bg-brand-subtle text-brand-subtle-text border border-brand-border">
                    Anda
                  </span>
                )}
              </div>
              <span className="font-mono text-ink-muted text-[11px] block">
                {u.email}
              </span>
            </div>
          </div>
        );
      },
    },
    {
      key: "role",
      header: "Peran",
      width: "105px",
      sortable: true,
      sortActive: sort.key === "role",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "role")),
      accessor: (u) => {
        const roleBadge = getRoleBadge(u.systemRole || u.role);
        return (
          <StatusPill
            status={roleBadge.status}
            tone={roleBadge.tone}
            label={roleBadge.label}
            size="sm"
            showDot={false}
            className="font-mono font-bold"
          />
        );
      },
    },
    {
      key: "jabatan",
      header: "Jabatan dan kebun",
      width: "185px",
      accessor: (u) => (
        <div className="whitespace-nowrap">
          <span className="text-ink-primary block text-xs">
            {u.jabatan || "-"}
          </span>
          <span className="text-[11px] text-ink-muted">
            {u.estateName || "Belum ditentukan"}
          </span>
        </div>
      ),
    },
    {
      key: "assignedCompanyIds",
      header: "Akses PT",
      width: "170px",
      accessor: (u) => {
        const roleUpper = resolveSystemRole(u.systemRole || u.role);
        if (roleUpper === "ADMIN") {
          return (
            <StatusPill
              status="Semua PT"
              tone="success"
              label="Semua PT"
              size="sm"
              showDot={false}
            />
          );
        }
        const assignedIds = u.assignedCompanyIds || [];
        if (assignedIds.length === 0) {
          return (
            <StatusPill
              status="Belum Ditugaskan"
              tone="warning"
              label="Belum ditugaskan"
              size="sm"
              showDot={false}
            />
          );
        }
        const matched = assignedIds.map((cid) =>
          companies.find((c) => c.id === cid)
        );
        const labels = matched.map((c, idx) => c?.code || c?.name || assignedIds[idx]);
        return (
          <div className="flex items-center gap-1 flex-wrap">
            {labels.slice(0, 2).map((lbl, idx) => (
              <span
                key={`${assignedIds[idx]}-${idx}`}
                className="inline-flex items-center rounded-sm border border-line bg-sidebar px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-secondary"
              >
                {lbl}
              </span>
            ))}
            {labels.length > 2 && (
              <span className="text-[10px] font-mono tabular-nums text-ink-muted">
                +{labels.length - 2}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "projects",
      header: "Proyek PIC",
      align: "center",
      numeric: true,
      width: "95px",
      sortable: true,
      sortActive: sort.key === "projects",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "projects", "desc")),
      accessor: (u) => {
        const count = userProjectCounts[u.id] || 0;
        return (
          <span
            className={cn(
              "font-mono tabular-nums text-xs whitespace-nowrap",
              count > 0 ? "font-semibold text-ink-primary" : "text-ink-muted"
            )}
          >
            {count} proyek
          </span>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      width: "95px",
      sortable: true,
      sortActive: sort.key === "status",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "status")),
      accessor: (u) => <StatusPill status={u.status} size="sm" />,
    },
    {
      key: "updatedAt",
      header: "Diperbarui",
      width: "105px",
      sortable: true,
      sortActive: sort.key === "updatedAt",
      sortDirection: sort.direction,
      onSort: () => setSort((prev) => toggleSortState(prev, "updatedAt", "desc")),
      accessor: (u) => (
        <span className="font-mono tabular-nums text-ink-muted whitespace-nowrap">
          {formatIDDate(u.updatedAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      width: "190px",
      accessor: (u) => {
        const isSelf = Boolean(activeUserId) && u.id === activeUserId;
        return (
          <MasterDataRowActions
            canManageSystem={canManageSystem}
            isActive={u.status === "Active"}
            entityName={`pengguna ${u.name}`}
            onEdit={() => handleOpenEdit(u)}
            onToggleStatus={() => void handleToggleStatus(u)}
            onDelete={() => setDeleteTarget(u)}
            isToggling={togglingId === u.id}
            disableToggle={isSelf}
            disableToggleReason="Tidak dapat menonaktifkan akun sendiri"
            disableDelete={isSelf}
            disableDeleteReason="Tidak dapat menghapus akun sendiri"
          />
        );
      },
    },
  ];

  const deletePicProjectCount = deleteTarget
    ? userProjectCounts[deleteTarget.id] || 0
    : 0;
  const deleteWarning =
    deletePicProjectCount > 0
      ? `Pengguna ini tercatat sebagai PIC pada ${deletePicProjectCount} proyek aktif. Sebaiknya nonaktifkan akun saja agar jejak PIC pada dokumen dan audit tetap utuh.`
      : null;

  return (
    <div className="space-y-5">
      <MasterDataPageHeader
        title="Daftar pengguna dan otoritas peran"
        description="Kelola personil internal, penetapan peran sistem (Admin, PIC, Approver, Viewer), dan akses perusahaan (PT)."
        icon={Users2}
        canManageSystem={canManageSystem}
        readOnlyMessage="Mode baca aktif. Hanya Admin yang dapat menambah, mengubah, atau menghapus data pengguna."
        actions={
          <>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5 border-brand-border text-brand-subtle-text hover:bg-brand-subtle"
            >
              <Link href="/master-data/rbac">
                <Shield className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Atur matriks RBAC</span>
              </Link>
            </Button>
            {canManageSystem && (
              <Button
                type="button"
                size="sm"
                onClick={handleOpenAdd}
                className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Tambah pengguna baru</span>
              </Button>
            )}
          </>
        }
        summaryItems={[
          {
            label: "Akun aktif",
            value: `${statusCounts.active}/${statusCounts.all}`,
            tone: statusCounts.active > 0 ? "success" : "warning",
            hint: `${statusCounts.inactive} nonaktif`,
          },
          {
            label: "Distribusi peran aktif",
            value: `${summaryStats.admin}A / ${summaryStats.pic}P / ${summaryStats.approver}Ap / ${summaryStats.viewer}V`,
            hint: "Admin, PIC, Approver, Viewer",
          },
          {
            label: "Belum ada akses PT",
            value: summaryStats.unassignedNonAdmins,
            tone: summaryStats.unassignedNonAdmins > 0 ? "warning" : "success",
            hint:
              summaryStats.unassignedNonAdmins > 0
                ? "Akun non-Admin aktif tanpa PT"
                : "Semua akun non-Admin terpetakan",
          },
          {
            label: "Proyek ber-PIC",
            value: summaryStats.totalPicProjects,
            hint: "Total penugasan PIC aktif",
          },
        ]}
      />

      {summaryStats.unassignedNonAdmins > 0 && companyFilter !== "UNASSIGNED" && (
        <div
          role="status"
          className="rounded-lg border border-status-warning-border bg-status-warning-bg px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
        >
          <div className="flex items-start gap-2.5 text-status-warning-text">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <p className="leading-relaxed">
              Ada {summaryStats.unassignedNonAdmins} akun aktif non-Admin yang belum punya tugas PT sehingga belum dapat melihat proyek apa pun.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setRoleFilter("ALL");
              setCompanyFilter("UNASSIGNED");
              setStatusFilter("Active");
            }}
            className="min-h-[44px] sm:min-h-0 sm:h-7 bg-surface text-xs shrink-0"
          >
            Tampilkan akun tanpa PT
          </Button>
        </div>
      )}

      <MasterDataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari nama, email, jabatan, atau kebun..."
        searchAriaLabel="Cari nama, email, peran, atau jabatan pengguna"
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        statusCounts={statusCounts}
        resultLabel={`${filteredAndSorted.length} dari ${users.length} pengguna`}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        filters={
          <>
            <Select
              value={roleFilter}
              onValueChange={(v) => setRoleFilter(v as RoleFilterValue)}
            >
              <SelectTrigger
                aria-label="Filter peran pengguna"
                className="h-11 sm:h-8 w-full sm:w-[140px] text-xs"
              >
                <SelectValue placeholder="Semua peran" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua peran</SelectItem>
                <SelectItem value="ADMIN">Admin</SelectItem>
                <SelectItem value="PIC">PIC</SelectItem>
                <SelectItem value="APPROVER">Approver</SelectItem>
                <SelectItem value="VIEWER">Viewer</SelectItem>
              </SelectContent>
            </Select>

            <Select value={companyFilter} onValueChange={setCompanyFilter}>
              <SelectTrigger
                aria-label="Filter akses PT pengguna"
                className="h-11 sm:h-8 w-full sm:w-[185px] text-xs"
              >
                <SelectValue placeholder="Semua akses PT" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua akses PT</SelectItem>
                <SelectItem value="UNASSIGNED">Belum ditugaskan PT</SelectItem>
                {companies.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.code} - {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
      />

      <CompactTable
        columns={userColumns}
        data={filteredAndSorted}
        keyExtractor={(u) => u.id}
        density={tableDensity}
        isLoading={isLoading}
        error={loadError}
        onRetry={() => void refreshFromDatabase()}
        onRowClick={canManageSystem ? handleOpenEdit : undefined}
        selectedRowKey={drawerOpen && editingItem ? editingItem.id : null}
        emptyState={{
          title: "Tidak ada pengguna yang cocok",
          description: hasActiveFilters
            ? "Ubah kata kunci pencarian atau reset filter peran, akses PT, atau status."
            : "Tambahkan akun pengguna internal.",
          actionLabel: hasActiveFilters ? "Reset filter" : undefined,
          onAction: hasActiveFilters ? resetFilters : undefined,
        }}
      />

      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        size="md"
        code={editingItem ? resolveSystemRole(editingItem.systemRole || editingItem.role) : undefined}
        status={editingItem ? <StatusPill status={editingItem.status} size="sm" /> : undefined}
        title={editingItem ? "Ubah data pengguna" : "Tambah pengguna baru"}
        description="Atur identitas akun, peran RBAC, jabatan kedinasan, dan cakupan akses PT."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDrawerOpen(false)}
              disabled={isSubmitting}
              className="min-h-[44px] sm:min-h-0"
            >
              Batal
            </Button>
            <Button
              type="submit"
              form={formId}
              size="sm"
              isLoading={isSubmitting}
              className="min-h-[44px] sm:min-h-0"
            >
              {editingItem ? "Simpan perubahan" : "Simpan pengguna"}
            </Button>
          </>
        }
      >
        <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-5">
          {/* Bagian 1: Profil & Avatar */}
          <div className="space-y-3">
            <div className="flex items-center gap-3 p-2.5 rounded-lg border border-line bg-sidebar">
              <Avatar className="w-11 h-11 border border-brand-border shrink-0">
                {avatarUrl ? (
                  <AvatarImage
                    src={avatarUrl}
                    alt={name || "Avatar"}
                    className="object-cover"
                  />
                ) : null}
                <AvatarFallback className="bg-brand text-ink-on-accent font-semibold text-sm">
                  {getInitials(name)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 space-y-1 min-w-0">
                <span className="font-semibold text-ink-primary block text-xs">
                  Avatar profil
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 sm:h-7 text-[11px] gap-1 border-brand-border text-brand-subtle-text hover:bg-brand-subtle"
                    onClick={() => setIsAvatarPickerOpen(true)}
                  >
                    <Camera className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                    <span>{avatarUrl ? "Ganti avatar" : "Pilih avatar"}</span>
                  </Button>
                  {avatarUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 sm:h-7 text-[11px] text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg gap-1 px-2"
                      onClick={() => setAvatarUrl("")}
                    >
                      <X className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                      <span>Hapus</span>
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <MasterDataFormField
                id={nameId}
                label="Nama lengkap dan gelar"
                required
                error={errors.name}
              >
                <Input
                  id={nameId}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  placeholder="Contoh: Ir. Budi Santoso, M.M."
                  error={Boolean(errors.name)}
                  aria-describedby={errors.name ? `${nameId}-error` : undefined}
                  className="h-9 text-xs"
                />
              </MasterDataFormField>

              <MasterDataFormField
                id={emailId}
                label="Alamat email resmi"
                required
                error={errors.email}
              >
                <Input
                  id={emailId}
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  placeholder="Contoh: nama@perusahaan.co.id"
                  error={Boolean(errors.email)}
                  aria-describedby={errors.email ? `${emailId}-error` : undefined}
                  className="h-9 text-xs font-mono"
                />
              </MasterDataFormField>
            </div>

            {!editingItem && (
              <p className="text-[11px] text-ink-muted">
                Akun baru memakai kata sandi bawaan sistem untuk masuk pertama kali sebelum diganti pengguna.
              </p>
            )}
          </div>

          {/* Bagian 2: Peran & Penugasan Kedinasan */}
          <div className="space-y-3 pt-3 border-t border-line-subtle">
            <MasterDataFormField
              id={roleId}
              label="Peran sistem"
              required
              error={errors.role}
              hint={
                role === "ADMIN"
                  ? "Admin sistem punya akses penuh seluruh PT, modul proyek, dan master data."
                  : role === "PIC"
                  ? "PIC mengelola proyek miliknya sendiri, PR, PO, USPK, SPK, dan progres."
                  : role === "APPROVER"
                  ? "Approver mencatat persetujuan AFCE (SAP) dan evaluasi teknis pada PT tugasnya."
                  : "Viewer hanya dapat melihat Dasbor, laporan, dan memberi komentar diskusi."
              }
            >
              <Select
                value={role}
                onValueChange={(val: SystemRole) => {
                  setRole(val);
                  if (errors.role) setErrors((prev) => ({ ...prev, role: undefined }));
                }}
              >
                <SelectTrigger id={roleId} className="w-full h-9 text-xs">
                  <SelectValue placeholder="Pilih peran sistem" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ADMIN">
                    <span className="font-semibold text-brand-subtle-text">Admin</span>
                  </SelectItem>
                  <SelectItem value="PIC">
                    <span className="font-semibold text-status-success-text">PIC</span>
                  </SelectItem>
                  <SelectItem value="APPROVER">
                    <span className="font-semibold text-status-warning-text">Approver</span>
                  </SelectItem>
                  <SelectItem value="VIEWER">
                    <span className="font-semibold text-status-info-text">Viewer</span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </MasterDataFormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <MasterDataFormField id={jabatanId} label="Jabatan kedinasan">
                <Input
                  id={jabatanId}
                  value={jabatan}
                  onChange={(e) => setJabatan(e.target.value)}
                  placeholder="Contoh: Manager Estate"
                  className="h-9 text-xs"
                />
              </MasterDataFormField>

              <MasterDataFormField id={estateId} label="Unit kerja atau kebun">
                <Input
                  id={estateId}
                  list={estateListId}
                  value={estateName}
                  onChange={(e) => setEstateName(e.target.value)}
                  placeholder="Contoh: Kebun Sei Silau"
                  className="h-9 text-xs"
                />
                <datalist id={estateListId}>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.name} />
                  ))}
                </datalist>
              </MasterDataFormField>
            </div>
          </div>

          {/* Bagian 3: Cakupan Akses PT */}
          <div className="space-y-2 pt-3 border-t border-line-subtle">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink-primary">
                Akses perusahaan (PT) ({role === "ADMIN" ? "Semua PT" : `${assignedCompanyIds.length} dipilih`})
              </span>
              {role !== "ADMIN" && companies.length > 0 && (
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setAssignedCompanyIds(companies.map((c) => c.id))}
                    className="text-brand-subtle-text hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    Pilih semua
                  </button>
                  <span className="text-line-strong" aria-hidden="true">|</span>
                  <button
                    type="button"
                    onClick={() => setAssignedCompanyIds([])}
                    className="text-ink-muted hover:text-ink-primary hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    Kosongkan
                  </button>
                </div>
              )}
            </div>

            {role === "ADMIN" ? (
              <div className="rounded-md border border-brand-border bg-brand-subtle px-3 py-2 text-[11px] text-brand-subtle-text">
                Peran Admin otomatis memiliki akses penuh ke seluruh PT tanpa batasan.
              </div>
            ) : companies.length === 0 ? (
              <div className="rounded-md border border-line bg-sidebar px-3 py-2 text-[11px] text-ink-muted">
                Belum ada data perusahaan (PT) di Master data.
              </div>
            ) : (
              <div className="space-y-2">
                {companies.length > 5 && (
                  <div className="relative">
                    <label htmlFor={companySearchId} className="sr-only">
                      Cari perusahaan PT
                    </label>
                    <Search
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-ink-muted pointer-events-none"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <Input
                      id={companySearchId}
                      value={companySearch}
                      onChange={(e) => setCompanySearch(e.target.value)}
                      placeholder="Cari kode atau nama PT..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                )}

                <div className="rounded-md border border-line bg-surface p-2 space-y-1 max-h-44 overflow-y-auto">
                  {filteredCompaniesInDrawer.length === 0 ? (
                    <p className="text-[11px] text-ink-muted px-2 py-1.5">
                      Tidak ada PT yang cocok dengan pencarian.
                    </p>
                  ) : (
                    filteredCompaniesInDrawer.map((c) => {
                      const checked = assignedCompanyIds.includes(c.id);
                      const checkboxId = `user-company-${c.id}`;
                      return (
                        <label
                          key={c.id}
                          htmlFor={checkboxId}
                          className="flex items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-surface-hover cursor-pointer"
                        >
                          <input
                            id={checkboxId}
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCompanyAssignment(c.id)}
                            className="h-4 w-4 rounded-xs border-line-strong accent-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                          />
                          <span className="font-mono text-[11px] font-semibold text-ink-primary shrink-0">
                            {c.code}
                          </span>
                          <span className="text-xs text-ink-secondary truncate">
                            {c.name}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>

                <p className="text-[11px] text-ink-muted leading-relaxed">
                  Pengguna hanya bisa melihat proyek dan dokumen milik PT yang dicentang. Jika kosong, akun tidak melihat proyek apa pun.
                </p>
              </div>
            )}
          </div>
        </form>
      </SlideOverDrawer>

      <MasterDataDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus data pengguna"
        entityLabel="akun pengguna"
        entityName={deleteTarget?.name}
        entityCode={deleteTarget?.email}
        usageWarning={deleteWarning}
        isDeleting={isDeleting}
        onConfirm={() => void handleDelete()}
        onDeactivateInstead={
          deleteTarget?.status === "Active" && Boolean(deleteWarning)
            ? () => void handleDeactivateInstead()
            : undefined
        }
        confirmLabel="Hapus pengguna"
      />

      <AvatarPickerDialog
        open={isAvatarPickerOpen}
        onOpenChange={setIsAvatarPickerOpen}
        currentAvatarUrl={avatarUrl}
        onSelectAvatar={(newUrl) => setAvatarUrl(newUrl)}
        userFullName={name}
      />
    </div>
  );
}

export default function MasterDataUsersPage() {
  return (
    <Suspense
      fallback={
        <div role="status" aria-label="Memuat daftar pengguna" className="space-y-4">
          <span className="sr-only">Memuat daftar pengguna...</span>
          <div className="h-8 w-72 rounded bg-surface-active animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 rounded-lg border border-line bg-surface animate-pulse" />
            ))}
          </div>
          <div className="h-64 rounded-lg border border-line bg-surface animate-pulse" />
        </div>
      }
    >
      <MasterDataUsersContent />
    </Suspense>
  );
}
