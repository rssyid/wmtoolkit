# PRD - Dokumen kebutuhan produk WM-Toolkit

## 1. Tujuan

WM-Toolkit membantu tim perkebunan kelapa sawit mencatat dan memantau proyek teknis secara tertib, mulai dari infrastruktur air, tanggul, drainase, jembatan, jalan, hingga pengadaan barang dan jasa. Setelah AFCE berstatus disetujui di SAP, satu proyek dapat menjalankan jalur barang dan jalur jasa secara paralel sampai penutupan resmi.

## 2. Target pengguna (4 peran RBAC dan isolasi PT)

- Admin: mengakses seluruh perusahaan (PT), mengelola pengguna dan penugasan PT (`assignedCompanyIds`), mengatur 10 sub-modul master data (termasuk kalender pelaporan mingguan), menyusun matriks approval 9 level, mengelola RBAC, menjalankan pemeliharaan sistem, membersihkan Recycle Bin permanen, dan memeriksa Audit Log sistem.
- PIC: terbatas secara fail-closed pada perusahaan dalam `assignedCompanyIds`; membuat dan mengelola proyek miliknya sendiri (`picId` atau `createdById`), mencatat dokumen pengadaan serta progres fisik, dan berdiskusi pada proyek di PT yang sama.
- Approver: terbatas secara fail-closed pada `assignedCompanyIds`; memantau proyek dalam PT-nya serta mencatat realisasi approval AFCE, Evaluasi vendor (barang), dan Evaluasi teknis (jasa).
- Viewer: terbatas secara fail-closed pada `assignedCompanyIds`; membaca data proyek dalam PT-nya serta menulis komentar Tiptap dengan `@mention` (maksimal 20 mention per komentar) dan referensi dokumen `#`. Viewer tidak dapat mengunggah berkas.

## 3. Fitur utama (MVP terimplementasi dan pengembangan terkini)

### F1. CRUD proyek, WBS, BOQ, jadwal, dan progres

- Wizard pembuatan proyek 4 langkah (`/workspace/new`), pengeditan data, soft delete dan pemulihan di Recycle Bin, serta penutupan proyek resmi (`ProjectClosingDialog`).
- Multi-lokasi per proyek (wilayah, perusahaan PT, unit kebun, dan blok atau afdeling), jadwal baseline dengan pemilih kalender Indonesia (`DatePickerInput`), WBS (validasi total bobot tepat 100%), Bill of Quantity (BOQ), serta adendum revisi jadwal (`ScheduleRevision`).
- Pencatatan progres fisik harian dan mingguan dalam satu kolam volume terpadu khusus item fisik, bersumber wajib dari target SPK atau USPK, dengan perhitungan persentase otomatis di klien dan server disertai foto lapangan.

### F2. Pencatatan approval AFCE (manual berbasis SAP)

- Admin mengatur matriks approval 9 level berdasarkan rentang nominal anggaran (`WM -> EM -> GEM -> RH -> PH -> MCA -> CFO -> COO -> Chairman`).
- Status AFCE mengikuti alur `DRAFT -> PENDING_APPROVAL -> APPROVED`, `NEED_REVISION`, atau `REJECTED`.
- Pengguna atau Approver mencatat realisasi manual tiap level (nama approver, jabatan, tanggal, aksi `Approve`, `Revise`, atau `Reject`, nomor dokumen SAP, catatan, dan bukti SAP).
- Tampilan timeline vertikal (`AFCEStepper`) menyediakan tombol `Salin Gambar` ke clipboard serta tombol unduh Lembar Persetujuan Proyek dalam format PDF (`jsPDF`) maupun Word (`.docx`).

### F3. Jalur barang: PR -> Evaluasi vendor -> PO -> GR -> BAST

- PR: terhubung ke AFCE berstatus `Approved`, menyimpan nomor internal dan SAP, memilih item non-`Physical Execution`, serta mencatat `poDeadlineDate`.
- Evaluasi vendor: entitas khusus dengan status `RECOMMENDED` atau `NOT_RECOMMENDED` yang menjadi syarat wajib sebelum menerbitkan PO.
- PO multi-item: terhubung ke PR (1 PR ke banyak PO) dan vendor terpilih, dilengkapi `materialDeadlineDate`.
- Goods Receipt (GR) dan BAST barang: mencatat penerimaan fisik parsial atau penuh (`GoodsReceipt`) sebelum penyelesaian `GoodsHandover` (BAST). Sistem menghitung progres item material secara otomatis dari realisasi PO, GR, dan BAST.

### F4. Jalur jasa: USPK -> Evaluasi teknis -> SPK -> Pelaksanaan -> PHO dan FHO

- USPK: terhubung ke AFCE `Approved` dan item pekerjaan fisik, mendukung vendor dari master data maupun opsi `Swakelola (Tim Internal Kebun)`.
- Evaluasi teknis: mencatat penilaian kelaikan rekanan jasa (`RECOMMENDED` atau `NOT_RECOMMENDED`).
- SPK: mencatat kontrak resmi 1:1 per USPK yang terikat pada `workItemId` fisik terkait.
- Pelaksanaan dan BAST jasa: mencatat realisasi fisik harian atau mingguan serta berita acara serah terima pekerjaan jasa `PHO` (Provisional Hand Over) dan `FHO` (Final Hand Over) melalui `ServiceHandover`.

### F5. Komentar rich-text, mention, dan referensi nomor dokumen

- Diskusi per proyek tersedia di `CollaborationDrawer` dan `/workspace/[projectId]/comments` menggunakan editor rich-text Tiptap (tebal, miring, garis bawah, coret, daftar, dan kode).
- Autokomplet `@mention` memudahkan pengguna menyebut hingga 20 rekan tim dalam satu komentar.
- Pemilih referensi nomor dokumen `#` menampilkan daftar dokumen proyek aktif (AFCE, PR, PO, USPK, SPK, dan BAST) lalu merendernya sebagai chip navigasi yang langsung mengarah ke halaman dokumen terkait.
- Pemilik komentar atau Admin dapat menghapus komentar sesuai izin peran.

### F6. Penyimpanan berkas cloud (Cloudflare R2 dan Google Drive hybrid)

- Penyimpanan utama memakai Cloudflare R2 melalui presigned upload URL (`/api/upload/presign`, batas 15 MB per berkas), disertai validasi magic bytes objek R2, registri `StorageObject` untuk otorisasi akses eksak per proyek dan PT, unduhan redirect presigned, serta pratinjau inline aman (`/api/files/[fileId]/preview` dengan `ETag`).
- Jalur cadangan server `/api/upload` (Google Drive API atau fallback R2) dan penautan URL Google Drive (`Tautkan Google Drive`) tetap aktif dengan verifikasi izin PT yang sama.

### F7. Notifikasi dan pengingat EWS

- Vercel Cron harian (`/api/cron/check-deadlines`) memicu notifikasi untuk proyek terlambat, AFCE menunggu approval, tenggat PR (`poDeadlineDate`), tenggat material PO (`materialDeadlineDate`), tugas baru, serta pengingat H-3 dan H-1 dengan deduplikasi 24 jam.
- Setiap pengguna dapat mengaktifkan atau menonaktifkan tiap jenis notifikasi melalui `/settings?tab=notifications`.

### F8. Pencarian, filter, pengurutan, dan paginasi

- Pencarian global `Ctrl+K` (`GlobalSearch`) hanya menampilkan data sesuai cakupan PT pengguna.
- Halaman daftar menyediakan filter status, PIC, tanggal, multi-PT, dan kebun, pengurutan kolom pada `CompactTable`, serta paginasi di konsol Audit Log.

### F9. Dashboard dan laporan (`Portofolio dan anggaran`, `Ringkasan proyek WM`, `Laporan mingguan`, dan `Matriks progres mingguan`)

- Halaman `/dashboard` memuat 3 tab (`Ringkasan`, `Linimasa Gantt`, dan `Audit Log`) dengan kartu KPI, dual-track pipeline barang dan jasa, `UnifiedGantt` (mingguan, bulanan, dan kuartalan), Kurva-S, serta Live Audit Feed.
- Halaman `/reports` memuat 4 tab yang terhubung ke submenu sidebar `Laporan`:
  1. `Portofolio dan anggaran`: filter multi-PT, kebun, status, EWS, dan rentang tanggal; grafik Recharts; ekspor Excel (`.xlsx`), CSV, dan Cetak.
  2. `Ringkasan proyek WM`: agregasi per item pekerjaan dan nomor PO, drawer edit catatan serta risiko, ekspor Excel (`.xlsx`), unduh atau salin PNG, dan PDF berbasis PNG capture (`jsPDF`).
  3. `Laporan mingguan`: capaian mingguan proyek, proyek perhatian khusus, kendala dan tindakan korektif, drawer edit langsung, pratinjau deck slide 16:9 (`WeeklySlidePreview`), ekspor Excel (`.xlsx`), unduh atau salin PNG per slide maupun semua slide, serta PDF 16:9 berbasis PNG capture (`jsPDF`).
  4. `Matriks progres mingguan` (`?tab=weekly-matrix`): matriks rencana terhadap realisasi volume mingguan (MI) per item pekerjaan dengan pemilih tahun, bulan, dan minggu aktif berdasarkan kalender pelaporan, drawer edit rencana/realisasi/status/lokasi (`WeeklyMatrixEditDrawer`), serta ekspor Excel (`.xlsx`), CSV, unduh atau salin PNG, dan PDF (`jsPDF`).

### F10. Audit log dan modul operasional pendukung

- Audit Log tetap (immutable): mencatat seluruh mutasi (`AuditLogAction` dan `AuditEntityType`) beserta diff JSON `beforeData` dan `afterData`; akses penuh khusus `ADMIN`.
- Master data (`/master-data/*`): 10 sub-modul khusus `ADMIN` (Lokasi 4 tab, Material, Supplier, Kategori proyek, Tipe proyek, Tipe pengadaan, Matriks approval, RBAC, Manajemen pengguna, dan Kalender pelaporan mingguan di `/master-data/reporting-calendar`).
- Panduan PIC (`/guide`) dan Pengaturan (`/settings`): onboarding interaktif 7 tahap dan 5 tab pengaturan (`Profil pengguna`, `Keamanan dan akses`, `Tampilan dan antarmuka`, `Notifikasi dan peringatan`, serta `Pemeliharaan sistem` dengan konfirmasi frasa `"HAPUS DATA DEMO"`).

## 4. Kebutuhan non-fungsional, keamanan, dan standar UI/UX

- Desain dan aksesibilitas: antarmuka padat operasional mengikuti `docs/DESIGN.md` (baris `38px`, sidebar `240px`, view-switcher bar `44px`, dan `SlideOverDrawer`), mendukung Light Mode dan Dark Mode penuh lewat Semantic Tokens, memenuhi kontras WCAG AA, dapat dioperasikan penuh dengan keyboard (`Tab`, `Enter`, `Space`, dan `Escape`), serta bebas elemen AI slop.
- Keamanan dan keandalan: NextAuth v5 (sesi JWT 8 jam), isolasi PT fail-closed, penguncian baris transaksi (`SELECT ... FOR UPDATE`), rate limiting persisten `RateLimitBucket` di PostgreSQL, otorisasi berkas eksak `StorageObject` dan validasi magic bytes, Security Headers dan CSP di `next.config.ts`, proteksi CSV Formula Injection, serta pemantauan durasi `Server-Timing`.

## 5. Di luar cakupan

Notifikasi email atau WhatsApp eksternal, sinkronisasi kalender eksternal, API publik terbuka, arsitektur multi-tenant SaaS, dan monetisasi berada di luar cakupan aplikasi ini.
