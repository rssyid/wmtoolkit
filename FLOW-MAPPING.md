# Pemetaan Alur Kerja WM-Toolkit (FLOW-MAPPING)

> **Dokumen Referensi:** `AUDIT.md`, `docs/WORKFLOW.md`, `docs/PRD.md`, `docs/DATA-MODEL.md`, `docs/MVP-SCOPE.md`, `CONTEXT.md`  
> **Tanggal Pembaruan:** Desember 2026  
> **Status:** Terimplementasi Full-Stack - Seluruh alur end-to-end terhubung ke PostgreSQL (Prisma 7 ORM), Server Actions Next.js, NextAuth v5, serta penyimpanan hybrid Cloudflare R2 (default presigned URL) + Google Drive API.

---

## 1. Diagram Alur Kerja End-to-End & Status Halaman

Berikut adalah visualisasi alur kerja lengkap WM-Toolkit dari inisiasi hingga penyelesaian proyek, termasuk pelaporan dan pengaturan:

```mermaid
flowchart TD
    classDef covered fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#14532d;

    W1["1. Pembuatan Proyek Baru (Status: PLANNED)\nWizard 4 Langkah (/workspace/new)"]:::covered
    W2["2. Pembuatan Dokumen AFCE (Status: DRAFT) + Data SAP"]:::covered
    W3["3. Pencatatan Persetujuan Berjenjang AFCE per Level Jabatan\n(/workspace/[id]/afce + Salin Gambar + PDF/DOCX)"]:::covered
    W4{"Persetujuan Lengkap?\nStatus AFCE: APPROVED"}:::covered

    W1 --> W2 --> W3 --> W4

    %% Percabangan Paralel
    W4 -->|Cabang 1: Jalur Barang| B1["4A.1 Rilis Purchase Requisition (PR SAP + poDeadlineDate)\n(/workspace/[id]/procurement?track=barang)"]:::covered
    B1 --> B2["4A.2 Pencatatan Evaluasi Vendor Rekanan Barang\n(Guardrail Proteksi Pembuatan PO)"]:::covered
    B2 --> B3["4A.3 Penerbitan Purchase Order (PO) 1:N & Material Items\n(+ materialDeadlineDate)"]:::covered
    B3 --> B4["4A.4 Pencatatan Goods Receipt (GR Parsial/Penuh) & BAST Barang\n(Progres Item Material Terhitung Otomatis)"]:::covered

    W4 -->|Cabang 2: Jalur Jasa| J1["4B.1 Pembuatan Usulan SPK (USPK: Kontraktor / Swakelola)\n(/workspace/[id]/procurement?track=jasa)"]:::covered
    J1 --> J2["4B.2 Pencatatan Evaluasi Teknis Rekanan Jasa\n(Rekomendasi Kelaikan Kerja)"]:::covered
    J2 --> J3["4B.3 Penerbitan Kontrak SPK Resmi 1:1\n(Terikat pada workItemId Fisik)"]:::covered
    J3 --> J4["4B.4 Pelaksanaan Fisik & Progres Harian/Mingguan\n(/workspace/[id]/execution + Adendum Jadwal)"]:::covered
    J4 --> J5["4B.5 BAST Pekerjaan Jasa (PHO / FHO)\n(ServiceHandover)"]:::covered

    B4 --> Close{"Kedua Jalur Selesai\n& Capaian 100%?"}
    J5 --> Close
    Close --> W5["5. Penutupan Proyek Resmi (Status: COMPLETED)\n(ProjectClosingDialog & Smart Action Stepper)"]:::covered

    subgraph LEGENDA ["Keterangan Status Implementasi"]
        L1["Halaman & Dialog Lengkap (Full-Stack Ready)"]:::covered
    end
```

---

## 2. Arsitektur Terpadu Workspace Proyek

Detail proyek pada `/workspace/[projectId]` diorganisasikan ke dalam **4 Primary Integrated Tabs** ditambah **Universal Collaboration Drawer**:

### A. 4 Primary Integrated Tabs
1. **Ringkasan Proyek (`/workspace/[projectId]`):**
   - *Smart Action Stepper*: Mendeteksi tahapan siklus hidup proyek secara otomatis (`Inisiasi -> AFCE -> Pengadaan -> Kontrak/PO -> Pelaksanaan -> Penutupan`) dan memunculkan tombol aksi kontekstual berikutnya serta `ProjectClosingDialog`.
   - Tombol `ApprovalSheetDownloadButton` untuk mengunduh **Lembar Persetujuan Proyek** (PDF / Word `.docx`).
   - Kartu metrik anggaran belanja investasi vs realisasi, durasi hari baseline vs sisa target, serta log kemajuan harian terkini.
2. **Otorisasi AFCE (`/workspace/[projectId]/afce`):**
   - Matriks wewenang berjenjang 9 level hierarki berdasarkan tier nominal anggaran (`WM -> EM -> GEM -> RH -> PH -> MCA -> CFO -> COO -> Chairman`).
   - Timeline vertikal scrollable (`AFCEStepper`) dilengkapi tombol `Salin Gambar` PNG ke clipboard.
   - Pencatatan aksi persetujuan manual (`Approve` / `Revise` / `Reject`) dengan input nomor dokumen SAP, tanggal verifikasi, dan catatan.
3. **Hub Pengadaan & Kontrak Terpadu (`/workspace/[projectId]/procurement`):**
   - **Sub-Tab Jalur Barang (`?track=barang`):** Daftar PR released, riwayat evaluasi rekanan barang (guardrail tombol `+ Buat PO`), penerbitan PO multi-item material, pencatatan Goods Receipt (GR) parsial/penuh, dan Berita Acara Serah Terima (`BAST Barang`). Progres item Material terhitung otomatis.
   - **Sub-Tab Jalur Jasa (`?track=jasa`):** Daftar usulan USPK (mendukung rekanan master atau `Swakelola (Tim Internal Kebun)`), pencatatan evaluasi kelaikan teknis rekanan, penerbitan kontrak SPK resmi 1:1, pemantauan masa berlaku kontrak, serta pencatatan **BAST Pekerjaan Jasa (`PHO` / `FHO`)** via `ServiceHandoverDialog`.
4. **Hub Pelaksanaan & Progres Terpadu (`/workspace/[projectId]/execution`):**
   - Grafik Kurva-S Recharts rencana vs realisasi kumulatif mingguan (`SCurveChart`, lazy loaded).
   - Pencatatan log aktivitas harian dan mingguan dalam satu kolam volume terpadu khusus item pekerjaan fisik bersumber wajib dari target SPK/USPK.
   - Rincian bobot Work Breakdown Structure (WBS 100%).
   - Matriks jadwal Gantt mingguan per gugus pekerjaan teknis (`ScheduleGanttMatrix`) dan dialog adendum revisi jadwal waktu (`ScheduleRevisionDialog`).
   - Bill of Quantity (BOQ) teknis lapangan.

### B. Universal Collaboration Drawer (`Sheet`)
- Dapat dibuka dari header proyek permanen melalui tombol **"Berkas & Diskusi"** (dengan badge jumlah komentar + lampiran).
- Menampung 3 tab fungsional:
  1. **Tab Komentar & Diskusi:** Percakapan tim dengan autokomplet mention `@user` (maksimal 20 mention) dan cap waktu.
  2. **Tab Berkas Digital:** Repositori dokumen proyek, dialog unggah berkas ke Cloudflare R2 presigned URL (`/api/upload/presign` hingga 15 MB) atau fallback `/api/upload` (`GDriveUploadDialog`), dialog penautan tautan Google Drive (`GDriveLinkDialog`), serta pratinjau aman (`/api/files/[fileId]/preview` dengan `ETag`) dan unduhan presigned (`/api/files/[fileId]/download`).
  3. **Tab Jejak Audit Proyek:** Rekaman riwayat aktivitas mutasi khusus untuk proyek bersangkutan (untuk peran berwenang).

### C. Kompatibilitas Sub-Rute Lama (Redirect Kanonik)
Sepuluh sub-rute lama dipertahankan sebagai Server Component `redirect()` menuju hub kanonik untuk menjaga kompatibilitas tautan langsung (*direct deep-linking*):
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

Rute kolaborasi berikut tetap berdiri sebagai halaman terpisah sekaligus dapat diakses melalui `CollaborationDrawer`:
- `/workspace/[projectId]/documents`
- `/workspace/[projectId]/comments`
- `/workspace/[projectId]/history`

---

## 3. Alur Pelaporan (`/reports`) & Pengaturan (`/settings`)

### A. Hub Pelaporan (`/reports` - 3 Tab + Submenu Sidebar)
1. **Portofolio & Anggaran (`/reports?tab=portfolio`):** Filter Multi-PT, kebun, status, EWS, dan rentang tanggal; KPI ringkas, grafik Recharts (`PortfolioCharts`), tabel rincian lokasi & proyek, serta ekspor Excel (`.xlsx`), CSV, dan Cetak.
2. **Summary Project WM (`/reports?tab=wm-summary`):** Rincian per item pekerjaan & nomor PO, tenggat PR/PO, drawer edit inline (`WmSummaryEditDrawer`), serta ekspor `.xlsx`, unduh/salin PNG, dan PDF berbasis PNG capture (`jsPDF`).
3. **Weekly Report (`/reports?tab=weekly-outlook`):** Pemantauan capaian mingguan proyek, grafik status outlook (`WeeklyOutlookCharts`), tabel proyek perhatian khusus (`WeeklyAttentionTable`), drawer edit kendala & tindakan korektif (`WeeklyOutlookEditDrawer`), serta ekspor `.xlsx`, PNG, dan PDF berbasis PNG capture (`jsPDF`).

### B. Hub Pengaturan (`/settings` - 5 Sub-Tab Terkelompok)
1. **Akun:** `Profil Pengguna` (`?tab=profile`) dan `Keamanan & Akses` (`?tab=security` untuk ganti kata sandi & ringkasan hak akses PT).
2. **Preferensi:** `Tampilan & Antarmuka` (`?tab=appearance`) dan `Notifikasi & Peringatan` (`?tab=notifications`).
3. **Administrasi (khusus `ADMIN`):** `Pemeliharaan Sistem` (`?tab=maintenance`) untuk ekspor backup JSON, seed 8 proyek demo, hapus transaksi demo, reset produksi kosong, dan reset onboarding semua pengguna.

---

## 4. Matriks Pemetaan Lengkap Alur Kerja

| No | Tahap Workflow (Sesuai `WORKFLOW.md`) | Status Coverage | Rute Halaman Utama | Komponen UI Utama |
|---|---|---|---|---|
| **1** | **Inisiasi Proyek Baru** (`PLANNED`) | Lengkap (Full-Stack) | `/workspace/new`, `/workspace`, `/workspace/[projectId]` | `src/app/workspace/new/page.tsx`, `smart-action-stepper.tsx` |
| **2** | **Pembuatan AFCE Awal** (`DRAFT` + Data SAP) | Lengkap (Full-Stack) | `/workspace/new` (Step 3), `/workspace/[projectId]/afce` | `afce-create-dialog.tsx`, `afce-edit-dialog.tsx` |
| **3** | **Pencatatan Approval AFCE Manual** (9 level via SAP) | Lengkap (Full-Stack) | `/workspace/[projectId]/afce` | `afce-stepper.tsx`, `afce-action-dialog.tsx`, `approval-sheet-download-button.tsx` |
| **4A.1** | **Jalur Barang: PR Rilis** (Nomor internal, SAP, `poDeadlineDate`) | Lengkap (Full-Stack) | `/workspace/[projectId]/procurement?track=barang` | `pr-record-dialog.tsx` |
| **4A.2** | **Jalur Barang: Evaluasi Vendor** (Guardrail Buat PO) | Lengkap (Full-Stack) | `/workspace/[projectId]/procurement?track=barang` | `vendor-evaluation-dialog.tsx` |
| **4A.3** | **Jalur Barang: PO Diterbitkan** (`1 PR : N PO`, `materialDeadlineDate`) | Lengkap (Full-Stack) | `/workspace/[projectId]/procurement?track=barang` | `po-create-dialog.tsx` |
| **4A.4** | **Jalur Barang: GR & BAST Barang** (GR parsial/penuh & BAST formal) | Lengkap (Full-Stack) | `/workspace/[projectId]/procurement?track=barang` | `gr-receipt-dialog.tsx`, `goods-handover-dialog.tsx` |
| **4B.1** | **Jalur Jasa: Usulan SPK (USPK)** (Kontraktor / `Swakelola`) | Lengkap (Full-Stack) | `/workspace/[projectId]/procurement?track=jasa` | `uspk-create-dialog.tsx` |
| **4B.2** | **Jalur Jasa: Evaluasi Teknis Jasa** (Rekomendasi kelaikan) | Lengkap (Full-Stack) | `/workspace/[projectId]/procurement?track=jasa` | `technical-evaluation-dialog.tsx` |
| **4B.3** | **Jalur Jasa: Penerbitan SPK Resmi** (`1 USPK : 1 SPK`) | Lengkap (Full-Stack) | `/workspace/[projectId]/procurement?track=jasa` | `spk-create-dialog.tsx` |
| **4B.4** | **Jalur Jasa: Pelaksanaan Fisik & Progres** (Harian/Mingguan & Adendum) | Lengkap (Full-Stack) | `/workspace/[projectId]/execution?tab=progress` | `daily-progress-dialog.tsx`, `weekly-progress-dialog.tsx`, `scurve-chart.tsx`, `schedule-revision-dialog.tsx` |
| **4B.5** | **Jalur Jasa: BAST Jasa (`PHO` / `FHO`)** | Lengkap (Full-Stack) | `/workspace/[projectId]/procurement?track=jasa` | `service-handover-dialog.tsx` |
| **5** | **Penyelesaian Proyek** (`COMPLETED`) | Lengkap (Full-Stack) | `/workspace/[projectId]` | `project-closing-dialog.tsx`, `smart-action-stepper.tsx`, `status-pill.tsx` |
