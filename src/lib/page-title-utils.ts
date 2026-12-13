export const APP_TITLE_PREFIX = "WM Toolkit";

export const PROJECT_SUBROUTE_LABELS: Record<string, string> = {
  afce: "Otorisasi AFCE",
  procurement: "Pengadaan barang dan jasa",
  pr: "Purchase requisition",
  po: "Purchase order",
  services: "Kontrak jasa",
  uspk: "USPK",
  "technical-evaluation": "Evaluasi teknis",
  spk: "Kontrak SPK",
  execution: "Pelaksanaan dan Kurva-S",
  "survey-boq": "Survei dan BOQ",
  "work-items": "Item pekerjaan",
  schedule: "Jadwal dan revisi",
  progress: "Progres fisik",
  comments: "Komentar",
  documents: "Dokumen",
  history: "Riwayat audit",
};

export const MASTER_DATA_LABELS: Record<string, string> = {
  locations: "Organisasi dan kebun",
  "project-categories": "Kategori proyek",
  "project-types": "Tipe proyek",
  "procurement-types": "Tipe pengadaan",
  materials: "Katalog material",
  suppliers: "Supplier rekanan",
  users: "Pengguna dan peran",
  rbac: "Hak akses dan RBAC",
  "approval-matrix": "Matriks persetujuan",
  "reporting-calendar": "Kalender pelaporan",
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

  if (cleanPath === "/login") return "Masuk";
  if (cleanPath === "/" || cleanPath === "/dashboard") return "Dasbor";
  if (cleanPath === "/notifications") return "Notifikasi dan EWS";
  if (cleanPath === "/reports" || cleanPath.startsWith("/reports/")) {
    return "Laporan portofolio";
  }
  if (cleanPath === "/guide" || cleanPath.startsWith("/guide/")) {
    return "Panduan PIC";
  }
  if (cleanPath === "/settings" || cleanPath.startsWith("/settings/")) {
    return "Pengaturan";
  }
  if (cleanPath === "/workspace") return "Portofolio proyek";
  if (cleanPath === "/workspace/new") return "Buat proyek baru";

  if (cleanPath.startsWith("/workspace/")) {
    const segments = cleanPath.split("/").filter(Boolean);
    const projectId = segments[1] || "";
    const subRoute = segments[2] || "";
    const project = projects.find((p) => p.id === projectId);
    const subLabel = subRoute ? PROJECT_SUBROUTE_LABELS[subRoute] : undefined;

    if (subLabel) {
      return project?.code ? `${subLabel} (${project.code})` : subLabel;
    }
    return project?.code || "Detail proyek";
  }

  if (cleanPath === "/master-data") return "Master data";
  if (cleanPath.startsWith("/master-data/")) {
    const segments = cleanPath.split("/").filter(Boolean);
    const sub = segments[1] || "";
    return MASTER_DATA_LABELS[sub] || "Master data";
  }

  return "Halaman tidak ditemukan";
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
