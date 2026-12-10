# MVP Scope - WM-Toolkit

## Cakupan Rilis Pertama (MVP - Terimplementasi Penuh)
Seluruh fitur prioritas P0 telah diimplementasikan secara end-to-end hingga persistensi PostgreSQL, Server Actions ber-RBAC, serta Audit Log otomatis:

| Kode | Fitur | Prioritas | Status Aktual | Rincian Implementasi |
|---|---|---|---|---|
| A | CRUD proyek + progress | P0 | Terimplementasi Penuh | Wizard 4 langkah (`/workspace/new`), WBS bobot 100%, BOQ, Adendum Jadwal, kolam volume progres Harian/Mingguan, Soft Delete & Recycle Bin, serta Penutupan Proyek (`ProjectClosingDialog`). |
| B | Pencatatan approval AFCE manual berbasis SAP | P0 | Terimplementasi Penuh | Matriks 9 level (`WM` s/d `Chairman`), aksi `Approve`/`Revise`/`Reject`, vertical milestone timeline + `Salin Gambar`, dan unduh Lembar Persetujuan (PDF/DOCX). |
| B1 | Jalur Barang: PR -> Evaluasi Vendor -> PO -> Serah Terima Barang | P0 | Terimplementasi Penuh | PR SAP, Evaluasi Vendor (`RECOMMENDED` guardrail), PO Multi-Item, Goods Receipt (GR parsial/penuh), dan BAST Barang, plus progres otomatis item Material. |
| B2 | Jalur Jasa: USPK -> Evaluasi Teknis -> SPK -> Pelaksanaan | P0 | Terimplementasi Penuh | USPK (kontraktor master atau `Swakelola`), Evaluasi Teknis, kontrak SPK 1:1, realisasi fisik berbasis target SPK/USPK, dan BAST Jasa (`PHO`/`FHO`). |
| C | Komentar & mention | P0 | Terimplementasi Penuh | Diskusi tim pada `CollaborationDrawer` dan `/workspace/[projectId]/comments`, autokomplet `@mention` (maks 20), dan hapus komentar berizin. |
| D | Penyimpanan Berkas Cloud (Cloudflare R2 + Google Drive) | P0 | Terimplementasi Penuh | Cloudflare R2 presigned upload (hingga 15 MB) sebagai default + Google Drive API/tautan Drive hybrid, preview inline `ETag`/304, dan otorisasi per PT. |
| E | Notifikasi & reminder | P0 | Terimplementasi Penuh | Halaman `/notifications`, dropdown Topbar, preferensi per tipe di `/settings`, dan Vercel Cron `/api/cron/check-deadlines` (proyek terlambat, AFCE tertunda, deadline PR/PO). |
| F | Pencarian, filter, sorting, pagination | P0 | Terimplementasi Penuh | Global Search `Ctrl+K` sesuai cakupan PT, filter status/PIC/tanggal/Multi-PT/kebun, sorting kolom `CompactTable`, dan pagination di Audit Log Viewer. |
| G | Dashboard & laporan | P0 | Terimplementasi Penuh | `/dashboard` 3 tab (`Ringkasan`, `Linimasa Gantt`, `Audit Log`) dan `/reports` 3 tab (`Portofolio & Anggaran`, `Summary Project WM`, `Weekly Report`) beserta ekspor Excel/CSV/PNG/PDF. |
| H | Audit log | P0 | Terimplementasi Penuh | Pencatatan immutable seluruh mutasi beserta JSON diff `beforeData` dan `afterData`; akses penuh khusus `ADMIN`. |

Satu proyek dapat menjalankan Jalur Barang dan Jalur Jasa secara paralel.

---

## Pengembangan Pasca-MVP yang Sudah Rilis
- **4 Peran RBAC & Isolasi PT Fail-Closed:** Peran `ADMIN`, `PIC`, `APPROVER`, dan `VIEWER` dengan pembatasan akses per perusahaan (`assignedCompanyIds`) dan kepemilikan proyek PIC.
- **Pelaporan Khusus WM & Mingguan (`/reports`):** Penambahan tab `Summary Project WM` dan `Weekly Report` dengan filter Multi-PT, drawer edit inline, ekspor `.xlsx`, unduh/salin PNG, serta ekspor PDF berbasis PNG capture (`jsPDF`).
- **Panduan Operasional PIC (`/guide`):** Onboarding interaktif 7 tahap lengkap dengan peta cabang alur kerja.
- **Pengaturan 5 Sub-Tab (`/settings`):** Profil, Keamanan & Akses, Tampilan & Antarmuka, Notifikasi, serta Pemeliharaan Sistem khusus Admin (seed 8 proyek demo, hapus transaksi demo, reset produksi kosong, reset onboarding massal, ekspor snapshot JSON).
- **Master Data 9 Sub-Modul (`/master-data/*`):** Termasuk pengelolaan Lokasi 4 tab (Wilayah, Perusahaan PT, Kebun, Blok) dan halaman RBAC (`/master-data/rbac`).
- **Kesiapan Keamanan & CI:** Rate limiting login/upload, Security Headers & CSP di `next.config.ts`, `Server-Timing`, 24 suite unit test, dan GitHub Actions CI (Node `24.x`, `pnpm` 12).

---

## Kriteria Selesai
- Seluruh alur end-to-end berfungsi dengan persistensi PostgreSQL + Prisma 7.
- Seluruh pemeriksaan kualitas lulus (`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`) dan terverifikasi pada CI GitHub Actions.
- Siap deploy ke Vercel (region `sin1`) dengan Vercel Cron aktif.
- Seluruh dokumentasi proyek (`README.md`, `CONTEXT.md`, `AUDIT.md`, `FLOW-MAPPING.md`, dan `docs/*.md`) sinkron dengan kode aktual.
