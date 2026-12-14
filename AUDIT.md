# Laporan audit kode dan arsitektur WM-Toolkit

> Pembaruan terakhir: Desember 2026
> Aplikasi: WM-Toolkit (pencatatan dan pemantauan proyek teknis perkebunan kelapa sawit)
> Teknologi utama: Next.js `15.5.29` (App Router), React 19, TypeScript 5.7, Tailwind CSS 3.4, Radix UI dengan Semantic Design Tokens, Prisma `7.10.1` (`@prisma/adapter-pg`), PostgreSQL (Neon), NextAuth v5, Tiptap 3, Cloudflare R2 dan Google Drive API, Recharts 2.15, `jspdf`, `docx`, Sonner
> Status kualitas dan CI: terverifikasi oleh GitHub Actions CI (Node `24.x`, `pnpm` 12) meliputi `pnpm install` (1 kali `prisma generate` lewat `postinstall`), `typecheck`, `typecheck:scripts`, `lint` (ESLint CLI Flat Config dengan `--max-warnings 0` dan `@typescript-eslint/no-unused-vars`), `test` (`44` berkas pengujian, `87` suite, `310` test case), serta `pnpm exec next build` (`37` halaman App Router, `3` error/404 boundary, `5` loading skeleton, dan `7` API routes).

---

## Ringkasan eksekutif

WM-Toolkit berjalan penuh di atas PostgreSQL dan Prisma `7.10.1` ORM (`39` model dan `11` enum), Server Actions Next.js yang tervalidasi Zod serta 4 peran RBAC (`ADMIN`, `PIC`, `APPROVER`, dan `VIEWER`), autentikasi sesi NextAuth v5 (Credentials dan `bcryptjs`, sesi JWT 8 jam), penyimpanan berkas hybrid Cloudflare R2 (default presigned URL hingga 15 MB) dan Google Drive API, serta endpoint Vercel Cron `/api/cron/check-deadlines`.

Pembaruan utama arsitektur dan antarmuka hingga Desember 2026 mencakup:

1. Keamanan akses, penyimpanan, dan rate limiting persisten: pembatasan akses fail-closed per PT (`assignedCompanyIds`), kepemilikan PIC, penguncian baris transaksi (`SELECT ... FOR UPDATE`), tabel `StorageObject` berstatus `PENDING` atau `VERIFIED` untuk otorisasi berkas eksak dan validasi magic bytes objek R2 (termasuk header `.dwg` `AC10`), `User.sessionVersion` untuk pencabutan sesi JWT dengan keluar otomatis pasca ganti kata sandi, tabel `RateLimitBucket` di PostgreSQL untuk pembatasan login (per IP dan per akun), ganti kata sandi, serta akses atau unggah berkas lintas instance, pengaman produksi `ALLOW_PROD_DEMO_RESET` untuk konfirmasi `"HAPUS DATA DEMO"`, `"MUAT DATA DEMO"`, dan `"PRODUKSI"`, CSP dan Security Headers di `next.config.ts`, serta observabilitas `Server-Timing`.
2. Pemecahan state klien dan optimasi performa: pemecahan `AppStateProvider` ke 5 domain context (`src/context/domains/`), sinkronisasi multi-tab (`BroadcastChannel`), indeks database non-destruktif, serta dynamic import pada seluruh grafik Recharts, `UnifiedGantt`, dan `AuditLogViewer`.
3. Pelaporan 4 tab, matriks progres mingguan, dan slide 16:9: penyelarasan 4 tab `/reports` (`Portofolio dan anggaran`, `Ringkasan proyek WM`, `Laporan mingguan`, dan `Matriks progres mingguan` pada `?tab=weekly-matrix`) dengan filter multi-PT, konfigurasi kalender pelaporan di `/master-data/reporting-calendar`, pratinjau deck slide 16:9 (`WeeklySlidePreview`), ekspor Excel (`.xlsx`), CSV, PNG (unduh atau salin per slide maupun semua slide), PDF berbasis PNG capture (`jsPDF`), serta Lembar Persetujuan Proyek (PDF dan DOCX).
4. Kolaborasi komentar Tiptap dan kualitas rekayasa: pembaruan komentar ke editor rich-text Tiptap dengan autokomplet `@mention` pengguna, pemilih referensi nomor dokumen `#`, dan chip navigasi klik-langsung; migrasi ESLint CLI Flat Config (`eslint.config.mjs`), typecheck skrip (`typecheck:scripts`), serta pemindahan konfigurasi seed ke `prisma7.config.ts`.

---

## 1. Pemetaan rute App Router dan API

Struktur `src/app/` memuat 37 halaman (`page.tsx`), 3 error atau 404 boundary, 5 loading skeleton (`loading.tsx`), dan 7 API routes (`route.ts`):

### A. Halaman aplikasi (`37 page.tsx`)

| No | Path rute | Berkas sumber | Fungsi dan deskripsi fitur |
|---|---|---|---|
| 1 | `/` | `src/app/page.tsx` | Titik masuk utama aplikasi; mengarahkan pengguna ke `/dashboard` atau `/login`. |
| 2 | `/login` | `src/app/login/page.tsx` | Halaman masuk dengan kartu editorial ilustrasi lahan gambut, validasi langsung email dan kata sandi, pengatur tema, serta rate limit login. |
| 3 | `/dashboard` | `src/app/dashboard/page.tsx` | Pusat komando 3 tab (`Ringkasan`, `Linimasa Gantt`, dan `Audit Log`) dengan filter wilayah dan status, dual-track pipeline, `UnifiedGantt`, 4 modul workstation, serta Audit Log Viewer. |
| 4 | `/notifications` | `src/app/notifications/page.tsx` | Pusat notifikasi dan peringatan EWS (filter kategori, KPI peringatan, tandai dibaca, serta pemicu manual cron khusus `ADMIN`). |
| 5 | `/reports` | `src/app/reports/page.tsx` | Hub pelaporan 4 tab (`Portofolio dan anggaran`, `Ringkasan proyek WM`, `Laporan mingguan`, dan `Matriks progres mingguan`) dengan filter multi-PT, pemilih periode minggu (MI), drawer edit langsung, deck slide 16:9, serta ekspor Excel, CSV, PNG, dan PDF. |
| 6 | `/guide` | `src/app/guide/page.tsx` | Panduan operasional dan onboarding PIC interaktif 7 tahap lengkap dengan peta cabang pengadaan. |
| 7 | `/settings` | `src/app/settings/page.tsx` | Hub pengaturan 5 sub-tab terkelompok (`Profil pengguna`, `Keamanan dan akses`, `Tampilan dan antarmuka`, `Notifikasi dan peringatan`, serta `Pemeliharaan sistem` khusus Admin). |
| 8 | `/workspace` | `src/app/workspace/page.tsx` | Portofolio proyek dengan tampilan `Daftar`, `Papan status`, dan `Linimasa`, `SlideOverDrawer` pratinjau cepat, filter multi-kriteria, dan `Recycle Bin`. |
| 9 | `/workspace/new` | `src/app/workspace/new/page.tsx` | Wizard pembuatan proyek baru 4 langkah (Identitas dan multi-lokasi, Jadwal baseline, WBS 100%, serta Inisiasi AFCE). |
| 10 | `/master-data` | `src/app/master-data/page.tsx` | Hub Master Data khusus `ADMIN` berisi ringkasan metrik dan pintasan ke 10 sub-modul tata kelola. |
| 11 | `/master-data/locations` | `src/app/master-data/locations/page.tsx` | Pengelolaan struktur lokasi 4 tab: Wilayah (`Region`), Perusahaan (`Company`), Kebun (`Estate`), dan Blok atau Afdeling (`Block`). |
| 12 | `/master-data/materials` | `src/app/master-data/materials/page.tsx` | Katalog material konstruksi dan sipil lengkap dengan kode SAP, satuan standar, dan harga patokan. |
| 13 | `/master-data/suppliers` | `src/app/master-data/suppliers/page.tsx` | Direktori rekanan vendor dan kontraktor (kode, NPWP, kontak, kategori bidang, dan rating). |
| 14 | `/master-data/project-categories` | `src/app/master-data/project-categories/page.tsx` | Klasifikasi bidang pekerjaan proyek kebun (Bangunan air, Jalan dan jembatan, Infrastruktur emplasmen, dan Konservasi). |
| 15 | `/master-data/project-types` | `src/app/master-data/project-types/page.tsx` | Pengelompokan tipe proyek (Fisik atau konstruksi, Pengadaan material, dan Gabungan). |
| 16 | `/master-data/procurement-types` | `src/app/master-data/procurement-types/page.tsx` | Parameter klasifikasi metode pengadaan (Tender terbuka, Tender terbatas, Swakelola, dan Pembelian langsung). |
| 17 | `/master-data/approval-matrix` | `src/app/master-data/approval-matrix/page.tsx` | Konfigurasi matriks persetujuan berjenjang 9 level berdasarkan rentang nominal anggaran. |
| 18 | `/master-data/rbac` | `src/app/master-data/rbac/page.tsx` | Ringkasan dan matriks hak akses berbasis peran (`ADMIN`, `PIC`, `APPROVER`, dan `VIEWER`). |
| 19 | `/master-data/users` | `src/app/master-data/users/page.tsx` | Manajemen akun pengguna, peran otorisasi, penugasan PT (`assignedCompanyIds`), reset kata sandi, dan status aktif. |
| 20 | `/master-data/reporting-calendar` | `src/app/master-data/reporting-calendar/page.tsx` | Konfigurasi siklus hari awal minggu pelaporan serta penamaan dan rentang tanggal minggu per bulan (`ReportingCalendarSetting` dan `ReportingWeekDefinition`). |
| 21 | `/workspace/[projectId]` | `src/app/workspace/[projectId]/page.tsx` | Primary Hub 1: Ringkasan proyek (`SmartActionStepper`, `ApprovalSheetDownloadButton`, metrik anggaran dan progres, serta log terbaru). |
| 22 | `/workspace/[projectId]/afce` | `src/app/workspace/[projectId]/afce/page.tsx` | Primary Hub 2: Otorisasi AFCE (timeline vertikal `AFCEStepper` dengan `Salin Gambar`, riwayat approval, dan dialog pencatatan SAP). |
| 23 | `/workspace/[projectId]/procurement` | `src/app/workspace/[projectId]/procurement/page.tsx` | Primary Hub 3: Pengadaan dan kontrak terpadu (`?track=barang` untuk PR, Evaluasi vendor, PO, GR, dan BAST barang; `?track=jasa` untuk USPK, Evaluasi teknis, SPK, dan BAST jasa PHO atau FHO). |
| 24 | `/workspace/[projectId]/execution` | `src/app/workspace/[projectId]/execution/page.tsx` | Primary Hub 4: Pelaksanaan dan progres terpadu (Kurva-S, log harian dan mingguan dalam satu kolam volume, WBS, Jadwal Gantt dan Adendum, serta BOQ). |
| 25 | `/workspace/[projectId]/documents` | `src/app/workspace/[projectId]/documents/page.tsx` | Repositori dokumen proyek untuk unggah ke Cloudflare R2 atau Google Drive dan penautan URL Drive. |
| 26 | `/workspace/[projectId]/comments` | `src/app/workspace/[projectId]/comments/page.tsx` | Halaman diskusi dan komentar proyek berbasis editor Tiptap dengan autokomplet `@mention` dan pemilih referensi nomor dokumen `#`. |
| 27 | `/workspace/[projectId]/history` | `src/app/workspace/[projectId]/history/page.tsx` | Halaman linimasa riwayat dan jejak audit tingkat proyek. |
| 28 sampai 37 | `/workspace/[projectId]/{pr, po, services, uspk, technical-evaluation, spk, progress, schedule, survey-boq, work-items}` | `src/app/workspace/[projectId]/*/page.tsx` | 10 Server Component redirect menuju hub kanonik `/procurement` (`?track=barang` atau `?track=jasa`) dan `/execution` (`?tab=progress`, `schedule`, `boq`, atau `wbs`). |

### B. Error boundaries, loading skeletons, dan API routes

- Error dan 404 boundaries (`3`): `src/app/error.tsx`, `src/app/global-error.tsx`, dan `src/app/not-found.tsx`.
- Loading skeletons (`5`): `src/app/loading.tsx`, `src/app/dashboard/loading.tsx`, `src/app/workspace/loading.tsx`, `src/app/reports/loading.tsx`, dan `src/app/master-data/loading.tsx`.
- API routes (`7`):
  - `/api/auth/[...nextauth]` (`src/app/api/auth/[...nextauth]/route.ts`) - Handler NextAuth v5 Credentials dan sesi JWT.
  - `/api/health` (`src/app/api/health/route.ts`) - Pemeriksaan database (`SELECT 1`) disertai header `Server-Timing`.
  - `/api/cron/check-deadlines` (`src/app/api/cron/check-deadlines/route.ts`) - Cron harian `0 1 * * *` (cek proyek terlambat, AFCE tertunda, `poDeadlineDate`, `materialDeadlineDate`, sinkronisasi `ewsStatus`, dan notifikasi batch dengan deduplikasi 24 jam).
  - `/api/upload/presign` (`src/app/api/upload/presign/route.ts`) - Pembuat Presigned PUT URL Cloudflare R2 (maksimal 15 MB, rate limit persisten 30 kali per 5 menit, dan pencatatan registri `StorageObject`).
  - `/api/upload` (`src/app/api/upload/route.ts`) - Jalur unggah server proxy (Google Drive API atau fallback R2) dengan validasi magic bytes dan registri `StorageObject`.
  - `/api/files/[fileId]/preview` (`src/app/api/files/[fileId]/preview/route.ts`) - Pratinjau inline aman dengan `ETag` atau `304 Not Modified` dan otorisasi berkas eksak melalui `StorageObject`.
  - `/api/files/[fileId]/download` (`src/app/api/files/[fileId]/download/route.ts`) - Otorisasi berkas eksak melalui `StorageObject`; mengarahkan objek R2 lewat HTTP `307` ke Presigned GET URL 60 detik atau mengalirkan stream Google Drive.

---

## 2. Struktur komponen repositori

Komponen antarmuka tersusun modular di bawah `src/components/`:

- Root provider (`2`): `session-provider.tsx`, `theme-provider.tsx`.
- `layout/` (`4`): `app-layout-shell.tsx`, `app-sidebar.tsx` (dengan submenu lipat `Laporan` 4 tab dan `Master Data` 10 sub-modul), `app-topbar.tsx`, `global-search.tsx` (`Ctrl+K`).
- `dashboard/` (`7`): `dashboard-filter-bar.tsx`, `pipeline-status-bar.tsx`, `unified-gantt.tsx` (lazy loaded, 1 overlay grid bersama), `dashboard-widgets.tsx`, `audit-log-viewer.tsx` (lazy loaded), `audit-log-detail-dialog.tsx`, `kpi-card.tsx`.
- `workspace/` (`9`): `approval-sheet-download-button.tsx`, `collaboration-drawer.tsx`, `project-closing-dialog.tsx`, `schedule-gantt-matrix.tsx`, `schedule-revision-dialog.tsx`, `smart-action-stepper.tsx`, `workspace-preview-drawer.tsx`, `workspace-progress-tab.tsx`, `workspace-recycle-bin-dialogs.tsx`.
- `afce/` (`4`): `afce-action-dialog.tsx`, `afce-create-dialog.tsx`, `afce-edit-dialog.tsx`, `afce-stepper.tsx` (timeline vertikal dan tombol `Salin Gambar`).
- `procurement/` (`5`): `pr-record-dialog.tsx`, `vendor-evaluation-dialog.tsx`, `po-create-dialog.tsx`, `gr-receipt-dialog.tsx`, `goods-handover-dialog.tsx`.
- `services/` (`4`): `uspk-create-dialog.tsx` (kontraktor atau `Swakelola`), `technical-evaluation-dialog.tsx`, `spk-create-dialog.tsx`, `service-handover-dialog.tsx` (`PHO` dan `FHO`).
- `progress/` (`4`): `daily-progress-dialog.tsx`, `weekly-progress-dialog.tsx`, `progress-log-tables.tsx`, `scurve-chart.tsx` (lazy loaded).
- `reports/` (`14`): `portfolio-filter-bar.tsx`, `portfolio-executive-summary.tsx`, `portfolio-charts.tsx` (lazy loaded), `portfolio-detail-table.tsx`, `wm-summary-table.tsx`, `wm-summary-edit-drawer.tsx`, `weekly-outlook-summary.tsx`, `weekly-outlook-charts.tsx` (lazy loaded), `weekly-outlook-table.tsx`, `weekly-attention-table.tsx`, `weekly-outlook-edit-drawer.tsx`, `weekly-slide-preview.tsx` (pratinjau dan ekspor slide 16:9), `weekly-matrix-table.tsx`, `weekly-matrix-edit-drawer.tsx`.
- `master-data/` (`12`): `classification-master-view.tsx`, `locations-regions-tab.tsx`, `locations-companies-tab.tsx`, `locations-estates-tab.tsx`, `locations-blocks-tab.tsx`, `master-data-delete-dialog.tsx`, `master-data-form-field.tsx`, `master-data-page-header.tsx`, `master-data-row-actions.tsx`, `master-data-toolbar.tsx`, `reporting-calendar-manager.tsx`, `index.ts`.
- `settings/` (`5`): `profile-tab.tsx`, `security-access-tab.tsx`, `appearance-schedule-tab.tsx`, `notifications-tab.tsx`, `maintenance-danger-tab.tsx`.
- `onboarding/` (`3`): `onboarding-checklist-banner.tsx`, `onboarding-welcome-dialog.tsx`, `workflow-branch-map.tsx`.
- `notifications/` (`1`): `notification-center.tsx`.
- `comments/` (`5`): `comment-content.tsx` (renderer rich-text dan chip navigasi dokumen), `comment-form.tsx` (editor Tiptap), `comment-list.tsx`, `document-suggestion-popover.tsx` (pemilih referensi dokumen `#`), `mention-suggestion-popover.tsx` (pemilih `@mention`).
- `documents/` (`2`): `gdrive-link-dialog.tsx`, `gdrive-upload-dialog.tsx`.
- `shared/` (`13`): `afce-budget-bar.tsx`, `attachment-preview.tsx`, `avatar-group.tsx`, `avatar-picker-dialog.tsx`, `compact-table.tsx`, `currency-text.tsx`, `empty-state.tsx`, `priority-flag.tsx`, `slide-over-drawer.tsx`, `status-pill.tsx`, `theme-toggle.tsx`, `themed-toaster.tsx`, `index.ts`.
- `ui/` (`20`): `avatar.tsx`, `badge.tsx`, `button.tsx`, `card.tsx`, `command.tsx`, `date-picker-input.tsx`, `dialog.tsx`, `dropdown-menu.tsx`, `input.tsx`, `multi-select-popover.tsx`, `popover.tsx`, `progress.tsx`, `searchable-select.tsx`, `select.tsx`, `sheet.tsx`, `switch.tsx`, `tabs.tsx`, `textarea.tsx`, `timeline.tsx`, `tooltip.tsx`.

---

## 3. Manajemen state, persistensi, dan seed data terkini

Aplikasi menyimpan seluruh data transaksi di PostgreSQL melalui Prisma `7.10.1` ORM:

- State server dan scoping: `getInitialAppStateAction` dan `src/server/state/` (`scoping.ts`, `slices.ts`, `mappers.ts`, dan `pure-helpers.ts`) menghidrasi state dengan isolasi PT fail-closed.
- Pemecahan context klien (`src/context/`): `AppStateProvider` di `src/context/app-state-context.tsx` membungkus 5 domain context terpisah di `src/context/domains/` agar pembaruan antarmuka terarah:
  - `master-data-context.tsx`
  - `user-ui-context.tsx`
  - `projects-workflow-context.tsx`
  - `notifications-context.tsx`
  - `project-collaboration-context.tsx`
- Sinkronisasi dan preferensi UI ringan:
  - `src/context/domains/sync-channel.ts` menyinkronkan perubahan data lintas tab browser lewat `BroadcastChannel` (`SYNC_CHANNEL_NAME`) dan fallback storage (`SYNC_STORAGE_KEY`).
  - `STORAGE_KEY = "wm_toolkit_prefs_v2"` hanya menyimpan preferensi tampilan ringan.
  - `src/context/onboarding-context.tsx` menyimpan status onboarding 7 langkah pada kolom `User.onboardingState`.
- Seed data produksi dan demo:
  - `prisma7.config.ts` menetapkan `migrations.seed: "tsx prisma/seed.ts"` (`pnpm run db:seed`) untuk akun Administrator dan data induk awal.
  - `scripts/seed-demo-projects.ts` (`pnpm run db:seed:demo` atau tombol di tab `Pemeliharaan sistem`) mengisi 8 proyek demo perkebunan sawit lengkap. Pembersihan data demo khusus `ADMIN` dilindungi frasa konfirmasi `"HAPUS DATA DEMO"` dan pengaman produksi `ALLOW_PROD_DEMO_RESET`.

---

## 4. Alur navigasi antar halaman

```mermaid
flowchart TD
    Start["Kunjungan /"] -->|Redirect otomatis| Target["/login atau /dashboard"]

    subgraph MainFlow ["Navigasi operasional utama"]
        Target --> Dashboard["/dashboard (3 tab: Ringkasan, Linimasa Gantt, Audit Log)"]
        Target --> Notifications["/notifications (Peringatan EWS dan trigger cron Admin)"]
        Target --> Reports["/reports (4 tab: Portofolio, Ringkasan proyek WM, Laporan mingguan, Matriks progres mingguan + Slide 16:9)"]
        Target --> Guide["/guide (Onboarding PIC 7 tahap)"]
    end

    subgraph WorkspaceFlow ["Portofolio dan ruang kerja proyek"]
        WorkspaceList["/workspace (Daftar, Papan status, Linimasa, Recycle Bin)"] -->|Tambah proyek| Wizard["/workspace/new (Wizard 4 langkah)"]
        WorkspaceList -->|Pilih proyek| ProjectLayout["/workspace/[projectId] (4 primary tabs + Collaboration Drawer)"]
        ProjectLayout --> TabOverview["Ringkasan dan Lembar Persetujuan PDF/DOCX"]
        ProjectLayout --> TabAFCE["Otorisasi AFCE (Timeline + Salin Gambar)"]
        ProjectLayout --> TabProcurement["Pengadaan (Barang: PR->PO->GR->BAST | Jasa: USPK->SPK->PHO/FHO)"]
        ProjectLayout --> TabExecution["Pelaksanaan (Kurva-S, Harian/Mingguan, WBS, Gantt, BOQ)"]
        ProjectLayout -->|Sheet| Drawer["Collaboration Drawer (Komentar Tiptap + #Dokumen, R2/Drive, Audit)"]
    end

    subgraph AdminAndSettings ["Master data dan pengaturan"]
        MasterData["/master-data (10 sub-modul termasuk Lokasi 4 tab, RBAC, dan Kalender pelaporan)"]
        Settings["/settings (5 sub-tab: Profil, Keamanan, Tampilan, Notifikasi, Pemeliharaan Admin)"]
    end
```

---

## 5. Matriks kesiapan fitur

| Kode | Fitur | Status implementasi | Keterangan evaluasi implementasi |
|---|---|---|---|
| F1 | CRUD proyek, WBS, BOQ, jadwal, dan progres | Terimplementasi penuh | Wizard 4 langkah, multi-lokasi, WBS 100%, BOQ, Adendum jadwal, kolam volume harian dan mingguan terpadu, soft delete dan restore, serta `ProjectClosingDialog`. |
| F2 | Approval AFCE manual berbasis SAP | Terimplementasi penuh | Matriks 9 level (`WM` sampai `Chairman`), 5 varian status (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `NEED_REVISION`, `REJECTED`), timeline vertikal dengan `Salin Gambar`, dan Lembar Persetujuan PDF/DOCX. |
| F3 | Jalur barang (`PR -> Evaluasi vendor -> PO -> GR -> BAST`) | Terimplementasi penuh | Guardrail PR `Released` dan Evaluasi `RECOMMENDED` sebelum PO, PO multi-item, GR parsial atau penuh, BAST barang, serta progres item material otomatis. |
| F4 | Jalur jasa (`USPK -> Evaluasi teknis -> SPK -> Fisik -> PHO/FHO`) | Terimplementasi penuh | Mendukung kontraktor master dan `Swakelola`, guardrail 1:1 USPK ke SPK, input progres fisik terikat target SPK atau USPK, serta `ServiceHandover` (`PHO` dan `FHO`). |
| F5 | Komentar Tiptap, mention, dan referensi dokumen | Terimplementasi penuh | Editor rich-text Tiptap, autokomplet `@mention` (maksimal 20), pemilih nomor dokumen `#` dengan chip navigasi, dan hapus komentar berizin di `CollaborationDrawer` maupun `/comments`. |
| F6 | Penyimpanan berkas cloud (R2 dan Google Drive) | Terimplementasi penuh | Cloudflare R2 presigned upload (maksimal 15 MB), validasi magic bytes objek R2, registri `StorageObject` eksak per proyek dan PT, unduhan redirect `307`, pratinjau `ETag` atau 304, dan alternatif Google Drive `/api/upload`. |
| F7 | Notifikasi dan pengingat EWS | Terimplementasi penuh | Halaman `/notifications`, `NotificationCenter` di Topbar, preferensi per tipe, dan `/api/cron/check-deadlines` (terlambat, AFCE tertunda, tenggat PR dan PO, deduplikasi 24 jam). |
| F8 | Pencarian, filter, pengurutan, dan paginasi | Terimplementasi penuh | Pencarian global `Ctrl+K` terisolasi PT, filter multi-PT, kebun, status, dan tanggal, pengurutan `CompactTable`, serta paginasi di Audit Log Viewer. |
| F9 | Dashboard dan laporan (`Portofolio`, `Ringkasan proyek WM`, `Laporan mingguan`, `Matriks progres mingguan`) | Terimplementasi penuh | Halaman `/dashboard` 3 tab dan `/reports` 4 tab dengan filter multi-PT, grafik Recharts lazy-loaded, deck slide 16:9 (`WeeklySlidePreview`), matriks mingguan (`?tab=weekly-matrix`), serta ekspor `.xlsx`, CSV, PNG, dan PDF (`jsPDF`). |
| F10 | Audit log tetap (immutable) | Terimplementasi penuh | Mencatat 8 jenis aksi pada 20 tipe entitas beserta JSON diff; akses penuh khusus `ADMIN`. |
| AUTH | Autentikasi, RBAC 4 peran, dan keamanan | Terimplementasi penuh | NextAuth v5 (JWT 8 jam), `ADMIN`, `PIC`, `APPROVER`, dan `VIEWER`, isolasi PT fail-closed, `RateLimitBucket` PostgreSQL, konfirmasi frasa reset demo, serta Security Headers dan CSP. |

---

## 6. Status penyelesaian kesenjangan teknis

| No | Kategori perbaikan | Kondisi awal | Status saat ini | Detail implementasi terkini |
|---|---|---|---|---|
| 1 | Database dan persistensi | Simulasi `localStorage` | Selesai | PostgreSQL (Neon) dan Prisma `7.10.1` (`39` model, `11` enum) dengan indeks non-destruktif, `SELECT ... FOR UPDATE`, `WorkItemWeeklyEntry`, `ReportingCalendarSetting`, `ReportingWeekDefinition`, `StorageObject`, dan `RateLimitBucket`. |
| 2 | Autentikasi, sesi, dan RBAC | Login lokal dan guard UI klien | Selesai | NextAuth v5 Credentials dan `bcryptjs`, `middleware.ts`, 4 peran RBAC, isolasi PT `assignedCompanyIds`, serta kepemilikan PIC. |
| 3 | Penyimpanan berkas cloud | Simulasi lokal | Selesai | Hybrid Cloudflare R2 (presigned upload hingga 15 MB, validasi magic bytes objek R2, registri `StorageObject`, unduhan `307`, pratinjau `ETag` atau 304) dan Google Drive API fail-fast. |
| 4 | Vercel Cron dan observabilitas | Simulasi di browser | Selesai | `/api/cron/check-deadlines` (batch bebas N+1, deduplikasi 24 jam, `CRON_SECRET` `timingSafeEqual`) serta `Server-Timing` (`perf-logger.ts`). |
| 5 | Optimasi state dan bundel | Context tunggal besar | Selesai | Pemecahan `AppStateProvider` ke 5 domain context (`src/context/domains/`), `BroadcastChannel` multi-tab sync, dan `next/dynamic` untuk grafik serta Gantt. |
| 6 | Pelaporan, kolaborasi, dan CI | Ekspor tabel dasar dan `next lint` | Selesai | 4 tab `/reports` (`Portofolio dan anggaran`, `Ringkasan proyek WM`, `Laporan mingguan` + slide 16:9, dan `Matriks progres mingguan`), editor komentar Tiptap + `#` dokumen, ESLint CLI Flat Config, `typecheck:scripts`, dan CI bebas duplikasi `prisma generate`. |

---

## 7. Analisis risiko operasional dan mitigasi

1. Kepadatan informasi pada layar kecil: dashboard dan tabel pengadaan memuat banyak kolom operasional. Mitigasi: grid responsif multi-breakpoint, drawer navigasi mobile, gulir horizontal terarah pada `UnifiedGantt` dan `CompactTable`, serta filter multi-PT, kebun, dan status.
2. Skalabilitas query saat data bertambah: pertumbuhan proyek dan log progres berpotensi memperlambat agregasi. Mitigasi: indeks non-destruktif pada kolom kunci (`companyId`, `deletedAt`, `projectId`, `workItemId`, `logDate`), query batch paralel di `src/server/state/slices.ts`, kompleksitas `O(N+M)` pada `buildWmSummaryReport`, batas koneksi `PG_POOL_MAX`, serta pemantauan durasi lewat `Server-Timing`.
3. Konfigurasi penyimpanan dan CORS saat deploy: unggahan langsung Cloudflare R2 membutuhkan kredensial `R2_*` dan kebijakan CORS sesuai domain deployment. Mitigasi: panduan lengkap di `docs/CLOUDFLARE-R2-SETUP.md`, skrip verifikasi `scripts/test-r2-storage.ts`, serta jalur cadangan Google Drive API (`scripts/test-google-drive.ts`).

---

## 8. Arsitektur produksi saat ini

```
Lapisan data dan keamanan:
|-- PostgreSQL (Neon) + Prisma 7.10.1 (39 model, 11 enum, indeks non-destruktif)
|-- Transaksi terkunci (SELECT ... FOR UPDATE) dan soft delete (Recycle Bin)
|-- NextAuth v5 (JWT 8 jam), RateLimitBucket PostgreSQL, CSP dan Security Headers
+-- Isolasi PT fail-closed (assignedCompanyIds), kepemilikan PIC, dan StorageObject eksak

Lapisan bisnis, penyimpanan, dan pelaporan:
|-- Server Actions modular (src/server/actions/projects/*, afce, procurement, services, progress)
|-- Cloudflare R2 (presigned upload 15 MB, magic bytes R2, download 307, preview ETag/304) + Google Drive API
|-- Vercel Cron (/api/cron/check-deadlines) + Server-Timing observability (perf-logger.ts)
+-- Ekspor klien (xlsx-writer, jsPDF PNG capture dan slide 16:9, docx, Canvas PNG)

Lapisan antarmuka dan kualitas:
|-- AppStateProvider (5 domain contexts) + BroadcastChannel multi-tab sync
|-- Hub terpadu (/dashboard 3 tab, /workspace, /reports 4 tab, /settings 5 tab, /master-data 10 sub-modul, /guide)
|-- Editor komentar Tiptap (@mention + referensi dokumen # + chip navigasi) dan ThemedToaster
|-- Semantic Design System (docs/DESIGN.md, Light dan Dark Mode WCAG AA, bebas AI slop)
+-- CI GitHub Actions (Node 24.x, pnpm 12: 1x prisma generate, typecheck, typecheck:scripts, ESLint CLI, test, next build)
```

---

## 9. Kronologi pembaruan pasca-audit (Desember 2026)

1. Fase 1 (P0 - Keamanan, RBAC, dan workflow guardrails): isolasi akses per PT (`assignedCompanyIds`), kepemilikan PIC, peran `APPROVER` dan komentar `VIEWER`, validasi MIME serta magic bytes unggahan, proteksi unduhan per PT, Security Headers global, JWT 8 jam, dan proteksi `CRON_SECRET` timing-safe.
2. Fase 2 (P1 - Konkurensi, integritas data, dan ekspor): penguncian transaksi `SELECT ... FOR UPDATE`, sinkronisasi zona waktu WIB, status `Need Revision`, pelindung double-submit, proteksi CSV Formula Injection, pembersihan karakter kontrol XML `.xlsx`, serta Lembar Persetujuan PDF dan DOCX.
3. Fase 3 (P2 - Performa dan optimasi bundel): `refreshSeqRef` bersama sinkronisasi multi-tab `BroadcastChannel`, optimasi `O(N+M)` Ringkasan proyek WM, shared grid overlay `UnifiedGantt`, memoized `GlobalSearch`, dynamic import grafik dan Gantt, serta 5 `loading.tsx` skeleton.
4. Fase 4 (P3 - CI, pengujian, dan pelaporan lanjutan): penambahan `pnpm typecheck`, GitHub Actions CI, perluasan suite pengujian di `tests/`, pemecahan `AppStateContext` ke 5 domain context, redesign `/login`, perombakan `/settings` 5 tab, peningkatan sub-modul `/master-data/*`, serta pelaporan `Laporan mingguan` lengkap dengan pratinjau slide 16:9.
5. Pembaruan pemantapan produksi (Gelombang 1 hingga 5): pembaruan Next.js ke `15.5.29` dan Prisma ke `7.10.1`; penambahan tabel `StorageObject` (otorisasi berkas eksak dan magic bytes R2) dan `RateLimitBucket` PostgreSQL; pembaruan komentar ke Tiptap + pemilih nomor dokumen `#` dan chip navigasi; pengaman konfirmasi frasa `"HAPUS DATA DEMO"`; penyeragaman istilah `Ringkasan proyek WM` dan `Laporan mingguan`; migrasi ESLint CLI (`eslint.config.mjs`), `typecheck:scripts`, pemindahan seed ke `prisma7.config.ts`, serta pemangkasan redundansi `prisma generate` di CI.
6. Pembaruan audit menyeluruh Gelombang 6 (`89bdd35`): penyelesaian 7 temuan P1 dan 16 temuan P2 beserta hardening P3 dan polish UI; penambahan validator state machine PR, PO, USPK, SPK, dan BAST Jasa (`src/server/workflow-state-guards.ts`); perbaikan akumulasi progres fisik multi-SPK dan pool self-deadlock `document-attachments.ts`; penerapan `StorageObject` berstatus `PENDING`/`VERIFIED` (dengan validasi `.dwg` dan cleanup cron >24 jam) serta `User.sessionVersion` dengan keluar otomatis pasca ganti kata sandi; pengamanan `ALLOW_PROD_DEMO_RESET` untuk `"MUAT DATA DEMO"` dan `"PRODUKSI"`; reset state dialog lintas proyek, inisialisasi `prevOpenRef` pada seluruh dialog/drawer, dan 177+ pasangan label `htmlFor`/`id`; pengaktifan `@typescript-eslint/no-unused-vars` dan `--max-warnings 0`; serta perluasan pengujian menjadi 35 berkas / 64 suite / 242 test case.
7. Pembaruan Matriks progres mingguan & Kalender pelaporan (`ee5e650` sampai `6dbb236`): penambahan tab ke-4 `/reports?tab=weekly-matrix` (`Matriks progres mingguan`) lengkap dengan `WeeklyMatrixTable`, `WeeklyMatrixEditDrawer`, ekspor Excel/CSV/PNG/PDF, model `WorkItemWeeklyEntry`, serta pemindahan konfigurasi siklus minggu pelaporan ke sub-modul ke-10 `/master-data/reporting-calendar` (`ReportingCalendarSetting`, `ReportingWeekDefinition`) sehingga `/settings` kembali berfokus 5 sub-tab; cakupan uji bertambah menjadi `38` berkas / `67` suite / `253` test case pada `37` halaman App Router.
8. Pembaruan Gelombang 1 hingga 3 pasca-audit menyeluruh: penguatan guard AFCE, state machine PO, isolasi PT lokasi WBS, status proyek tutup/batal, revokasi `sessionVersion`, lock TOCTOU, verifikasi ukuran objek R2 via `HeadObject`, migrasi konsumen `useAppState()` ke domain context + `actionsRef`, dialog salin kata sandi sementara dan reset sandi Admin, optimasi bundle & aksesibilitas, pembersihan dead code, paralelisasi CI, serta perluasan pengujian menjadi `44` berkas / `87` suite / `310` test case.
