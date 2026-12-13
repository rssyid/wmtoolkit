# Workflow - Alur Proses WM-Toolkit (Pencatatan Manual Berbasis SAP)

## Konsep
WM-Toolkit adalah aplikasi PENCATATAN. Persetujuan resmi AFCE tetap diproses di SAP perusahaan, lalu realisasinya dicatat manual per level jabatan. Setelah AFCE berstatus `APPROVED`, alur bercabang menjadi dua jalur paralel yang dapat berjalan bersamaan pada satu proyek.

## Alur Utama
```
User buat proyek (PLANNED) melalui Wizard 4 Langkah (/workspace/new)
   -> PIC buat AFCE (DRAFT) + isi data sesuai SAP
   -> Ajukan & catat approval per level jabatan (dari matriks 9 level):
      nama approver, jabatan, tanggal, aksi (Approve / Revise / Reject), catatan, bukti SAP
      (status dapat berubah ke PENDING_APPROVAL atau NEED_REVISION; jika ditolak menjadi REJECTED)
   -> Semua level wajib tercatat Approved -> status AFCE: APPROVED
        |
        |-- JALUR BARANG (item non-Physical Execution):
        |     PR dibuat & rilis (nomor internal, nomor SAP, poDeadlineDate)
        |     -> Evaluasi Vendor dicatat (RECOMMENDED / NOT_RECOMMENDED)
        |     -> PO dibuat (1 PR : banyak PO) dengan materialDeadlineDate -> rilis
        |     -> Goods Receipt (GR) dicatat parsial / penuh di kebun
        |     -> Serah Terima Barang (BAST Barang) dicatat -> status COMPLETED
        |     (Progres item Material terhitung otomatis dari realisasi PO/GR/BAST)
        |
        +-- JALUR JASA (item Physical Execution):
              USPK dibuat (kontraktor master atau Swakelola Tim Internal Kebun, nilai, target volume)
              -> Evaluasi Teknis dicatat (RECOMMENDED / NOT_RECOMMENDED)
              -> SPK dibuat & diaktifkan (invarian: 1 USPK : 1 SPK aktif)
              -> Pelaksanaan Fisik (input Harian / Mingguan masuk satu kolam volume terpadu)
                 + dukungan Adendum Revisi Jadwal (ScheduleRevision)
              -> Serah Terima Pekerjaan Jasa (BAST Jasa PHO / FHO)
   -> Penutupan proyek resmi melalui ProjectClosingDialog (COMPLETED)
```

Satu proyek BISA menjalankan kedua jalur sekaligus.

## Matriks Approval
Admin mendefinisikan tier anggaran beserta level wajib (`WM -> EM -> GEM -> RH -> PH -> MCA -> CFO -> COO -> Chairman`). User/Approver mengisi realisasi per level pada `/workspace/[projectId]/afce`, menampilkan timeline vertikal `AFCEStepper` (mendukung `Salin Gambar` PNG), serta dapat mengunduh **Lembar Persetujuan Proyek** dalam format PDF atau Word (`.docx`).

## Notifikasi & Pemeriksaan Cron Harian (`/api/cron/check-deadlines`)
Endpoint Cron harian (`0 1 * * *`) menyinkronkan `ewsStatus` proyek (`Normal`, `Warning`, `Critical`) dan membuat notifikasi batch (dengan deduplikasi 24 jam) untuk kondisi berikut:

| Trigger | Penerima | Tipe |
|---|---|---|
| Proyek melewati `targetEndDate` | PIC + Admin | `LATE_PROJECT` |
| AFCE berstatus `PENDING_APPROVAL` | PIC | `PENDING_APPROVAL` |
| Tugas baru / penugasan proyek | PIC | `NEW_TASK` |
| Proyek mendekati `targetEndDate` (H-3 / H-1), PR mendekati `poDeadlineDate` (tanpa PO aktif), atau PO mendekati `materialDeadlineDate` | PIC | `DEADLINE_REMINDER` |

## Soft Delete & Aturan Pemulihan
- `projects`, `afce`, `purchase_requisitions`, `purchase_orders`, `uspk`, dan `spk` memiliki `deletedAt`; penghapusan reguler memindahkan ke Recycle Bin tanpa menghilangkan jejak audit.
- Pemulihan dokumen anak (AFCE, PR, PO, USPK, SPK) mewajibkan proyek induk aktif dan dokumen referensi induk (`PR` untuk `PO`, `USPK` untuk `SPK`) sudah dipulihkan, serta menjaga invarian `1 USPK : 1 SPK` aktif dan maksimal 1 AFCE aktif non-rejected per proyek.

## Pelaporan Berkala & Dokumen Cetak (`/reports`)
- **Portofolio dan anggaran (`?tab=portfolio`):** Rekap multi-PT dengan filter perusahaan, kebun, status, EWS, dan rentang tanggal; mendukung ekspor Excel (`.xlsx`), CSV, dan Cetak.
- **Ringkasan proyek WM (`?tab=wm-summary`):** Rekap item pekerjaan dan rincian nomor PO, tenggat PR/PO, risiko bulanan (`monthlyRiskStatus`), serta catatan laporan (`WmSummaryEditDrawer`), dengan ekspor `.xlsx`, PNG (unduh/salin), dan PDF berbasis PNG capture (`jsPDF`).
- **Laporan mingguan (`?tab=weekly-outlook`):** Pemantauan capaian mingguan per proyek, status perhatian khusus (`needsAttention`), kendala (`weeklyIssue`), dan tindakan korektif (`correctiveAction`) melalui `WeeklyOutlookEditDrawer`, serta pratinjau slide 16:9 dengan ekspor `.xlsx`, PNG, dan PDF berbasis PNG capture (`jsPDF`).
- **Matriks progres mingguan (`?tab=weekly-matrix`):** Pemantauan rencana terhadap realisasi volume mingguan (MI) per item pekerjaan mengikuti konfigurasi `/master-data/reporting-calendar`, dilengkapi `WeeklyMatrixEditDrawer` dan ekspor `.xlsx`, CSV, PNG (unduh/salin), serta PDF berbasis PNG capture (`jsPDF`).

## Otorisasi & Guardrails Workflow Server-Side
- **Akses PT/Company:** Akun non-Admin (`PIC`, `APPROVER`, `VIEWER`) hanya dapat mengakses proyek dan berkas milik PT/Perusahaan pada `assignedCompanyIds`.
- **Kepemilikan PIC:** PIC hanya dapat memutasi dokumen pada proyek miliknya (`picId` / `createdById`), sedangkan proyek milik PIC lain dalam PT yang sama berstatus baca + komentar.
- **Urutan Tahapan Wajib:**
  - PR & USPK tidak dapat dibuat sebelum proyek memiliki dokumen AFCE berstatus `Approved`.
  - PO tidak dapat diterbitkan sebelum PR berstatus `Released` dan memiliki Evaluasi Rekanan `RECOMMENDED`.
  - SPK tidak dapat diterbitkan sebelum USPK berstatus `APPROVED` atau memiliki Evaluasi Teknis `RECOMMENDED` (dan belum ada SPK aktif lain untuk USPK tersebut).
  - BAST Barang berstatus `COMPLETED` mewajibkan minimal 1 pencatatan Goods Receipt (GR) terlebih dahulu.
  - Pencatatan progres fisik harian/mingguan mewajibkan proyek berstatus `IN_PROGRESS` (atau memenuhi syarat eksekusi), item pekerjaan fisik terkait memiliki target volume SPK/USPK, dan menggunakan `SELECT ... FOR UPDATE` untuk mencegah melebihi sisa volume.
