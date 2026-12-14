# Cakupan MVP - WM-Toolkit

## Cakupan rilis pertama (MVP terimplementasi penuh)

Seluruh fitur prioritas P0 sudah berjalan end-to-end dengan persistensi PostgreSQL, Prisma `7.10.1`, Server Actions ber-RBAC, dan Audit Log otomatis:

| Kode | Fitur | Prioritas | Status aktual | Rincian implementasi |
|---|---|---|---|---|
| A | CRUD proyek dan progres | P0 | Terimplementasi penuh | Wizard 4 langkah (`/workspace/new`), WBS bobot 100%, BOQ, Adendum jadwal, kolam volume progres harian dan mingguan, soft delete dan Recycle Bin, serta penutupan proyek (`ProjectClosingDialog`). |
| B | Pencatatan approval AFCE manual berbasis SAP | P0 | Terimplementasi penuh | Matriks 9 level (`WM` sampai `Chairman`), aksi `Approve`, `Revise`, dan `Reject`, timeline vertikal dengan tombol `Salin Gambar`, serta unduh Lembar Persetujuan (PDF dan DOCX). |
| B1 | Jalur barang: PR -> Evaluasi vendor -> PO -> Serah terima barang | P0 | Terimplementasi penuh | PR SAP, Evaluasi vendor (guardrail `RECOMMENDED`), PO multi-item, Goods Receipt (parsial atau penuh), BAST barang, dan progres otomatis untuk item material. |
| B2 | Jalur jasa: USPK -> Evaluasi teknis -> SPK -> Pelaksanaan | P0 | Terimplementasi penuh | USPK (kontraktor master atau `Swakelola`), Evaluasi teknis, kontrak SPK 1:1, realisasi fisik berbasis target SPK atau USPK, serta BAST jasa (`PHO` dan `FHO`). |
| C | Komentar, mention, dan referensi dokumen | P0 | Terimplementasi penuh | Editor rich-text Tiptap di `CollaborationDrawer` dan `/workspace/[projectId]/comments`, autokomplet `@mention` (maksimal 20 pengguna), pemilih nomor dokumen `#` (AFCE, PR, PO, USPK, SPK, dan BAST) dengan chip navigasi klik-langsung, serta hapus komentar berizin. |
| D | Penyimpanan berkas cloud (Cloudflare R2 dan Google Drive) | P0 | Terimplementasi penuh | Cloudflare R2 presigned upload (hingga 15 MB) sebagai pilihan utama, validasi magic bytes objek R2, registri `StorageObject` untuk otorisasi eksak per proyek dan PT, Google Drive API atau tautan Drive sebagai alternatif, serta pratinjau inline `ETag` atau 304. |
| E | Notifikasi dan pengingat | P0 | Terimplementasi penuh | Halaman `/notifications`, `NotificationCenter` di Topbar, preferensi per tipe di `/settings`, dan Vercel Cron `/api/cron/check-deadlines` (proyek terlambat, AFCE tertunda, serta tenggat PR dan PO). |
| F | Pencarian, filter, pengurutan, dan paginasi | P0 | Terimplementasi penuh | Pencarian global `Ctrl+K` sesuai cakupan PT, filter status, PIC, tanggal, multi-PT, dan kebun, pengurutan kolom di `CompactTable`, serta paginasi pada Audit Log Viewer. |
| G | Dashboard dan laporan | P0 | Terimplementasi penuh | Halaman `/dashboard` 3 tab (`Ringkasan`, `Linimasa Gantt`, dan `Audit Log`) serta `/reports` 4 tab (`Portofolio dan anggaran`, `Ringkasan proyek WM`, `Laporan mingguan`, dan `Matriks progres mingguan`) dilengkapi deck slide 16:9 dan ekspor Excel, CSV, PNG, serta PDF. |
| H | Audit log | P0 | Terimplementasi penuh | Pencatatan tetap (immutable) untuk seluruh mutasi beserta JSON diff `beforeData` dan `afterData`; akses penuh khusus `ADMIN`. |

Satu proyek dapat menjalankan Jalur barang dan Jalur jasa secara bersamaan.

---

## Pengembangan pasca-MVP yang sudah rilis

- Kontrol akses 4 peran RBAC dan isolasi PT fail-closed: peran `ADMIN`, `PIC`, `APPROVER`, dan `VIEWER` membatasi akses per perusahaan (`assignedCompanyIds`) dan kepemilikan proyek PIC.
- Pelaporan operasional WM, laporan mingguan, dan matriks progres mingguan (`/reports`): tab `Ringkasan proyek WM`, `Laporan mingguan`, dan `Matriks progres mingguan` (`?tab=weekly-matrix`) menyediakan filter multi-PT, pemilih periode minggu (MI), drawer edit langsung, pratinjau slide 16:9 (`WeeklySlidePreview`), ekspor `.xlsx`, CSV, unduh atau salin PNG (per slide maupun semua slide), serta PDF berbasis PNG capture (`jsPDF`).
- Panduan operasional PIC (`/guide`): onboarding interaktif 7 tahap lengkap dengan peta cabang alur kerja.
- Pengaturan 5 sub-tab (`/settings`): profil, keamanan dan akses, tampilan dan antarmuka, notifikasi, serta pemeliharaan sistem khusus Admin (ekspor snapshot JSON, seed 8 proyek demo, hapus data demo dengan konfirmasi frasa `"HAPUS DATA DEMO"` dan pengaman produksi `ALLOW_PROD_DEMO_RESET`, serta reset onboarding).
- Master data 10 sub-modul (`/master-data/*`): mencakup pengelolaan lokasi 4 tab (Wilayah, Perusahaan PT, Kebun, dan Blok), RBAC (`/master-data/rbac`), serta Kalender pelaporan mingguan (`/master-data/reporting-calendar`) untuk mengatur siklus hari awal minggu dan kustomisasi minggu per bulan.
- Pengamanan produksi dan CI: `RateLimitBucket` PostgreSQL untuk pembatasan login dan unggah, registri `StorageObject`, Security Headers dan CSP di `next.config.ts`, `Server-Timing`, pengujian otomatis (`44` berkas pengujian, `87` suite, `310` test case), ESLint CLI (`eslint.config.mjs`), typecheck skrip (`typecheck:scripts`), dan GitHub Actions CI (Node `24.x` dan `pnpm` 12).

---

## Kriteria selesai

- Seluruh alur end-to-end berjalan stabil dengan persistensi PostgreSQL dan Prisma `7.10.1`.
- Seluruh pemeriksaan kualitas lulus (`pnpm typecheck`, `pnpm typecheck:scripts`, `pnpm lint`, `pnpm test`, dan `pnpm build`) dan terverifikasi pada CI GitHub Actions.
- Aplikasi siap dideploy ke Vercel (region `sin1`) dengan Vercel Cron aktif.
- Seluruh dokumentasi proyek (`README.md`, `CONTEXT.md`, `AUDIT.md`, `FLOW-MAPPING.md`, dan `docs/*.md`) selaras dengan kode terbaru.
