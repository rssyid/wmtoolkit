# CONTEXT.md - Konteks proyek WM-Toolkit

## Deskripsi

WM-Toolkit adalah aplikasi web untuk mencatat dan memantau proyek teknis perkebunan kelapa sawit. Setelah AFCE disetujui di SAP, alur kerja terbagi menjadi dua jalur paralel:

- Jalur barang: PR -> Evaluasi vendor -> PO -> Goods Receipt (GR) -> BAST barang.
- Jalur jasa: USPK (kontraktor atau swakelola) -> Evaluasi teknis -> SPK -> Pelaksanaan proyek -> BAST jasa (PHO atau FHO).

Satu proyek dapat menjalankan kedua jalur secara bersamaan. Tim mencatat persetujuan AFCE secara manual berdasarkan dokumen dan bukti dari SAP.

## Pengguna dan peran

Aplikasi menerapkan 4 peran RBAC dengan isolasi perusahaan secara fail-closed melalui `assignedCompanyIds`:

- Admin: mengakses seluruh perusahaan (PT), mengelola akun pengguna dan penugasan PT, mengatur 10 sub-modul master data (termasuk kalender pelaporan mingguan), menyusun matriks approval 9 level, menjalankan pemeliharaan sistem, mengelola Recycle Bin permanen, serta membaca Audit Log penuh.
- PIC: hanya melihat proyek pada PT yang ditugaskan Admin; hanya dapat mengubah, mengarsipkan, menutup, dan memperbarui dokumen proyek miliknya sendiri; dapat melihat proyek lain di PT yang sama dan menulis komentar.
- Approver: melihat proyek dalam PT yang ditugaskan Admin; mencatat realisasi approval AFCE, Evaluasi vendor, dan Evaluasi teknis.
- Viewer: membaca proyek dalam PT yang ditugaskan Admin; menulis komentar Tiptap beserta `@mention` (maksimal 20 mention) dan referensi nomor dokumen `#`. Viewer tidak memiliki izin mengunggah berkas.

Audit Log bersifat tetap (immutable) dan hanya dapat dibuka penuh oleh Admin. Sistem menerapkan penguncian baris transaksi (`SELECT ... FOR UPDATE`) untuk seluruh mutasi penting.

## Skala operasional

- Pengguna aktif: kurang dari 20 orang.
- Proyek aktif: 50 hingga 200 proyek.

## Keputusan arsitektur dan operasional

- Validasi data: formulir menandai kolom wajib dengan `*`, menampilkan pesan galat langsung di kolom terkait, meminta konfirmasi sebelum hapus, serta mendukung soft delete dan pemulihan di Recycle Bin.
- Penyimpanan berkas hybrid: sistem memprioritaskan Cloudflare R2 melalui presigned URL (`/api/upload/presign`, batas 15 MB) dengan siklus status `StorageObject` (`PENDING` lalu `VERIFIED` setelah validasi magic bytes objek R2, termasuk header `.dwg` `AC10`), otorisasi akses berkas eksak per proyek dan PT, unduhan redirect HTTP 307, serta pratinjau `ETag` atau 304 (`/api/files/[fileId]/preview`). Google Drive API dan tautan URL Drive (`/api/upload`) tetap tersedia sebagai jalur alternatif.
- Kolaborasi komentar: editor rich-text berbasis Tiptap mendukung autokomplet `@mention` pengguna, pemilih referensi nomor dokumen `#` (AFCE, PR, PO, USPK, SPK, dan BAST), serta chip navigasi yang langsung menuju dokumen terkait.
- Pelaporan dan ekspor: halaman `/reports` menyediakan 4 tab (`Portofolio dan anggaran`, `Ringkasan proyek WM`, `Laporan mingguan`, dan `Matriks progres mingguan`) dengan filter multi-PT. Pengguna dapat mengekspor Excel (`.xlsx`), CSV (`Portofolio dan anggaran` serta `Matriks progres mingguan`), PNG (unduh atau salin), PDF berbasis PNG capture (`jsPDF`), pratinjau dan ekspor slide 16:9 pada `Laporan mingguan`, serta Lembar Persetujuan Proyek (PDF dan DOCX).
- Keamanan dan observabilitas: rate limiter persisten berbasis tabel `RateLimitBucket` di PostgreSQL membatasi login (per IP dan per akun, 10 kali per 15 menit), ganti kata sandi, dan akses/unggah berkas. Pencabutan sesi JWT pasca ganti atau reset kata sandi dijaga melalui `User.sessionVersion` (pengguna diarahkan keluar otomatis ke `/login` setelah ganti sandi sendiri). Aplikasi menerapkan Security Headers dan CSP di `next.config.ts`, pengaman `ALLOW_PROD_DEMO_RESET` untuk konfirmasi `"HAPUS DATA DEMO"`, `"MUAT DATA DEMO"`, dan `"PRODUKSI"`, serta header `Server-Timing` lewat `perf-logger.ts`.
- Arsitektur state klien: `AppStateProvider` membagi state ke dalam 5 domain context (`src/context/domains/*`) ditambah `onboarding-context.tsx`, dilengkapi sinkronisasi lintas tab lewat `BroadcastChannel` dan penyimpanan preferensi ringan `wm_toolkit_prefs_v2`.
- Teknologi, hosting, dan CI: Next.js `15.5.29`, React 19, Prisma `7.10.1` (`39` model dan `11` enum, seed di `prisma7.config.ts`), Vercel region `sin1`, Cron `/api/cron/check-deadlines` terproteksi `CRON_SECRET`, serta GitHub Actions CI (Node `24.x`, `pnpm` 12: 1 kali `prisma generate` lewat `postinstall`, `typecheck`, `typecheck:scripts`, `lint` lewat ESLint CLI `--max-warnings 0`, `test` 38 berkas pengujian / 67 suite / 253 test case, dan `pnpm exec next build`).
- Notifikasi: sistem memicu pengingat untuk proyek terlambat, AFCE menunggu approval, tugas baru, serta tenggat proyek, PR, dan PO, dengan pengaturan aktif atau nonaktif per jenis notifikasi.
- Pencarian: pencarian global `Ctrl+K` mengikuti batas PT pengguna; halaman daftar mendukung filter status, PIC, tanggal, dan multi-PT, serta pengurutan dan paginasi.
- Bahasa dan desain: antarmuka memakai Bahasa Indonesia operasional kebun sawit, mengacu pada `docs/DESIGN.md` (tampilan padat operasional dengan Semantic Tokens untuk Light Mode dan Dark Mode) serta aturan kualitas `AGENTS.md`.
- Lisensi dan model: proyek bersifat open source tanpa monetisasi.
