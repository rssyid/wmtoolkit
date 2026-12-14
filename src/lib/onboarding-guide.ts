import {
  AFCEDocument,
  DailyProgressRecord,
  GoodsHandover,
  OnboardingState,
  OnboardingStepId,
  Project,
  PurchaseOrder,
  PurchaseRequisition,
  SPKContract,
  TechnicalEvaluation,
  USPKItem,
  UserProfile,
  VendorEvaluation,
  WeeklyProgressRecord,
} from "@/types";

export type { OnboardingState, OnboardingStepId };
export type OnboardingStoragePayload = OnboardingState;

export type OnboardingPhase =
  | "Persiapan"
  | "Inisiasi"
  | "Otorisasi"
  | "Jalur Barang"
  | "Jalur Jasa"
  | "Pelaksanaan"
  | "Pelaporan";

export type OnboardingBranch = "core" | "barang" | "jasa" | "closing";

export interface OnboardingDetectionContext {
  activeUserId: string | null;
  userProfile: UserProfile;
  projects: Project[];
  afces: AFCEDocument[];
  prs: PurchaseRequisition[];
  vendorEvaluations: VendorEvaluation[];
  pos: PurchaseOrder[];
  goodsHandovers: GoodsHandover[];
  uspks: USPKItem[];
  technicalEvaluations: TechnicalEvaluation[];
  spkContracts: SPKContract[];
  dailyProgress: DailyProgressRecord[];
  weeklyProgress: WeeklyProgressRecord[];
  visitedReports: boolean;
}

export interface OnboardingStepDef {
  id: OnboardingStepId;
  order: number;
  phase: OnboardingPhase;
  branch: OnboardingBranch;
  title: string;
  shortSummary: string;
  objective: string;
  estimatedMinutes: number;
  prerequisites: string[];
  guardrails: string[];
  actions: string[];
  actionLabel: (ctx: OnboardingDetectionContext) => string;
  resolveHref: (ctx: OnboardingDetectionContext) => string;
  detectCompleted: (ctx: OnboardingDetectionContext) => boolean;
}

export interface OnboardingStepView extends OnboardingStepDef {
  isAutoCompleted: boolean;
  isManualCompleted: boolean;
  isCompleted: boolean;
  resolvedHref: string;
  resolvedActionLabel: string;
}

export interface GlossaryItem {
  term: string;
  fullName: string;
  category: "Otorisasi" | "Jalur Barang" | "Jalur Jasa" | "Pelaksanaan" | "Sistem";
  description: string;
}

export interface GuideFaqItem {
  id: string;
  question: string;
  answer: string;
  relatedStepId?: OnboardingStepId;
}

const VALID_STEP_IDS = new Set<OnboardingStepId>([
  "profile-setup",
  "create-project",
  "afce-approval",
  "goods-track",
  "service-track",
  "execution-progress",
  "reports-monitoring",
]);

export const DEFAULT_ONBOARDING_STORAGE: OnboardingStoragePayload = {
  version: 2,
  welcomeDismissed: false,
  welcomeDismissedAt: null,
  dashboardWidgetHidden: false,
  manualCompletedStepIds: [],
  visitedReports: false,
  updatedAt: "",
};

/**
 * Kunci penyimpanan legacy versi localStorage sebelum dipindah ke PostgreSQL.
 */
export function getOnboardingStorageKey(userId: string): string {
  return `onboarding.wm_toolkit.v1.${userId}`;
}

export function normalizeOnboardingState(raw: unknown): OnboardingStoragePayload {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_ONBOARDING_STORAGE, manualCompletedStepIds: [] };
  }

  const parsed = raw as Partial<Record<keyof OnboardingStoragePayload, unknown>>;
  const manualSet = new Set<OnboardingStepId>();
  if (Array.isArray(parsed.manualCompletedStepIds)) {
    for (const id of parsed.manualCompletedStepIds) {
      if (typeof id === "string" && VALID_STEP_IDS.has(id as OnboardingStepId)) {
        manualSet.add(id as OnboardingStepId);
      }
    }
  }

  return {
    version: 2,
    welcomeDismissed: Boolean(parsed.welcomeDismissed),
    welcomeDismissedAt:
      typeof parsed.welcomeDismissedAt === "string"
        ? parsed.welcomeDismissedAt
        : null,
    dashboardWidgetHidden: Boolean(parsed.dashboardWidgetHidden),
    manualCompletedStepIds: Array.from(manualSet),
    visitedReports: Boolean(parsed.visitedReports),
    updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
  };
}

export function buildResetOnboardingState(options?: {
  welcomeDismissed?: boolean;
  nowIso?: string;
}): OnboardingStoragePayload {
  return {
    version: 2,
    welcomeDismissed: options?.welcomeDismissed ?? true,
    welcomeDismissedAt: null,
    dashboardWidgetHidden: false,
    manualCompletedStepIds: [],
    visitedReports: false,
    updatedAt: options?.nowIso ?? new Date().toISOString(),
  };
}

export function clearLegacyOnboardingStorage(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.removeItem(getOnboardingStorageKey(userId));
  } catch {
    // Abaikan jika penyimpanan lokal tidak tersedia
  }
}

export function computeOnboardingSteps(
  ctx: OnboardingDetectionContext,
  state: OnboardingStoragePayload
): OnboardingStepView[] {
  const manualSet = new Set(state.manualCompletedStepIds);
  return ONBOARDING_STEPS.map((step) => {
    const isManualCompleted = manualSet.has(step.id);
    return {
      ...step,
      isAutoCompleted: false,
      isManualCompleted,
      isCompleted: isManualCompleted,
      resolvedHref: step.resolveHref(ctx),
      resolvedActionLabel: step.actionLabel(ctx),
    };
  });
}

/**
 * Memilih proyek aktif sebagai acuan tautan cepat onboarding.
 * Prioritas: proyek aktif yang ditugaskan kepada user aktif, lalu proyek aktif pertama.
 */
export function pickReferenceProject(
  projects: Project[],
  activeUserId: string | null
): Project | null {
  const activeProjects = projects.filter((p) => !p.deletedAt);
  if (activeProjects.length === 0) return null;

  if (activeUserId) {
    const assigned = activeProjects.find((p) => p.picId === activeUserId);
    if (assigned) return assigned;
  }

  return activeProjects[0];
}

export const ONBOARDING_STEPS: OnboardingStepDef[] = [
  {
    id: "profile-setup",
    order: 1,
    phase: "Persiapan",
    branch: "core",
    title: "Lengkapi profil dan preferensi notifikasi",
    shortSummary:
      "Pastikan nama, jabatan, unit kebun utama, dan pengingat tenggat Anda aktif.",
    objective:
      "Identitas PIC tercatat akurat pada catatan audit, penugasan proyek, dan bar atas. Pengingat keterlambatan juga langsung aktif.",
    estimatedMinutes: 2,
    prerequisites: [
      "Anda sudah masuk ke aplikasi memakai akun dari Admin.",
    ],
    guardrails: [
      "Unit kebun pada profil menjadi penanda wilayah kerja Anda di bar atas dan catatan aktivitas.",
      "Akun non-Admin memakai isolasi akses per PT secara fail-closed. Jika Anda tidak melihat proyek apa pun setelah masuk, minta Admin memeriksa penugasan PT (Akses PT) pada akun Anda di menu Master data > Pengguna.",
    ],
    actions: [
      "Buka menu Pengaturan di sidebar kiri, atau klik avatar Anda di kanan atas lalu pilih Pengaturan akun dan profil.",
      "Periksa nama lengkap, jabatan operasional, lalu pilih lokasi kebun utama Anda.",
      "Buka bagian Preferensi notifikasi, lalu aktifkan pengingat proyek terlambat, persetujuan AFCE, tugas baru, dan pengingat tenggat.",
      "Simpan perubahan profil dan pastikan unit kebun di bar atas ikut berubah.",
      "Jika daftar proyek masih kosong setelah masuk, hubungi Admin untuk mengecek penugasan PT pada akun Anda di Master data > Pengguna.",
    ],
    actionLabel: () => "Buka pengaturan profil",
    resolveHref: () => "/settings",
    detectCompleted: () => false,
  },
  {
    id: "create-project",
    order: 2,
    phase: "Inisiasi",
    branch: "core",
    title: "Buat proyek baru (4 langkah)",
    shortSummary:
      "Catat identitas proyek, blok kebun, AFCE awal, jadwal baseline, dan WBS 100%.",
    objective:
      "Mendaftarkan proyek teknis kebun beserta struktur pekerjaan (WBS) dan dokumen AFCE awal sebelum masuk tahap otorisasi anggaran.",
    estimatedMinutes: 5,
    prerequisites: [
      "Admin sudah menyiapkan Master data wilayah, PT, kebun, blok, kategori proyek, dan matriks persetujuan.",
    ],
    guardrails: [
      "Total bobot seluruh item pekerjaan (WBS) pada langkah 3 harus tepat 100% agar progres fisik dihitung akurat.",
      "Pisahkan item WBS sesuai jalurnya. Pekerjaan fisik dikelola lewat USPK, SPK, dan input progres fisik. Pengadaan barang dihitung otomatis dari PO, GR, dan BAST.",
      "Proyek baru berstatus awal Direncanakan hingga otorisasi AFCE dan pelaksanaan dimulai.",
    ],
    actions: [
      "Klik tombol Buat proyek baru di Dasbor, atau buka menu Portofolio proyek lalu pilih Buat proyek baru.",
      "Langkah 1 (Informasi dasar dan AFCE): isi kode, nama, kategori, tipe proyek, PIC, dan lokasi kebun atau blok. Lengkapi juga nomor, nilai, dan referensi AFCE SAP.",
      "Langkah 2 (Jadwal dan baseline): pilih tanggal mulai baseline, tanggal selesai baseline, dan target selesai pada kalender.",
      "Langkah 3 (Rincian item pekerjaan / WBS): tambahkan item pekerjaan fisik dan material pendukung hingga total bobot 100%.",
      "Langkah 4 (Konfirmasi dan simpan): periksa kembali seluruh ringkasan data lalu klik Simpan proyek.",
    ],
    actionLabel: () => "Buka formulir proyek baru",
    resolveHref: () => "/workspace/new",
    detectCompleted: () => false,
  },
  {
    id: "afce-approval",
    order: 3,
    phase: "Otorisasi",
    branch: "core",
    title: "Catat persetujuan AFCE berbasis SAP",
    shortSummary:
      "Ajukan AFCE dan catat persetujuan berjenjang sesuai bukti resmi dari SAP.",
    objective:
      "Setiap level jabatan pada matriks persetujuan mencatat bukti SAP secara manual hingga status AFCE menjadi Disetujui.",
    estimatedMinutes: 4,
    prerequisites: [
      "Proyek dan dokumen AFCE awal sudah tersimpan di portofolio proyek.",
      "Nomor dokumen dan bukti persetujuan sudah terbit di sistem SAP perusahaan.",
    ],
    guardrails: [
      "WM-Toolkit adalah aplikasi pencatatan manual berbasis bukti SAP. Tindakan di sini tidak memicu persetujuan otomatis di SAP.",
      "Selama AFCE belum berstatus Disetujui, tombol tambah PR, pembuatan USPK, dan input progres terkunci oleh sistem.",
    ],
    actions: [
      "Buka proyek dari halaman Portofolio proyek, lalu pilih tab Otorisasi AFCE.",
      "Jika status AFCE masih Draf, klik Ajukan AFCE agar status berubah menjadi Menunggu persetujuan.",
      "Pada tabel matriks persetujuan, catat verifikasi tiap level jabatan wajib. Isi nama approver, tanggal, nomor SAP, bukti SAP, dan catatan.",
      "Setelah semua level wajib disetujui, status AFCE berubah menjadi Disetujui. Jalur barang dan jalur jasa otomatis terbuka.",
    ],
    actionLabel: (ctx) =>
      pickReferenceProject(ctx.projects, ctx.activeUserId)
        ? "Buka tab otorisasi AFCE"
        : "Buat proyek dulu",
    resolveHref: (ctx) => {
      const refProject = pickReferenceProject(ctx.projects, ctx.activeUserId);
      return refProject
        ? `/workspace/${refProject.id}/afce`
        : "/workspace/new";
    },
    detectCompleted: () => false,
  },
  {
    id: "goods-track",
    order: 4,
    phase: "Jalur Barang",
    branch: "barang",
    title: "Jalankan jalur pengadaan barang (PR, evaluasi vendor, PO, GR, dan BAST)",
    shortSummary:
      "Catat PR SAP, evaluasi vendor, terbitkan PO, lalu catat GR dan BAST.",
    objective:
      "Mencatat seluruh alur pengadaan material pendukung, mulai dari permintaan pembelian hingga serah terima fisik di kebun.",
    estimatedMinutes: 6,
    prerequisites: [
      "Dokumen AFCE proyek sudah berstatus Disetujui.",
      "Katalog material dan supplier rekanan sudah tersedia di Master data.",
    ],
    guardrails: [
      "Pilihan item pekerjaan pada dialog Tambah PR tidak menampilkan pekerjaan fisik. Pekerjaan fisik dikelola lewat USPK dan SPK di jalur jasa.",
      "Tombol Buat PO tetap terkunci sebelum PR memiliki minimal satu evaluasi vendor dengan hasil Direkomendasikan.",
      "Satu PR bisa diturunkan menjadi beberapa PO. Progres item material dihitung otomatis dari realisasi PO, GR, dan BAST.",
    ],
    actions: [
      "Buka tab Pengadaan barang dan jasa pada detail proyek, lalu pilih sub-tab Jalur barang.",
      "Klik Tambah PR untuk mencatat nomor PR internal, nomor PR SAP, tanggal rilis, dan item WBS.",
      "Buka dialog Evaluasi vendor pada baris PR tersebut. Catat hasil penilaian dan pilih Direkomendasikan bagi rekanan yang lolos.",
      "Klik Buat PO dari PR yang sudah direkomendasikan. Pilih supplier, lalu masukkan daftar material beserta volume dan harga satuannya.",
      "Saat barang tiba di kebun, catat penerimaan lewat GR, lalu lengkapi dokumen BAST.",
    ],
    actionLabel: (ctx) =>
      pickReferenceProject(ctx.projects, ctx.activeUserId)
        ? "Buka jalur barang"
        : "Buat proyek dulu",
    resolveHref: (ctx) => {
      const refProject = pickReferenceProject(ctx.projects, ctx.activeUserId);
      return refProject
        ? `/workspace/${refProject.id}/procurement?track=barang`
        : "/workspace/new";
    },
    detectCompleted: () => false,
  },
  {
    id: "service-track",
    order: 5,
    phase: "Jalur Jasa",
    branch: "jasa",
    title: "Jalankan jalur pekerjaan jasa (USPK, Swakelola, evaluasi teknis, dan SPK)",
    shortSummary:
      "Buat USPK untuk kontraktor atau Swakelola, catat evaluasi teknis, lalu aktifkan SPK.",
    objective:
      "Menetapkan target volume, satuan, dan pelaksana pekerjaan fisik sebelum pencatatan progres lapangan dimulai.",
    estimatedMinutes: 5,
    prerequisites: [
      "Dokumen AFCE proyek sudah berstatus Disetujui.",
      "Item pekerjaan fisik sudah tersedia pada daftar WBS proyek.",
    ],
    guardrails: [
      "Pilihan item pekerjaan pada USPK hanya menampilkan pekerjaan fisik. Material pendukung dikelola lewat PR dan PO.",
      "Pilih Swakelola (Tim internal kebun) di urutan paling atas daftar rekanan USPK jika pekerjaan dikerjakan tim kebun.",
      "Target volume dan satuan pada USPK atau SPK menjadi acuan tunggal perhitungan sisa volume progres fisik. Satu USPK berpasangan dengan satu SPK.",
    ],
    actions: [
      "Buka tab Pengadaan barang dan jasa pada detail proyek, lalu pilih sub-tab Jalur jasa.",
      "Klik Tambah USPK lalu isi nomor usulan, pelaksana (kontraktor atau Swakelola), dan item pekerjaan fisik.",
      "Lengkapi ruang lingkup, target volume, satuan, nilai kontrak, dan periode pelaksanaan.",
      "Catat evaluasi teknis untuk USPK tersebut. Isi nama evaluator, tanggal evaluasi, skor atau rekomendasi teknis, dan catatan.",
      "Terbitkan SPK resmi dari USPK yang disetujui. Ubah status SPK menjadi Aktif saat pekerjaan lapangan dimulai.",
    ],
    actionLabel: (ctx) =>
      pickReferenceProject(ctx.projects, ctx.activeUserId)
        ? "Buka jalur jasa"
        : "Buat proyek dulu",
    resolveHref: (ctx) => {
      const refProject = pickReferenceProject(ctx.projects, ctx.activeUserId);
      return refProject
        ? `/workspace/${refProject.id}/procurement?track=jasa`
        : "/workspace/new";
    },
    detectCompleted: () => false,
  },
  {
    id: "execution-progress",
    order: 6,
    phase: "Pelaksanaan",
    branch: "jasa",
    title: "Catat progres fisik terpadu dan pantau Kurva-S",
    shortSummary:
      "Isi realisasi volume harian atau mingguan, pantau Kurva-S dan Gantt, lalu simpan berkas via Cloudflare R2 atau Google Drive.",
    objective:
      "Memantau realisasi fisik di kebun terhadap target USPK atau SPK dan jadwal baseline lewat Kurva-S, Gantt, BOQ, dan dokumentasi.",
    estimatedMinutes: 5,
    prerequisites: [
      "Dokumen AFCE berstatus Disetujui dan item pekerjaan fisik sudah terdaftar.",
      "Item pekerjaan fisik sudah memiliki target volume dan satuan pada USPK atau SPK, termasuk untuk Swakelola.",
    ],
    guardrails: [
      "Formulir progres harian dan mingguan hanya menampilkan item pekerjaan fisik. Progres item material diperbarui otomatis dari PO, GR, dan BAST.",
      "Jika item fisik belum memiliki target volume USPK atau SPK, tombol simpan progres terkunci. Sistem menyediakan tautan menuju Pengadaan jasa.",
      "Input harian dan mingguan memakai satu sumber volume terpadu. Volume tambahan langsung mengurangi sisa target dan membentuk Kurva-S mingguan secara otomatis.",
      "Saat progres fisik mencapai 100% dan semua BAST atau SPK selesai, ubah status proyek menjadi Selesai lewat tombol Edit proyek.",
    ],
    actions: [
      "Buka tab Pelaksanaan dan progres pada detail proyek, atau klik Input progres di bar atas proyek.",
      "Di sub-tab Kurva-S dan log fisik, pilih item pekerjaan fisik lalu periksa target, realisasi, dan sisa volume.",
      "Masukkan volume hasil kerja sesuai satuan yang ditarik otomatis dari USPK atau SPK.",
      "Pada dialog mingguan, nilai rencana baseline terisi otomatis dari jadwal WBS dan bisa Anda sesuaikan. Realisasi aktual dihitung otomatis dari gabungan volume harian dan mingguan.",
      "Pantau grafik Kurva-S, kelola jadwal Gantt dan BOQ, lalu buka Berkas dan diskusi untuk mengunggah berkas ke Cloudflare R2 atau menautkan Google Drive serta menyebut rekan tim.",
    ],
    actionLabel: (ctx) =>
      pickReferenceProject(ctx.projects, ctx.activeUserId)
        ? "Buka pelaksanaan dan progres"
        : "Buat proyek dulu",
    resolveHref: (ctx) => {
      const refProject = pickReferenceProject(ctx.projects, ctx.activeUserId);
      return refProject
        ? `/workspace/${refProject.id}/execution?tab=progress`
        : "/workspace/new";
    },
    detectCompleted: () => false,
  },
  {
    id: "reports-monitoring",
    order: 7,
    phase: "Pelaporan",
    branch: "closing",
    title: "Pantau dasbor, notifikasi, dan laporan portofolio",
    shortSummary:
      "Gunakan filter Dasbor, pantau 4 tab di halaman Laporan termasuk Matriks progres mingguan, lalu ekspor laporan.",
    objective:
      "Menjaga jadwal proyek tetap terkendali dan menyiapkan laporan manajemen serta jejak audit dengan cepat.",
    estimatedMinutes: 3,
    prerequisites: [
      "Minimal sudah ada satu proyek atau aktivitas yang tercatat di portofolio proyek.",
    ],
    guardrails: [
      "Semua perubahan data di WM-Toolkit tersimpan permanen di Riwayat audit sebagai bukti pemeriksaan internal.",
    ],
    actions: [
      "Buka menu Dasbor untuk memantau KPI ringkas, jalur barang dan jasa, jadwal Gantt, serta status EWS.",
      "Periksa menu Notifikasi dan EWS secara rutin untuk menindaklanjuti proyek terlambat, persetujuan AFCE tertunda, dan pengingat tenggat.",
      "Buka menu Laporan (/reports) yang memiliki 4 tab (Portofolio dan anggaran, Ringkasan proyek WM, Laporan mingguan, dan Matriks progres mingguan), atur filter PT, kebun, status, atau periode, lalu unduh laporan dalam format Excel (.xlsx), CSV, atau PDF.",
    ],
    actionLabel: () => "Buka halaman laporan",
    resolveHref: () => "/reports",
    detectCompleted: () => false,
  },
];

export const ONBOARDING_GLOSSARY: GlossaryItem[] = [
  {
    term: "AFCE",
    fullName: "Authorization for Capital Expenditure",
    category: "Otorisasi",
    description:
      "Dokumen persetujuan anggaran belanja modal di SAP. Di WM-Toolkit, persetujuan AFCE dicatat manual sesuai bukti SAP hingga berstatus Disetujui.",
  },
  {
    term: "Matriks persetujuan",
    fullName: "Matriks persetujuan berjenjang AFCE",
    category: "Otorisasi",
    description:
      "Aturan persetujuan berjenjang hingga 9 level jabatan yang diatur Admin berdasarkan nilai investasi AFCE.",
  },
  {
    term: "WBS",
    fullName: "Work Breakdown Structure (Item pekerjaan)",
    category: "Pelaksanaan",
    description:
      "Rincian item pekerjaan fisik dan material pendukung dengan total bobot 100%. Progres material dihitung otomatis, sedangkan progres fisik dicatat manual.",
  },
  {
    term: "BOQ",
    fullName: "Bill of Quantity",
    category: "Pelaksanaan",
    description:
      "Daftar rincian volume, satuan, dan harga satuan teknis dari survei lapangan sebagai acuan pekerjaan proyek.",
  },
  {
    term: "PR",
    fullName: "Purchase Requisition",
    category: "Jalur Barang",
    description:
      "Dokumen permintaan pengadaan barang pada item WBS non-fisik yang terhubung ke nomor PR SAP. Satu PR bisa diturunkan menjadi beberapa PO.",
  },
  {
    term: "Evaluasi vendor",
    fullName: "Penilaian rekanan jalur barang",
    category: "Jalur Barang",
    description:
      "Catatan hasil penilaian supplier pada suatu PR. Status Direkomendasikan wajib ada sebelum Anda dapat membuat PO.",
  },
  {
    term: "PO",
    fullName: "Purchase Order",
    category: "Jalur Barang",
    description:
      "Dokumen pemesanan barang kepada supplier rekanan yang memuat daftar material, volume, harga, dan progres penerimaan.",
  },
  {
    term: "GR",
    fullName: "Goods Receipt",
    category: "Jalur Barang",
    description:
      "Catatan penerimaan fisik barang per item material di gudang atau kebun. Penerimaan bisa dicatat bertahap sesuai pengiriman.",
  },
  {
    term: "BAST",
    fullName: "Berita Acara Serah Terima Barang",
    category: "Jalur Barang",
    description:
      "Dokumen resmi serah terima barang antara pengirim dan pihak kebun untuk menyelesaikan pengiriman PO.",
  },
  {
    term: "USPK",
    fullName: "Usulan Surat Perintah Kerja",
    category: "Jalur Jasa",
    description:
      "Dokumen usulan pekerjaan fisik untuk kontraktor atau Swakelola yang memuat ruang lingkup, target volume, satuan, nilai, dan jadwal.",
  },
  {
    term: "Swakelola",
    fullName: "Pelaksanaan internal kebun (tanpa kontraktor)",
    category: "Jalur Jasa",
    description:
      "Pilihan pelaksana internal kebun pada formulir USPK agar pekerjaan swadaya tetap memiliki target volume dan satuan resmi.",
  },
  {
    term: "Evaluasi teknis",
    fullName: "Penilaian kelayakan teknis rekanan jasa",
    category: "Jalur Jasa",
    description:
      "Catatan verifikasi kelayakan teknis kontraktor pada USPK oleh evaluator sebelum SPK resmi diterbitkan.",
  },
  {
    term: "SPK",
    fullName: "Surat Perintah Kerja",
    category: "Jalur Jasa",
    description:
      "Kontrak resmi pelaksanaan jasa lapangan dengan rasio satu USPK untuk satu SPK. SPK menjadi acuan utama target volume progres.",
  },
  {
    term: "Kurva-S",
    fullName: "Grafik perbandingan rencana dan realisasi kumulatif",
    category: "Pelaksanaan",
    description:
      "Grafik mingguan yang membandingkan rencana baseline WBS fisik dengan akumulasi realisasi volume harian dan mingguan.",
  },
  {
    term: "EWS",
    fullName: "Early Warning System",
    category: "Sistem",
    description:
      "Indikator keterlambatan jadwal proyek yang dihitung dari selisih hari terhadap tanggal target selesai.",
  },
  {
    term: "Recycle Bin",
    fullName: "Arsip pemulihan data terhapus",
    category: "Sistem",
    description:
      "Tempat penampungan sementara bagi proyek, AFCE, PR, PO, USPK, atau SPK yang dihapus agar bisa dipulihkan kembali.",
  },
];

export const ONBOARDING_FAQ: GuideFaqItem[] = [
  {
    id: "faq-sap-manual",
    question:
      "Apakah persetujuan AFCE di WM-Toolkit otomatis mengubah status di SAP?",
    answer:
      "Tidak. WM-Toolkit hanya mencatat dan memantau operasional proyek. Persetujuan resmi tetap diproses di SAP, lalu PIC atau Approver mencatat nomor dan bukti SAP di tab Otorisasi AFCE.",
    relatedStepId: "afce-approval",
  },
  {
    id: "faq-locked-buttons",
    question:
      "Mengapa tombol tambah PR, buat USPK, dan input progres tidak bisa diklik?",
    answer:
      "Sistem mengunci pengadaan dan input progres hingga AFCE proyek berstatus Disetujui. Periksa tab Otorisasi AFCE untuk memastikan semua level wajib sudah tercatat disetujui.",
    relatedStepId: "afce-approval",
  },
  {
    id: "faq-po-guardrail",
    question:
      "Mengapa tombol Buat PO masih nonaktif padahal PR sudah dicatat?",
    answer:
      "Sistem mewajibkan minimal satu catatan evaluasi vendor pada PR dengan hasil Direkomendasikan sebelum Anda dapat menerbitkan PO.",
    relatedStepId: "goods-track",
  },
  {
    id: "faq-parallel-tracks",
    question:
      "Apakah satu proyek bisa menjalankan jalur barang dan jalur jasa bersamaan?",
    answer:
      "Ya. Setelah AFCE disetujui, Anda dapat mencatat pengadaan material di sub-tab Jalur barang sekaligus mengelola kontrak di sub-tab Jalur jasa.",
    relatedStepId: "goods-track",
  },
  {
    id: "faq-gr-vs-bast",
    question:
      "Apa perbedaan pencatatan Goods Receipt (GR) dan Berita Acara Serah Terima (BAST)?",
    answer:
      "GR mencatat jumlah barang yang diterima per item di gudang atau kebun secara bertahap. BAST mencatat dokumen resmi serah terima seluruh barang PO antara pengirim dan pihak kebun.",
    relatedStepId: "goods-track",
  },
  {
    id: "faq-soft-delete",
    question:
      "Bagaimana jika proyek, AFCE, PR, PO, USPK, atau SPK tidak sengaja terhapus?",
    answer:
      "Semua data utama masuk ke arsip pemulihan terlebih dahulu saat dihapus. Anda dapat memulihkan proyek dari tab Recycle Bin, atau menampilkan arsip dokumen lewat tombol tampilkan arsip di halaman proyek.",
    relatedStepId: "execution-progress",
  },
  {
    id: "faq-gdrive-mention",
    question:
      "Bagaimana cara melampirkan berkas (Cloudflare R2 / Google Drive) dan menyebut rekan tim di proyek?",
    answer:
      "Buka detail proyek lalu klik tombol Berkas dan diskusi di bagian atas. Gunakan penyimpanan hybrid pada tab Berkas digital untuk mengunggah berkas langsung ke Cloudflare R2 atau menautkan berkas Google Drive, lalu gunakan tab Komentar untuk menyebut rekan tim dengan @mention.",
    relatedStepId: "execution-progress",
  },
  {
    id: "faq-physical-only-progress",
    question:
      "Mengapa item pengadaan material tidak muncul di formulir input progres fisik?",
    answer:
      "Formulir input progres hanya memuat item pekerjaan fisik. Progres item material diperbarui otomatis oleh sistem berdasarkan catatan PO, GR, dan BAST di jalur barang.",
    relatedStepId: "execution-progress",
  },
  {
    id: "faq-need-uspk-before-progress",
    question:
      "Mengapa input progres fisik terkunci dengan pesan wajib USPK atau SPK?",
    answer:
      "Semua item pekerjaan fisik, termasuk Swakelola, wajib memiliki USPK atau SPK terlebih dahulu di sub-tab Jalur jasa. Target volume dan satuan dari dokumen tersebut menjadi acuan perhitungan progres.",
    relatedStepId: "service-track",
  },
  {
    id: "faq-unified-daily-weekly-scurve",
    question:
      "Apakah volume dari input harian perlu dimasukkan ulang pada laporan mingguan?",
    answer:
      "Tidak perlu. Input harian dan mingguan memakai satu sumber volume yang sama dan langsung membentuk grafik Kurva-S. Gunakan dialog mingguan hanya saat menambah volume baru atau melampirkan laporan mingguan.",
    relatedStepId: "execution-progress",
  },
];
