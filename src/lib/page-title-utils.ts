export const APP_TITLE_PREFIX = "WM Toolkit";

export const PROJECT_SUBROUTE_LABELS: Record<string, string> = {
  afce: "Otorisasi AFCE",
  procurement: "Pengadaan Barang & Jasa",
  pr: "Purchase Requisition",
  po: "Purchase Order",
  services: "Kontrak Jasa",
  uspk: "USPK",
  "technical-evaluation": "Evaluasi Teknis",
  spk: "Kontrak SPK",
  execution: "Pelaksanaan & Kurva-S",
  "survey-boq": "Survey & BOQ",
  "work-items": "Item Pekerjaan",
  schedule: "Jadwal & Revisi",
  progress: "Progres Fisik",
  comments: "Komentar",
  documents: "Dokumen",
  history: "Riwayat Audit",
};

export const MASTER_DATA_LABELS: Record<string, string> = {
  locations: "Organisasi & Kebun",
  "project-categories": "Kategori Proyek",
  "project-types": "Tipe Proyek",
  "procurement-types": "Tipe Pengadaan",
  materials: "Katalog Material",
  suppliers: "Supplier Rekanan",
  users: "User & Role",
  rbac: "Hak Akses & RBAC",
  "approval-matrix": "Matriks Approval",
};

function normalizePath(pathname: string): string {
  const trimmed = (pathname || "").trim();
  if (!trimmed || trimmed === "/") return "/";
  return trimmed.replace(/\/+$/, "") || "/";
}

/**
 * Mengembalikan nama halaman operasional berdasarkan pathname dan daftar proyek.
 */
export function resolvePageLabel(
  pathname: string,
  projects: Array<{ id: string; code: string }> = []
): string {
  const cleanPath = normalizePath(pathname);

  if (cleanPath === "/login") return "Login";
  if (cleanPath === "/" || cleanPath === "/dashboard") return "Dashboard";
  if (cleanPath === "/notifications") return "Notifikasi & EWS";
  if (cleanPath === "/reports" || cleanPath.startsWith("/reports/")) {
    return "Laporan Portofolio";
  }
  if (cleanPath === "/guide" || cleanPath.startsWith("/guide/")) {
    return "Panduan PIC";
  }
  if (cleanPath === "/settings" || cleanPath.startsWith("/settings/")) {
    return "Pengaturan";
  }
  if (cleanPath === "/workspace") return "Portofolio Proyek";
  if (cleanPath === "/workspace/new") return "Buat Proyek Baru";

  if (cleanPath.startsWith("/workspace/")) {
    const segments = cleanPath.split("/").filter(Boolean);
    const projectId = segments[1] || "";
    const subRoute = segments[2] || "";
    const project = projects.find((p) => p.id === projectId);
    const subLabel = subRoute ? PROJECT_SUBROUTE_LABELS[subRoute] : undefined;

    if (subLabel) {
      return project?.code ? `${subLabel} (${project.code})` : subLabel;
    }
    return project?.code || "Detail Proyek";
  }

  if (cleanPath === "/master-data") return "Master Data";
  if (cleanPath.startsWith("/master-data/")) {
    const segments = cleanPath.split("/").filter(Boolean);
    const sub = segments[1] || "";
    return MASTER_DATA_LABELS[sub] || "Master Data";
  }

  return "Halaman Tidak Ditemukan";
}

/**
 * Mengembalikan judul lengkap tab browser dengan format "WM Toolkit - [Nama Halaman]".
 */
export function resolvePageTitle(
  pathname: string,
  projects: Array<{ id: string; code: string }> = []
): string {
  return `${APP_TITLE_PREFIX} - ${resolvePageLabel(pathname, projects)}`;
}
