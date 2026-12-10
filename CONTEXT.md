# CONTEXT.md - Konteks Proyek WM-Toolkit

## Deskripsi
WM-Toolkit: aplikasi web untuk MENCATAT dan memonitor proyek teknis perkebunan sawit. Setelah AFCE disetujui, alur bercabang menjadi dua jalur paralel:

- **Jalur Barang**: PR -> Evaluasi Vendor -> PO -> Goods Receipt (GR) -> BAST Barang
- **Jalur Jasa**: USPK (Kontraktor / Swakelola) -> Evaluasi Teknis -> SPK -> Pelaksanaan Proyek (progress) -> BAST Jasa (PHO / FHO)

Satu proyek bisa memiliki kedua jalur sekaligus.

**Penting:** Approval AFCE dicatat MANUAL berdasarkan data SAP.

## Pengguna & Role
- **Admin**: akses penuh semua PT/Perusahaan, kelola user & penugasan PT (`assignedCompanyIds`), master data 9 sub-modul, definisi matriks approval 9 level, pemeliharaan sistem, Recycle Bin permanen, dan Audit Log sistem.
- **PIC**: dibatasi per PT/Perusahaan yang ditugaskan Admin (fail-closed); hanya dapat mengedit, mengarsipkan, menutup, serta memutasi dokumen pada proyek miliknya sendiri; dapat melihat proyek lain di PT yang sama dan berkomentar.
- **Approver**: dibatasi per PT/Perusahaan yang ditugaskan Admin; dapat melihat proyek dalam PT-nya serta mencatat approval AFCE, Evaluasi Vendor, dan Evaluasi Teknis.
- **Viewer**: dibatasi per PT/Perusahaan yang ditugaskan Admin; akses baca proyek dalam PT-nya dan dapat menulis komentar proyek beserta `@mention` (maksimal 20 mention). Tidak memiliki izin unggah berkas.
- Audit Log bersifat immutable dan hanya dapat diakses penuh oleh Admin; mutasi kritis menggunakan penguncian baris transaksi (`SELECT ... FOR UPDATE`).

## Skala
- Pengguna aktif: < 20
- Proyek aktif: 50-200

## Keputusan Penting
- Validasi: field wajib (*), error inline, konfirmasi hapus, soft delete + restore
- Penyimpanan File: hybrid Cloudflare R2 (default terenkripsi via presigned URL `/api/upload/presign` hingga 15 MB, unduh 307 redirect, preview `ETag`/304 `/api/files/[fileId]/...`) dan Google Drive API/link (`/api/upload`)
- Pelaporan & Ekspor: 3 tab `/reports` (`Portofolio & Anggaran`, `Summary Project WM`, `Weekly Report`) dengan filter Multi-PT, ekspor Excel (`.xlsx`), CSV, PNG (unduh/salin), PDF berbasis PNG capture (`jsPDF`), serta unduh Lembar Persetujuan Proyek (PDF & DOCX)
- Keamanan & Observabilitas: rate limiting in-memory (login 10x/15m & upload 30x/5m), Security Headers + CSP di `next.config.ts`, `Server-Timing` melalui `perf-logger.ts`
- Arsitektur State Klien: `AppStateProvider` dipecah ke 5 domain context (`src/context/domains/*`) + `onboarding-context.tsx`, sinkronisasi multi-tab `BroadcastChannel` + preferensi `wm_toolkit_prefs_v2`
- Hosting & CI: Vercel (`sin1`) + GitHub Actions CI (Node `24.x`, `pnpm` 12: `typecheck`, `lint`, `test` 24 suite, `build`), Cron `/api/cron/check-deadlines` terproteksi `CRON_SECRET`
- Notifikasi: proyek terlambat, belum approval, tugas baru, reminder deadline proyek/PR/PO; on/off per tipe
- Pencarian: pencarian universal `Ctrl+K` (terbatas sesuai cakupan PT user); filter status/PIC/tanggal/Multi-PT; sorting; pagination
- Bahasa: Indonesia operasional kebun sawit
- Standar UI/UX: mengacu penuh pada `docs/DESIGN.md` (high-density operasional, Semantic Tokens Light/Dark Mode, bebas AI slop) dan `AGENTS.md`
- Open source, tanpa monetisasi
