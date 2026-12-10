# PRD - Product Requirements Document

## 1. Tujuan
Membangun WM-Toolkit untuk mencatat dan memonitor proyek teknis perkebunan kelapa sawit (infrastruktur air, tanggul, drainase, jembatan, jalan, serta pengadaan barang dan jasa). Setelah AFCE disetujui, alur bercabang menjadi jalur Barang dan jalur Jasa yang dapat berjalan paralel pada satu proyek.

## 2. Target Pengguna (4 Peran RBAC + Isolasi PT)
- **Admin:** Akses penuh seluruh PT/Perusahaan; kelola pengguna, penugasan PT (`assignedCompanyIds`), seluruh master data, definisi matriks approval 9 level, RBAC, pemeliharaan sistem, Recycle Bin permanen, dan Audit Log sistem.
- **PIC:** Dibatasi fail-closed sesuai `assignedCompanyIds`; membuat dan mengelola proyek miliknya sendiri (`picId` / `createdById`), mencatat dokumen pengadaan, progres fisik, serta berkomentar di proyek PT yang sama.
- **Approver:** Dibatasi fail-closed sesuai `assignedCompanyIds`; memantau proyek dalam PT-nya serta mencatat realisasi approval AFCE, Evaluasi Vendor (Barang), dan Evaluasi Teknis (Jasa).
- **Viewer:** Dibatasi fail-closed sesuai `assignedCompanyIds`; akses baca proyek dalam PT-nya dan menulis komentar proyek beserta `@mention` (maksimal 20 mention per komentar). Tidak memiliki izin unggah berkas.

## 3. Fitur Utama (MVP Terimplementasi + Pengembangan Terkini)

### F1. CRUD Proyek, WBS, BOQ, Jadwal, & Progress
- Wizard pembuatan proyek 4 langkah (`/workspace/new`), edit, soft delete + restore (Recycle Bin), dan penutupan proyek resmi (`ProjectClosingDialog`).
- Multi-lokasi per proyek (wilayah, perusahaan PT, unit kebun, dan blok/afdeling), baseline tanggal dengan pemilih kalender Indonesia (`DatePickerInput`), WBS (validasi total bobot 100%), Bill of Quantity (BOQ), serta adendum revisi jadwal (`ScheduleRevision`).
- Progress fisik harian dan mingguan dalam satu kolam volume terpadu (khusus item fisik, bersumber wajib dari target SPK/USPK, kalkulasi persentase otomatis di klien & server) beserta foto lapangan.

### F2. Pencatatan Approval AFCE (Manual Berbasis SAP)
- Admin mendefinisikan matriks approval berdasarkan tier nominal anggaran (9 level: `WM -> EM -> GEM -> RH -> PH -> MCA -> CFO -> COO -> Chairman`).
- Status AFCE: `DRAFT -> PENDING_APPROVAL -> APPROVED / NEED_REVISION / REJECTED`.
- User/Approver mencatat realisasi manual per level (nama approver, jabatan, tanggal, aksi `Approve` / `Revise` / `Reject`, nomor dokumen SAP, catatan, bukti SAP).
- Visualisasi vertical milestone timeline (`AFCEStepper`) dengan fitur `Salin Gambar` ke clipboard dan unduh **Lembar Persetujuan Proyek** dalam format **PDF** (`jsPDF`) maupun **Word** (`.docx`).

### F3. Jalur Barang: PR -> Evaluasi Vendor -> PO -> GR -> BAST
- **PR:** Terhubung ke AFCE berstatus `Approved`, nomor internal & SAP, item non-`Physical Execution`, serta `poDeadlineDate`.
- **Evaluasi Vendor:** Entitas tersendiri (`RECOMMENDED` / `NOT_RECOMMENDED`) sebagai guardrail wajib sebelum menerbitkan PO.
- **PO Multi-Item:** Terhubung ke PR (1 PR : N PO) dan vendor terpilih, dilengkapi `materialDeadlineDate`.
- **Goods Receipt (GR) & BAST Barang:** Pencatatan penerimaan fisik parsial/penuh (`GoodsReceipt`) sebelum penyelesaian `GoodsHandover` (BAST). Progres item Material terhitung otomatis dari realisasi PO/GR/BAST.

### F4. Jalur Jasa: USPK -> Evaluasi Teknis -> SPK -> Pelaksanaan -> PHO/FHO
- **USPK:** Terhubung ke AFCE `Approved` dan item pekerjaan fisik, mendukung vendor master atau opsi **`Swakelola (Tim Internal Kebun)`**.
- **Evaluasi Teknis:** Penilaian kelaikan rekanan jasa (`RECOMMENDED` / `NOT_RECOMMENDED`).
- **SPK:** Kontrak resmi 1:1 per USPK terikat pada `workItemId` fisik terkait.
- **Pelaksanaan & BAST Jasa:** Realisasi fisik harian/mingguan dan pencatatan serah terima pekerjaan jasa **`PHO` (Provisional Hand Over)** serta **`FHO` (Final Hand Over)** melalui `ServiceHandover`.

### F5. Komentar & Mention
- Diskusi per proyek pada `CollaborationDrawer` dan `/workspace/[projectId]/comments`, autokomplet `@mention` (maksimal 20 user), penghapusan berizin pemilik/Admin.

### F6. Penyimpanan Berkas Cloud (Cloudflare R2 + Google Drive Hybrid)
- Penyimpanan utama memakai **Cloudflare R2** melalui presigned upload URL (`/api/upload/presign`, hingga 15 MB per berkas) dengan unduhan presigned redirect dan pratinjau aman (`/api/files/[fileId]/preview` dengan `ETag`).
- Tetap mendukung fallback unggah server `/api/upload` (Google Drive API / R2) serta penautan URL Google Drive (`Tautkan Google Drive`), seluruhnya berizin per PT proyek.

### F7. Notifikasi & Reminder EWS
- Trigger otomatis (Vercel Cron harian `/api/cron/check-deadlines`): proyek terlambat, AFCE menunggu approval, deadline PR (`poDeadlineDate`), deadline material PO (`materialDeadlineDate`), tugas baru, dan pengingat H-3/H-1 dengan deduplikasi 24 jam.
- Preferensi aktif/nonaktif per tipe notifikasi per user di `/settings?tab=notifications`.

### F8. Pencarian, Filter, Sorting, Pagination
- Pencarian universal `Ctrl+K` (`GlobalSearch`) sesuai cakupan PT user; filter status, PIC, tanggal, Multi-PT, dan kebun; sorting kolom di `CompactTable`; pagination di konsol Audit Log.

### F9. Dashboard, Laporan Portofolio, Summary WM, & Weekly Report
- `/dashboard`: 3 tab (`Ringkasan`, `Linimasa Gantt`, `Audit Log`) dengan KPI ringkas, dual-track pipeline Barang vs Jasa, `UnifiedGantt` (Weekly/Monthly/Quarterly), Kurva-S, dan Live Audit Feed.
- `/reports`: 3 tab terhubung ke submenu sidebar *Laporan*:
  1. `Portofolio & Anggaran` (filter Multi-PT, kebun, status, EWS, tanggal; grafik Recharts; ekspor Excel `.xlsx`, CSV, dan Cetak).
  2. `Summary Project WM` (agregasi per item pembelian & PO, drawer edit catatan/risiko, ekspor Excel `.xlsx`, PNG unduh/salin clipboard, dan PDF berbasis PNG capture `jsPDF`).
  3. `Weekly Report` / `Weekly Outlook` (pelaporan mingguan proyek, perhatian khusus, kendala & tindakan korektif, drawer edit inline, ekspor Excel `.xlsx`, PNG, dan PDF berbasis PNG capture `jsPDF`).

### F10. Audit Log & Modul Operasional Pendukung
- **Audit Log Immutable:** Mencatat seluruh mutasi (`AuditLogAction` & `AuditEntityType`) beserta `beforeData` dan `afterData` JSON diff; akses penuh khusus `ADMIN`.
- **Master Data (`/master-data/*`):** 9 sub-modul khusus `ADMIN` (Lokasi 4 tab, Material, Supplier, Kategori Proyek, Tipe Proyek, Tipe Pengadaan, Matriks Approval, RBAC, Manajemen Pengguna).
- **Panduan PIC (`/guide`) & Pengaturan (`/settings`):** Onboarding interaktif 7 tahap dan 5 tab pengaturan (`Profil Pengguna`, `Keamanan & Akses`, `Tampilan & Antarmuka`, `Notifikasi & Peringatan`, `Pemeliharaan Sistem`).

## 4. Non-Functional, Keamanan, & Standar UI/UX
- **Desain & Aksesibilitas:** Antarmuka high-density operasional mengacu pada `docs/DESIGN.md` (baris compact `38px`, navigasi kiri `240px`, view-switcher bar `44px`, `SlideOverDrawer`), Light Mode dan Dark Mode penuh via Semantic Tokens, kontras WCAG AA, navigasi keyboard penuh (`Tab`, `Enter`, `Space`, `Escape`), dan bebas AI slop.
- **Keamanan & Keandalan:** NextAuth v5 (sesi JWT 8 jam), isolasi PT fail-closed, penguncian baris transaksi (`SELECT ... FOR UPDATE`) pada mutasi kritis, rate limiting login & upload, validasi MIME + ekstensi + magic bytes, Security Headers & CSP di `next.config.ts`, proteksi CSV Formula Injection, dan `Server-Timing` monitoring.

## 5. Out of Scope
- Email/WhatsApp notifikasi eksternal, integrasi sinkronisasi kalender eksternal, API publik terbuka, arsitektur multi-tenant SaaS, monetisasi.
