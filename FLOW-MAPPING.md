# Pemetaan alur kerja WM-Toolkit (FLOW-MAPPING)

> Dokumen referensi: `AUDIT.md`, `docs/WORKFLOW.md`, `docs/PRD.md`, `docs/DATA-MODEL.md`, `docs/MVP-SCOPE.md`, `CONTEXT.md`
> Tanggal pembaruan: Desember 2026
> Status: terimplementasi penuh end-to-end dengan PostgreSQL, Prisma `7.10.1` (`39` model dan `11` enum), Next.js `15.5.29` Server Actions, NextAuth v5, serta penyimpanan hybrid Cloudflare R2 (`StorageObject` dan magic bytes) dan Google Drive API.

---

## 1. Diagram alur kerja end-to-end dan status halaman

Diagram berikut memetakan alur kerja lengkap WM-Toolkit dari inisiasi proyek hingga penutupan resmi, termasuk pelaporan dan pengaturan:

```mermaid
flowchart TD
    classDef covered fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#14532d;

    W1["1. Pembuatan proyek baru (Status: PLANNED)\nWizard 4 langkah (/workspace/new)"]:::covered
    W2["2. Pembuatan dokumen AFCE (Status: DRAFT) + Data SAP"]:::covered
    W3["3. Pencatatan persetujuan berjenjang AFCE per level jabatan\n(/workspace/[id]/afce + Salin Gambar + PDF/DOCX)"]:::covered
    W4{"Persetujuan lengkap?\nStatus AFCE: APPROVED"}:::covered

    W1 --> W2 --> W3 --> W4

    %% Percabangan paralel
    W4 -->|Cabang 1: Jalur barang| B1["4A.1 Rilis Purchase Requisition (PR SAP + poDeadlineDate)\n(/workspace/[id]/procurement?track=barang)"]:::covered
    B1 --> B2["4A.2 Pencatatan evaluasi vendor rekanan barang\n(Guardrail proteksi pembuatan PO)"]:::covered
    B2 --> B3["4A.3 Penerbitan Purchase Order (PO) 1:N dan material items\n(+ materialDeadlineDate)"]:::covered
    B3 --> B4["4A.4 Pencatatan Goods Receipt (GR parsial/penuh) dan BAST barang\n(Progres item material terhitung otomatis)"]:::covered

    W4 -->|Cabang 2: Jalur jasa| J1["4B.1 Pembuatan Usulan SPK (USPK: Kontraktor atau Swakelola)\n(/workspace/[id]/procurement?track=jasa)"]:::covered
    J1 --> J2["4B.2 Pencatatan evaluasi teknis rekanan jasa\n(Rekomendasi kelaikan kerja)"]:::covered
    J2 --> J3["4B.3 Penerbitan kontrak SPK resmi 1:1\n(Terikat pada workItemId fisik)"]:::covered
    J3 --> J4["4B.4 Pelaksanaan fisik dan progres harian atau mingguan\n(/workspace/[id]/execution + Adendum jadwal)"]:::covered
    J4 --> J5["4B.5 BAST pekerjaan jasa (PHO dan FHO)\n(ServiceHandover)"]:::covered

    B4 --> Close{"Kedua jalur selesai\ndan capaian 100%?"}
    J5 --> Close
    Close --> W5["5. Penutupan proyek resmi (Status: COMPLETED)\n(ProjectClosingDialog dan Smart Action Stepper)"]:::covered

    subgraph LEGENDA ["Keterangan status implementasi"]
        L1["Halaman dan dialog lengkap (siap produksi)"]:::covered
    end
```

---

## 2. Arsitektur terpadu workspace proyek

Halaman detail proyek pada `/workspace/[projectId]` tersusun dalam 4 primary integrated tabs ditambah Universal Collaboration Drawer:

### A. 4 primary integrated tabs

1. Ringkasan proyek (`/workspace/[projectId]`):
   - Smart Action Stepper mendeteksi tahap siklus hidup proyek secara otomatis (`Inisiasi -> AFCE -> Pengadaan -> Kontrak/PO -> Pelaksanaan -> Penutupan`) lalu menampilkan tombol aksi berikutnya serta `ProjectClosingDialog`.
   - Tombol `ApprovalSheetDownloadButton` mengunduh Lembar Persetujuan Proyek dalam format PDF (`jsPDF`) atau Word (`.docx`).
   - Kartu metrik menampilkan perbandingan anggaran investasi terhadap realisasi, durasi baseline terhadap sisa target, serta log kemajuan harian terbaru.
2. Otorisasi AFCE (`/workspace/[projectId]/afce`):
   - Matriks wewenang berjenjang 9 level mengikuti rentang nominal anggaran (`WM -> EM -> GEM -> RH -> PH -> MCA -> CFO -> COO -> Chairman`).
   - Timeline vertikal scrollable (`AFCEStepper`) menyediakan tombol `Salin Gambar` PNG ke clipboard.
   - Dialog aksi mencatat keputusan manual (`Approve`, `Revise`, atau `Reject`) lengkap dengan nomor dokumen SAP, tanggal verifikasi, dan catatan.
3. Hub pengadaan dan kontrak terpadu (`/workspace/[projectId]/procurement`):
   - Sub-tab jalur barang (`?track=barang`): daftar PR berstatus `Released`, riwayat evaluasi rekanan barang (guardrail tombol `+ Buat PO`), penerbitan PO multi-item material, pencatatan Goods Receipt (GR) parsial atau penuh, serta Berita Acara Serah Terima (`BAST barang`). Sistem menghitung progres item material secara otomatis.
   - Sub-tab jalur jasa (`?track=jasa`): daftar usulan USPK (mendukung kontraktor master atau `Swakelola (Tim Internal Kebun)`), pencatatan evaluasi teknis rekanan, penerbitan kontrak SPK resmi 1:1, pemantauan masa berlaku kontrak, serta pencatatan BAST pekerjaan jasa (`PHO` dan `FHO`) lewat `ServiceHandoverDialog`.
4. Hub pelaksanaan dan progres terpadu (`/workspace/[projectId]/execution`):
   - Grafik Kurva-S Recharts rencana terhadap realisasi kumulatif mingguan (`SCurveChart`, lazy loaded).
   - Pencatatan log aktivitas harian dan mingguan dalam satu kolam volume terpadu khusus item fisik yang bersumber wajib dari target SPK atau USPK.
   - Rincian bobot Work Breakdown Structure (WBS 100%).
   - Matriks jadwal Gantt mingguan per pekerjaan teknis (`ScheduleGanttMatrix`) dan dialog adendum revisi jadwal (`ScheduleRevisionDialog`).
   - Bill of Quantity (BOQ) teknis lapangan.

### B. Universal collaboration drawer (`Sheet`)

Pengguna dapat membuka drawer dari header proyek lewat tombol `Berkas dan diskusi` (dilengkapi lencana jumlah komentar dan lampiran). Drawer memuat 3 tab:

1. Tab komentar dan diskusi: editor rich-text Tiptap (`comment-form.tsx`) dengan autokomplet `@mention` pengguna (`mention-suggestion-popover.tsx`, maksimal 20 mention), pemilih referensi nomor dokumen `#` (`document-suggestion-popover.tsx`) untuk AFCE, PR, PO, USPK, SPK, dan BAST, serta chip navigasi klik-langsung (`comment-content.tsx`).
2. Tab berkas digital: repositori dokumen proyek dengan dialog unggah ke Cloudflare R2 presigned URL (`/api/upload/presign`, batas 15 MB, validasi magic bytes objek R2, registri `StorageObject`) atau fallback `/api/upload` (`GDriveUploadDialog`), dialog penautan URL Google Drive (`GDriveLinkDialog`), pratinjau aman (`/api/files/[fileId]/preview` dengan `ETag`), serta unduhan presigned (`/api/files/[fileId]/download`).
3. Tab jejak audit proyek: riwayat mutasi khusus untuk proyek bersangkutan sesuai izin peran.

### C. Kompatibilitas sub-rute lama (redirect kanonik)

Sepuluh sub-rute lama tetap dipertahankan sebagai Server Component `redirect()` menuju hub kanonik agar tautan langsung tetap berfungsi:

- `/workspace/[projectId]/pr` -> `/workspace/[projectId]/procurement?track=barang`
- `/workspace/[projectId]/po` -> `/workspace/[projectId]/procurement?track=barang`
- `/workspace/[projectId]/services` -> `/workspace/[projectId]/procurement?track=jasa`
- `/workspace/[projectId]/uspk` -> `/workspace/[projectId]/procurement?track=jasa`
- `/workspace/[projectId]/technical-evaluation` -> `/workspace/[projectId]/procurement?track=jasa`
- `/workspace/[projectId]/spk` -> `/workspace/[projectId]/procurement?track=jasa`
- `/workspace/[projectId]/progress` -> `/workspace/[projectId]/execution?tab=progress`
- `/workspace/[projectId]/schedule` -> `/workspace/[projectId]/execution?tab=schedule`
- `/workspace/[projectId]/survey-boq` -> `/workspace/[projectId]/execution?tab=boq`
- `/workspace/[projectId]/work-items` -> `/workspace/[projectId]/execution?tab=wbs`

Tiga rute kolaborasi berikut tetap berdiri sebagai halaman penuh sekaligus dapat dibuka melalui `CollaborationDrawer`:

- `/workspace/[projectId]/documents`
- `/workspace/[projectId]/comments`
- `/workspace/[projectId]/history`

---

## 3. Alur pelaporan (`/reports`) dan pengaturan (`/settings`)

### A. Hub pelaporan (`/reports` - 4 tab dan submenu sidebar)

1. Portofolio dan anggaran (`/reports?tab=portfolio`): filter multi-PT, kebun, status, EWS, dan rentang tanggal; kartu KPI, grafik Recharts (`PortfolioCharts`), tabel rincian lokasi serta proyek, dan ekspor Excel (`.xlsx`), CSV, serta Cetak.
2. Ringkasan proyek WM (`/reports?tab=wm-summary`): rincian per item pekerjaan dan nomor PO, tenggat PR dan PO, drawer edit langsung (`WmSummaryEditDrawer`), serta ekspor `.xlsx`, unduh atau salin PNG, dan PDF berbasis PNG capture (`jsPDF`).
3. Laporan mingguan (`/reports?tab=weekly-outlook`): capaian mingguan proyek, grafik status outlook (`WeeklyOutlookCharts`), tabel proyek perhatian khusus (`WeeklyAttentionTable`), drawer edit kendala serta tindakan korektif (`WeeklyOutlookEditDrawer`), pratinjau deck slide 16:9 (`WeeklySlidePreview`), ekspor `.xlsx`, unduh atau salin PNG per slide maupun semua slide, dan ekspor PDF 16:9 (`jsPDF`).
4. Matriks progres mingguan (`/reports?tab=weekly-matrix`): matriks rencana terhadap realisasi volume mingguan (MI) per item pekerjaan dengan pemilih tahun, bulan, dan minggu aktif mengikuti konfigurasi `/master-data/reporting-calendar`, drawer edit langsung (`WeeklyMatrixEditDrawer`), serta ekspor `.xlsx`, CSV, unduh atau salin PNG, dan PDF (`jsPDF`).

### B. Hub pengaturan (`/settings` - 5 sub-tab terkelompok)

1. Akun: `Profil pengguna` (`?tab=profile`) dan `Keamanan dan akses` (`?tab=security` untuk ganti kata sandi dan ringkasan hak akses PT).
2. Preferensi: `Tampilan dan antarmuka` (`?tab=appearance`) dan `Notifikasi dan peringatan` (`?tab=notifications`).
3. Administrasi (khusus `ADMIN`): `Pemeliharaan sistem` (`?tab=maintenance`) untuk ekspor backup JSON, seed 8 proyek demo, hapus transaksi demo dengan konfirmasi frasa `"HAPUS DATA DEMO"` (dan pengaman produksi `ALLOW_PROD_DEMO_RESET`), reset produksi kosong, serta reset onboarding semua pengguna.

---

## 4. Matriks pemetaan lengkap alur kerja

| No | Tahap workflow (sesuai `WORKFLOW.md`) | Status cakupan | Rute halaman utama | Komponen UI utama |
|---|---|---|---|---|
| 1 | Inisiasi proyek baru (`PLANNED`) | Lengkap (siap produksi) | `/workspace/new`, `/workspace`, `/workspace/[projectId]` | `src/app/workspace/new/page.tsx`, `smart-action-stepper.tsx` |
| 2 | Pembuatan AFCE awal (`DRAFT` + data SAP) | Lengkap (siap produksi) | `/workspace/new` (Langkah 4), `/workspace/[projectId]/afce` | `afce-create-dialog.tsx`, `afce-edit-dialog.tsx` |
| 3 | Pencatatan approval AFCE manual (9 level via SAP) | Lengkap (siap produksi) | `/workspace/[projectId]/afce` | `afce-stepper.tsx`, `afce-action-dialog.tsx`, `approval-sheet-download-button.tsx` |
| 4A.1 | Jalur barang: PR rilis (nomor internal, SAP, `poDeadlineDate`) | Lengkap (siap produksi) | `/workspace/[projectId]/procurement?track=barang` | `pr-record-dialog.tsx` |
| 4A.2 | Jalur barang: Evaluasi vendor (guardrail buat PO) | Lengkap (siap produksi) | `/workspace/[projectId]/procurement?track=barang` | `vendor-evaluation-dialog.tsx` |
| 4A.3 | Jalur barang: PO diterbitkan (`1 PR : N PO`, `materialDeadlineDate`) | Lengkap (siap produksi) | `/workspace/[projectId]/procurement?track=barang` | `po-create-dialog.tsx` |
| 4A.4 | Jalur barang: GR dan BAST barang (GR parsial atau penuh dan BAST formal) | Lengkap (siap produksi) | `/workspace/[projectId]/procurement?track=barang` | `gr-receipt-dialog.tsx`, `goods-handover-dialog.tsx` |
| 4B.1 | Jalur jasa: Usulan SPK (USPK kontraktor atau `Swakelola`) | Lengkap (siap produksi) | `/workspace/[projectId]/procurement?track=jasa` | `uspk-create-dialog.tsx` |
| 4B.2 | Jalur jasa: Evaluasi teknis jasa (rekomendasi kelaikan) | Lengkap (siap produksi) | `/workspace/[projectId]/procurement?track=jasa` | `technical-evaluation-dialog.tsx` |
| 4B.3 | Jalur jasa: Penerbitan SPK resmi (`1 USPK : 1 SPK`) | Lengkap (siap produksi) | `/workspace/[projectId]/procurement?track=jasa` | `spk-create-dialog.tsx` |
| 4B.4 | Jalur jasa: Pelaksanaan fisik dan progres (harian atau mingguan dan adendum) | Lengkap (siap produksi) | `/workspace/[projectId]/execution?tab=progress` | `daily-progress-dialog.tsx`, `weekly-progress-dialog.tsx`, `scurve-chart.tsx`, `schedule-revision-dialog.tsx` |
| 4B.5 | Jalur jasa: BAST jasa (`PHO` dan `FHO`) | Lengkap (siap produksi) | `/workspace/[projectId]/procurement?track=jasa` | `service-handover-dialog.tsx` |
| 5 | Penyelesaian proyek (`COMPLETED`) | Lengkap (siap produksi) | `/workspace/[projectId]` | `project-closing-dialog.tsx`, `smart-action-stepper.tsx`, `status-pill.tsx` |
