# Laporan Audit Kode & Arsitektur WM-Toolkit

> **Pembaruan Terakhir:** Desember 2026  
> **Aplikasi:** WM-Toolkit (Pencatatan & Monitoring Proyek Teknis Perkebunan Kelapa Sawit)  
> **Teknologi Utama:** Next.js 15.1.0 (App Router), React 19, TypeScript 5.7, Tailwind CSS 3.4, Radix UI + Semantic Design Tokens, Prisma 7 (`@prisma/adapter-pg`), PostgreSQL (Neon), NextAuth v5, Cloudflare R2 + Google Drive API, Recharts 2.15, `jspdf`, `docx`, Sonner  
> **Status Kualitas & CI:** Terverifikasi oleh GitHub Actions CI (Node `24.x`, `pnpm` 12) meliputi `prisma:generate`, `typecheck`, `lint`, `test` (24 suite unit test), dan `build` (36 halaman App Router, 3 error/404 boundary, 5 loading skeleton, serta 7 API routes).

---

## Ringkasan Eksekutif

WM-Toolkit merupakan aplikasi **Full-Stack Production-Ready** yang dibangun di atas PostgreSQL + Prisma 7 ORM (`34` model, `11` enum), Server Actions Next.js tervalidasi Zod + RBAC 4 peran (`ADMIN`, `PIC`, `APPROVER`, `VIEWER`), autentikasi sesi NextAuth v5 (Credentials + `bcryptjs`, JWT 8 jam), penyimpanan berkas hybrid **Cloudflare R2 (default presigned URL hingga 15 MB) + Google Drive API**, dan endpoint Vercel Cron `/api/cron/check-deadlines`.

Pembaruan besar antarmuka dan arsitektur hingga Desember 2026 mencakup:
1. **Isolasi Akses PT, Konkurensi, & Pengamanan Sistem:** Pembatasan akses fail-closed per PT (`assignedCompanyIds`), kepemilikan PIC, penguncian baris transaksi (`SELECT ... FOR UPDATE`), rate limiting login/upload, CSP & Security Headers global di `next.config.ts`, dan `Server-Timing` observability.
2. **Pemecahan State Klien & Optimasi Performa:** Pemecahan `AppStateProvider` menjadi 5 domain context (`src/context/domains/`), sinkronisasi multi-tab (`BroadcastChannel`), indeks database non-destruktif, serta dynamic import pada seluruh grafik Recharts dan `UnifiedGantt`.
3. **Pelaporan 3 Tab & Ekspor Lengkap:** Penambahan submenu dan tab `/reports` (`Portofolio & Anggaran`, `Summary Project WM`, dan `Weekly Report` / `Weekly Outlook`) dengan filter Multi-PT serta ekspor Excel (`.xlsx`), CSV, PNG (unduh/salin), dan PDF berbasis PNG capture (`jsPDF`), plus unduh Lembar Persetujuan Proyek (PDF & DOCX).
4. **Peningkatan UI/UX Menyeluruh:** Redesign halaman `/login` dengan kartu editorial ilustrasi lahan gambut, perombakan `/settings` menjadi 5 sub-tab terkelompok, peningkatan komponen shared di seluruh 9 sub-modul `/master-data/*`, vertical milestone timeline AFCE scrollable + `Salin Gambar`, dan BAST Pekerjaan Jasa (`PHO`/`FHO`).

---

## 1. Pemetaan Rute App Router & API

Hasil pemeriksaan struktur `src/app/` mencatat **36 halaman (`page.tsx`)**, **3 error/404 boundary**, **5 loading skeleton (`loading.tsx`)**, serta **7 API routes (`route.ts`)**:

### A. Halaman Aplikasi (`36 page.tsx`)

| No | Path Rute | Berkas Sumber | Fungsi & Deskripsi Fitur |
|---|---|---|---|
| **1** | `/` | `src/app/page.tsx` | Entry point utama aplikasi; mengarahkan ke `/dashboard` atau `/login`. |
| **2** | `/login` | `src/app/login/page.tsx` | Halaman autentikasi dengan kartu editorial ilustrasi lahan gambut, validasi inline email/sandi, toggle tema, dan rate limit login. |
| **3** | `/dashboard` | `src/app/dashboard/page.tsx` | Pusat Komando 3 Tab (`Ringkasan`, `Linimasa Gantt`, `Audit Log`) lengkap dengan filter wilayah/status, dual-track pipeline, `UnifiedGantt`, 4 modul workstation, dan Audit Log Viewer. |
| **4** | `/notifications` | `src/app/notifications/page.tsx` | Pusat Notifikasi & Alarm EWS (filter kategori, KPI peringatan, tandai dibaca, pemicu manual cron khusus `ADMIN`). |
| **5** | `/reports` | `src/app/reports/page.tsx` | Hub Pelaporan 3 Tab (`Portofolio & Anggaran`, `Summary Project WM`, `Weekly Report`) dengan filter Multi-PT, drawer edit inline, serta ekspor Excel/CSV/PNG/PDF. |
| **6** | `/guide` | `src/app/guide/page.tsx` | Halaman Panduan Operasional & Onboarding PIC interaktif 7 tahap lengkap dengan peta cabang pengadaan. |
| **7** | `/settings` | `src/app/settings/page.tsx` | Hub Pengaturan 5 Sub-Tab terkelompok (`Profil Pengguna`, `Keamanan & Akses`, `Tampilan & Antarmuka`, `Notifikasi & Peringatan`, `Pemeliharaan Sistem` khusus Admin). |
| **8** | `/workspace` | `src/app/workspace/page.tsx` | Portofolio Proyek dengan tampilan `Daftar`, `Papan Status`, dan `Linimasa`, `SlideOverDrawer` preview cepat, filter multi-kriteria, dan `Recycle Bin`. |
| **9** | `/workspace/new` | `src/app/workspace/new/page.tsx` | Wizard Pembuatan Proyek Baru (4 langkah: Identitas & Multi-Lokasi, Jadwal Baseline, WBS 100%, serta Inisiasi AFCE). |
| **10** | `/master-data` | `src/app/master-data/page.tsx` | Hub Master Data khusus `ADMIN` berisi ringkasan metrik dan pintasan ke 9 sub-modul tata kelola. |
| **11** | `/master-data/locations` | `src/app/master-data/locations/page.tsx` | Pengelolaan struktur lokasi 4 tab: Wilayah (`Region`), Perusahaan (`Company`), Kebun (`Estate`), dan Blok/Afdeling (`Block`). |
| **12** | `/master-data/materials` | `src/app/master-data/materials/page.tsx` | Katalog material konstruksi dan sipil beserta kode SAP, satuan standar, dan harga patokan. |
| **13** | `/master-data/suppliers` | `src/app/master-data/suppliers/page.tsx` | Direktori rekanan vendor/kontraktor (kode, NPWP, kontak, kategori bidang, dan rating). |
| **14** | `/master-data/project-categories` | `src/app/master-data/project-categories/page.tsx` | Klasifikasi bidang pekerjaan proyek kebun (Bangunan Air, Jalan & Jembatan, Infrastruktur Emplasmen, Konservasi). |
| **15** | `/master-data/project-types` | `src/app/master-data/project-types/page.tsx` | Pengelompokan tipe proyek (Fisik/Konstruksi, Pengadaan Material, Gabungan). |
| **16** | `/master-data/procurement-types` | `src/app/master-data/procurement-types/page.tsx` | Parameter klasifikasi metode pengadaan (Tender Terbuka, Tender Terbatas, Swakelola, Pembelian Langsung). |
| **17** | `/master-data/approval-matrix` | `src/app/master-data/approval-matrix/page.tsx` | Konfigurasi matriks persetujuan berjenjang 9 level berdasarkan batas nilai anggaran. |
| **18** | `/master-data/rbac` | `src/app/master-data/rbac/page.tsx` | Ringkasan dan matriks kapabilitas kontrol akses berbasis peran (`ADMIN`, `PIC`, `APPROVER`, `VIEWER`). |
| **19** | `/master-data/users` | `src/app/master-data/users/page.tsx` | Manajemen akun pengguna, peran otorisasi, penugasan PT (`assignedCompanyIds`), reset kata sandi, dan status aktif. |
| **20** | `/workspace/[projectId]` | `src/app/workspace/[projectId]/page.tsx` | Primary Hub 1: Ringkasan Proyek (`SmartActionStepper`, `ApprovalSheetDownloadButton`, metrik anggaran & progres, log terbaru). |
| **21** | `/workspace/[projectId]/afce` | `src/app/workspace/[projectId]/afce/page.tsx` | Primary Hub 2: Otorisasi AFCE (timeline vertikal `AFCEStepper` + `Salin Gambar`, riwayat approval, dialog catat SAP). |
| **22** | `/workspace/[projectId]/procurement` | `src/app/workspace/[projectId]/procurement/page.tsx` | Primary Hub 3: Pengadaan & Kontrak Terpadu (`?track=barang` PR/Vendor Eval/PO/GR/BAST Barang dan `?track=jasa` USPK/Eval Teknis/SPK/BAST Jasa PHO-FHO). |
| **23** | `/workspace/[projectId]/execution` | `src/app/workspace/[projectId]/execution/page.tsx` | Primary Hub 4: Pelaksanaan & Progres Terpadu (Kurva-S, log Harian/Mingguan kolam volume tunggal, WBS, Jadwal Gantt & Adendum, BOQ). |
| **24** | `/workspace/[projectId]/documents` | `src/app/workspace/[projectId]/documents/page.tsx` | Repositori dokumen proyek (unggah Cloudflare R2 / Google Drive dan penautan URL Drive). |
| **25** | `/workspace/[projectId]/comments` | `src/app/workspace/[projectId]/comments/page.tsx` | Halaman diskusi dan komentar proyek dengan autokomplet `@mention`. |
| **26** | `/workspace/[projectId]/history` | `src/app/workspace/[projectId]/history/page.tsx` | Halaman linimasa riwayat dan jejak audit tingkat proyek. |
| **27-36** | `/workspace/[projectId]/{pr, po, services, uspk, technical-evaluation, spk, progress, schedule, survey-boq, work-items}` | `src/app/workspace/[projectId]/*/page.tsx` | 10 Server Component redirect menuju hub kanonik `/procurement` (`?track=barang` atau `?track=jasa`) dan `/execution` (`?tab=progress|schedule|boq|wbs`). |

### B. Error Boundaries, Loading Skeletons, & API Routes
- **Error & 404 Boundaries (3):** `src/app/error.tsx`, `src/app/global-error.tsx`, `src/app/not-found.tsx`.
- **Loading Skeletons (5):** `src/app/loading.tsx`, `src/app/dashboard/loading.tsx`, `src/app/workspace/loading.tsx`, `src/app/reports/loading.tsx`, `src/app/master-data/loading.tsx`.
- **API Routes (7):**
  - `/api/auth/[...nextauth]` (`src/app/api/auth/[...nextauth]/route.ts`) - NextAuth v5 Credentials handler.
  - `/api/health` (`src/app/api/health/route.ts`) - Ping database (`SELECT 1`) + `Server-Timing`.
  - `/api/cron/check-deadlines` (`src/app/api/cron/check-deadlines/route.ts`) - Cron harian `0 1 * * *` (cek proyek terlambat, AFCE tertunda, `poDeadlineDate`, `materialDeadlineDate`, sinkronisasi `ewsStatus`, batch notifikasi deduplikasi 24 jam).
  - `/api/upload/presign` (`src/app/api/upload/presign/route.ts`) - Pembuat Presigned PUT URL Cloudflare R2 (maks 15 MB, rate limit 30/5m).
  - `/api/upload` (`src/app/api/upload/route.ts`) - Upload server proxy (Google Drive API atau fallback R2) dengan validasi magic bytes.
  - `/api/files/[fileId]/preview` (`src/app/api/files/[fileId]/preview/route.ts`) - Inline preview aman dengan `ETag` / `304 Not Modified` dan otorisasi PT.
  - `/api/files/[fileId]/download` (`src/app/api/files/[fileId]/download/route.ts`) - Otorisasi PT; `307` redirect ke Presigned GET URL 60 detik untuk R2 atau stream proxy untuk Google Drive.

---

## 2. Struktur Komponen Repositori

Komponen antarmuka tersusun modular di bawah `src/components/`:
- **`layout/` (4):** `app-layout-shell.tsx`, `app-sidebar.tsx` (dengan submenu lipat *Laporan* 3 tab & *Master Data*), `app-topbar.tsx`, `global-search.tsx` (`Ctrl+K`).
- **`dashboard/` (7):** `dashboard-filter-bar.tsx`, `pipeline-status-bar.tsx`, `unified-gantt.tsx` (lazy loaded, 1 overlay grid bersama), `dashboard-widgets.tsx`, `audit-log-viewer.tsx`, `audit-log-detail-dialog.tsx`, `kpi-card.tsx`.
- **`workspace/` (9):** `approval-sheet-download-button.tsx`, `collaboration-drawer.tsx`, `project-closing-dialog.tsx`, `schedule-gantt-matrix.tsx`, `schedule-revision-dialog.tsx`, `smart-action-stepper.tsx`, `workspace-preview-drawer.tsx`, `workspace-progress-tab.tsx`, `workspace-recycle-bin-dialogs.tsx`.
- **`afce/` (4):** `afce-action-dialog.tsx`, `afce-create-dialog.tsx`, `afce-edit-dialog.tsx`, `afce-stepper.tsx` (vertical milestone timeline + `Salin Gambar`).
- **`procurement/` (5):** `pr-record-dialog.tsx`, `vendor-evaluation-dialog.tsx`, `po-create-dialog.tsx`, `gr-receipt-dialog.tsx`, `goods-handover-dialog.tsx`.
- **`services/` (4):** `uspk-create-dialog.tsx` (kontraktor / `Swakelola`), `technical-evaluation-dialog.tsx`, `spk-create-dialog.tsx`, `service-handover-dialog.tsx` (`PHO` / `FHO`).
- **`progress/` (4):** `daily-progress-dialog.tsx`, `weekly-progress-dialog.tsx`, `progress-log-tables.tsx`, `scurve-chart.tsx` (lazy loaded).
- **`reports/` (11):** `portfolio-filter-bar.tsx`, `portfolio-executive-summary.tsx`, `portfolio-charts.tsx` (lazy loaded), `portfolio-detail-table.tsx`, `wm-summary-table.tsx`, `wm-summary-edit-drawer.tsx`, `weekly-outlook-summary.tsx`, `weekly-outlook-charts.tsx` (lazy loaded), `weekly-outlook-table.tsx`, `weekly-attention-table.tsx`, `weekly-outlook-edit-drawer.tsx`.
- **`master-data/` (11):** `classification-master-view.tsx`, `locations-regions-tab.tsx`, `locations-companies-tab.tsx`, `locations-estates-tab.tsx`, `locations-blocks-tab.tsx`, `master-data-delete-dialog.tsx`, `master-data-form-field.tsx`, `master-data-page-header.tsx`, `master-data-row-actions.tsx`, `master-data-toolbar.tsx`, `index.ts`.
- **`settings/` (5):** `profile-tab.tsx`, `security-access-tab.tsx`, `appearance-schedule-tab.tsx`, `notifications-tab.tsx`, `maintenance-danger-tab.tsx`.
- **`onboarding/` (3):** `onboarding-checklist-banner.tsx`, `onboarding-welcome-dialog.tsx`, `workflow-branch-map.tsx`.
- **`comments/` & `documents/` (5):** `comment-form.tsx`, `comment-list.tsx`, `mention-picker.tsx`, `gdrive-link-dialog.tsx`, `gdrive-upload-dialog.tsx`.
- **`shared/` (13):** `afce-budget-bar.tsx`, `attachment-preview.tsx`, `avatar-group.tsx`, `avatar-picker-dialog.tsx`, `compact-table.tsx`, `currency-text.tsx`, `empty-state.tsx`, `priority-flag.tsx`, `slide-over-drawer.tsx`, `status-badge.tsx`, `status-pill.tsx`, `theme-toggle.tsx`, `index.ts`.
- **`ui/` (22):** `avatar`, `badge`, `button`, `card`, `command`, `date-picker-input`, `dialog`, `dropdown-menu`, `input`, `multi-select-popover`, `popover`, `progress`, `searchable-select`, `select`, `separator`, `sheet`, `switch`, `table`, `tabs`, `textarea`, `timeline`, `tooltip`.

---

## 3. State Management, Persistensi, & Seed Data Terkini

Aplikasi berjalan penuh pada persistensi **PostgreSQL + Prisma 7 ORM** (bukan `localStorage` dataset mock):
- **State Server & Scoping:** Dihidrasi via `getInitialAppStateAction` dan `src/server/state/` (`scoping.ts`, `slices.ts`, `mappers.ts`, `pure-helpers.ts`) dengan isolasi PT fail-closed.
- **Pemecahan Context Klien (`src/context/`):** `AppStateProvider` di `src/context/app-state-context.tsx` membungkus 5 domain context terisolasi di `src/context/domains/` agar re-render terfokus:
  - `master-data-context.tsx`
  - `user-ui-context.tsx`
  - `projects-workflow-context.tsx`
  - `notifications-context.tsx`
  - `project-collaboration-context.tsx`
- **Sinkronisasi & Preferensi UI Ringan:**
  - `src/context/domains/sync-channel.ts` menyinkronkan perubahan data lintas tab browser via `BroadcastChannel` (`SYNC_CHANNEL_NAME`) dan fallback storage (`SYNC_STORAGE_KEY`).
  - `STORAGE_KEY = "wm_toolkit_prefs_v2"` hanya menyimpan preferensi UI ringan (bukan data transaksi).
  - `src/context/onboarding-context.tsx` mengelola status onboarding 7 langkah per pengguna (`User.onboardingState`).
- **Seed Data Produksi & Demo:**
  - `prisma/seed.ts` (`pnpm run db:seed`) untuk akun Administrator dan data induk awal.
  - `scripts/seed-demo-projects.ts` (`pnpm run db:seed:demo` atau tombol di tab *Pemeliharaan Sistem*) untuk mengisi 8 proyek demo perkebunan sawit realistis beserta data pengadaan/progres lengkap, dilengkapi aksi hapus data demo & reset ke produksi kosong khusus `ADMIN`.

---

## 4. Alur Navigasi Antar Halaman

```mermaid
flowchart TD
    Start["Kunjungan /"] -->|Redirect Otomatis| Target["/login atau /dashboard"]

    subgraph MainFlow ["Navigasi Operasional Utama"]
        Target --> Dashboard["/dashboard (3 Tab: Ringkasan, Linimasa Gantt, Audit Log)"]
        Target --> Notifications["/notifications (Alarm EWS & Trigger Cron Admin)"]
        Target --> Reports["/reports (3 Tab: Portofolio, Summary Project WM, Weekly Report)"]
        Target --> Guide["/guide (Onboarding PIC 7 Tahap)"]
    end

    subgraph WorkspaceFlow ["Portofolio & Ruang Kerja Proyek"]
        WorkspaceList["/workspace (Daftar, Papan Status, Linimasa, Recycle Bin)"] -->|Tambah Proyek| Wizard["/workspace/new (Wizard 4 Langkah)"]
        WorkspaceList -->|Klik Proyek| ProjectLayout["/workspace/[projectId] (4 Primary Tabs + Collaboration Drawer)"]
        ProjectLayout --> TabOverview["Ringkasan & Lembar Persetujuan PDF/DOCX"]
        ProjectLayout --> TabAFCE["Otorisasi AFCE (Timeline + Salin Gambar)"]
        ProjectLayout --> TabProcurement["Pengadaan (Barang: PR->PO->GR->BAST | Jasa: USPK->SPK->PHO/FHO)"]
        ProjectLayout --> TabExecution["Pelaksanaan (Kurva-S, Harian/Mingguan, WBS, Gantt, BOQ)"]
        ProjectLayout -->|Sheet| Drawer["Collaboration Drawer (Komentar, Cloudflare R2 / Google Drive, Audit)"]
    end

    subgraph AdminAndSettings ["Master Data & Pengaturan"]
        MasterData["/master-data (9 Sub-Modul termasuk Lokasi 4 Tab & RBAC)"]
        Settings["/settings (5 Sub-Tab: Profil, Keamanan, Tampilan, Notifikasi, Pemeliharaan Admin)"]
    end
```

---

## 5. Matriks Kesiapan Fitur (MVP & Pengembangan Lanjutan)

| Kode | Fitur | Status Implementasi | Keterangan Evaluasi Implementasi |
|---|---|---|---|
| **F1** | CRUD Proyek, WBS, BOQ, Jadwal, & Progres | Terimplementasi Penuh | Wizard 4 langkah, multi-lokasi, WBS 100%, BOQ, Adendum Jadwal, kolam volume Harian/Mingguan terpadu, Soft Delete/Restore, serta `ProjectClosingDialog`. |
| **F2** | Approval AFCE Manual berbasis SAP | Terimplementasi Penuh | Matriks 9 level (`WM` s/d `Chairman`), status 5 varian (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `NEED_REVISION`, `REJECTED`), timeline vertikal + `Salin Gambar`, dan Lembar Persetujuan PDF/DOCX. |
| **F3** | Jalur Barang (`PR -> Vendor Eval -> PO -> GR -> BAST`) | Terimplementasi Penuh | Guardrail PR `Released` + Evaluasi `RECOMMENDED` sebelum PO, PO multi-item, GR parsial/penuh, BAST Barang, dan progres item Material otomatis. |
| **F4** | Jalur Jasa (`USPK -> Eval Teknis -> SPK -> Fisik -> PHO/FHO`) | Terimplementasi Penuh | Dukungan kontraktor master dan `Swakelola`, guardrail 1:1 USPK-SPK, input progres fisik terikat target SPK/USPK, dan `ServiceHandover` (`PHO`/`FHO`). |
| **F5** | Komentar & Mention Pengguna | Terimplementasi Penuh | Autokomplet `@mention` (maks 20), hapus komentar berizin pemilik/Admin, tersedia di `CollaborationDrawer` dan `/comments`. |
| **F6** | Penyimpanan Berkas Cloud (R2 + Google Drive) | Terimplementasi Penuh | Cloudflare R2 presigned upload (maks 15 MB), unduhan `307` redirect, preview `ETag`/304, fallback Google Drive `/api/upload`, dan tautan Drive dengan otorisasi per PT. |
| **F7** | Notifikasi & Reminder EWS | Terimplementasi Penuh | Halaman `/notifications`, dropdown Topbar, preferensi per tipe, dan `/api/cron/check-deadlines` (terlambat, AFCE tertunda, tenggat PR/PO, deduplikasi 24 jam). |
| **F8** | Pencarian, Filter, Sorting, Pagination | Terimplementasi Penuh | Global Search `Ctrl+K` terisolasi PT, filter multi-PT/kebun/status/tanggal, sorting `CompactTable`, dan pagination di Audit Log Viewer. |
| **F9** | Dashboard & Laporan (`Portofolio`, `Summary WM`, `Weekly Report`) | Terimplementasi Penuh | `/dashboard` 3 tab + `/reports` 3 tab dengan filter Multi-PT, grafik Recharts lazy-loaded, dan ekspor `.xlsx`, CSV, PNG, serta PDF berbasis PNG capture (`jsPDF`). |
| **F10** | Audit Log Immutable | Terimplementasi Penuh | Mencatat 8 jenis aksi pada 20 tipe entitas beserta JSON diff; akses penuh khusus `ADMIN`. |
| **AUTH** | Autentikasi, RBAC 4 Peran, & Keamanan | Terimplementasi Penuh | NextAuth v5 (JWT 8 jam), `ADMIN`/`PIC`/`APPROVER`/`VIEWER`, isolasi PT fail-closed, rate limiting login/upload, dan Security Headers + CSP. |

---

## 6. Status Penyelesaian Kesenjangan Teknis (Resolution Log)

| No | Kategori Perbaikan | Kondisi Awal | Status Saat Ini | Detail Implementasi Terkini |
|---|---|---|---|---|
| 1 | Database & Persistensi | Simulasi `localStorage` | Selesai | PostgreSQL (Neon) + Prisma 7 (`34` model, `11` enum) dengan indeks non-destruktif dan `SELECT ... FOR UPDATE`. |
| 2 | Autentikasi, Sesi, & RBAC | Login lokal & guard UI klien | Selesai | NextAuth v5 Credentials + `bcryptjs`, `middleware.ts`, 4 peran RBAC, isolasi PT `assignedCompanyIds`, dan kepemilikan PIC. |
| 3 | Penyimpanan Berkas Cloud | Simulasi lokal | Selesai | Hybrid **Cloudflare R2** (presigned upload hingga 15 MB, unduhan `307`, preview `ETag`/304) + **Google Drive API** fail-fast. |
| 4 | Vercel Cron & Observabilitas | Simulasi di browser | Selesai | `/api/cron/check-deadlines` (batch bebas N+1, deduplikasi 24 jam, `CRON_SECRET` `timingSafeEqual`) + `Server-Timing` (`perf-logger.ts`). |
| 5 | Optimasi State & Bundel | Context tunggal besar | Selesai | Pemecahan `AppStateProvider` ke 5 domain context (`src/context/domains/`), `BroadcastChannel` multi-tab sync, dan `next/dynamic` grafik/Gantt. |
| 6 | Pelaporan & Ekspor Resmi | Ekspor tabel dasar | Selesai | 3 tab `/reports` + Multi-PT + ekspor `.xlsx`, CSV, PNG capture, PDF berbasis PNG capture (`jsPDF`), serta Lembar Persetujuan PDF/DOCX. |

---

## 7. Analisis Risiko Operasional & Mitigasi

1. **Kepadatan Informasi pada Layar Kecil:** Dashboard dan tabel pengadaan memuat banyak kolom operasional. *Mitigasi:* Grid responsif multi-breakpoint, drawer navigasi mobile, scroll horizontal terarah pada `UnifiedGantt` / `CompactTable`, dan filter Multi-PT / kebun / status fokus.
2. **Skalabilitas Query pada Pertumbuhan Data:** Penambahan proyek dan log progres berpotensi memperlambat agregasi. *Mitigasi:* Indeks non-destruktif pada kolom kunci (`companyId`, `deletedAt`, `projectId`, `workItemId`, `logDate`), query batch paralel di `src/server/state/slices.ts`, `O(N+M)` pada `buildWmSummaryReport`, dan pemantauan durasi lewat `Server-Timing`.
3. **Konfigurasi Storage & CORS pada Deployment:** R2 presigned upload memerlukan variabel `R2_*` dan CORS bucket yang sesuai domain deployment. *Mitigasi:* Sediakan panduan lengkap (`docs/CLOUDFLARE-R2-SETUP.md`), skrip verifikasi `scripts/test-r2-storage.ts`, serta fallback Google Drive API (`scripts/test-google-drive.ts`).

---

## 8. Arsitektur Produksi Saat Ini

```
Lapisan Data & Keamanan:
├── PostgreSQL (Neon) + Prisma 7 (34 model, 11 enum, indeks non-destruktif)
├── Transaksi Terkunci (SELECT ... FOR UPDATE) & Soft Delete (Recycle Bin)
├── NextAuth v5 (JWT 8 jam), Rate Limiter (login & upload), CSP & Security Headers
└── Isolasi PT Fail-Closed (assignedCompanyIds) + Kepemilikan PIC + 4 Peran RBAC

Lapisan Bisnis, Storage, & Pelaporan:
├── Server Actions Modular (src/server/actions/projects/*, afce, procurement, services, progress)
├── Cloudflare R2 (default presigned upload 15 MB, download 307, preview ETag/304) + Google Drive API
├── Vercel Cron (/api/cron/check-deadlines) + Server-Timing Observability (perf-logger.ts)
└── Ekspor Klien (xlsx-writer, jsPDF PNG capture, docx, Canvas PNG)

Lapisan Antarmuka & Kualitas:
├── AppStateProvider (5 Domain Contexts) + BroadcastChannel Multi-Tab Sync
├── Hub Terpadu (/dashboard 3 tab, /workspace, /reports 3 tab, /settings 5 tab, /master-data 9 sub-modul, /guide)
├── Semantic Design System (docs/DESIGN.md, Light & Dark Mode WCAG AA, zero AI slop)
└── CI GitHub Actions (Node 24, pnpm 12: prisma:generate, typecheck, lint, 24 unit test, build)
```

---

## 9. Kronologi Pembaruan Pasca-Audit (Desember 2026)

1. **Fase 1 (P0 - Keamanan, RBAC, & Workflow Guardrails):** Isolasi akses per PT (`assignedCompanyIds`), kepemilikan PIC, peran `APPROVER` dan komentar `VIEWER`, validasi MIME + magic bytes upload, proteksi unduhan per PT, Security Headers global, JWT 8 jam, dan proteksi `CRON_SECRET` timing-safe.
2. **Fase 2 (P1 - Konkurensi, Integritas Data, & Ekspor):** Penguncian transaksi `SELECT ... FOR UPDATE`, sinkronisasi timezone WIB, status `"Need Revision"`, pelindung double-submit, proteksi CSV Formula Injection, stripping kontrol XML `.xlsx`, serta Lembar Persetujuan PDF/DOCX.
3. **Fase 3 (P2 - Performa & Optimasi Bundel):** `refreshSeqRef` + sinkronisasi multi-tab `BroadcastChannel`, optimasi `O(N+M)` Summary WM, shared grid overlay `UnifiedGantt`, memoized `GlobalSearch`, dynamic import grafik/Gantt, dan 5 `loading.tsx` skeleton.
4. **Fase 4 (P3 - CI & Pengujian):** Penambahan `pnpm typecheck`, GitHub Actions CI, serta perluasan unit test menjadi **24 berkas pengujian** di `tests/`.
5. **Pembaruan Lanjutan (Desember 2026):** Penambahan indeks database non-destruktif; pemecahan `AppStateContext` ke 5 domain context; modularisasi `actions/projects/` & `state/`; penambahan `rate-limit.ts` & `perf-logger.ts` (`Server-Timing`); redesign `/login`, perombakan `/settings` 5 tab, peningkatan 9 sub-modul `/master-data/*`; penambahan tab `Weekly Report` + filter Multi-PT + ekspor PDF berbasis PNG capture (`jsPDF`); serta penyesuaian CI ke `pnpm` 12 dan Node `24.x`.
