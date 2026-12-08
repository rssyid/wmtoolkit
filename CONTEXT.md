# CONTEXT.md - Konteks Proyek WM-Toolkit

## Deskripsi
WM-Toolkit: aplikasi web untuk MENCATAT dan memonitor proyek teknis perkebunan sawit. Setelah AFCE disetujui, alur bercabang menjadi dua jalur paralel:

- **Jalur Barang**: PR -> Evaluasi Vendor -> PO -> Serah Terima Barang
- **Jalur Jasa**: USPK -> Evaluasi Teknis -> SPK -> Pelaksanaan Proyek (progress)

Satu proyek bisa memiliki kedua jalur sekaligus.

**Penting:** Approval AFCE dicatat MANUAL berdasarkan data SAP.

## Pengguna & Role
- **Admin**: akses penuh semua PT/Perusahaan, kelola user & penugasan PT (`assignedCompanyIds`), master data, definisi matriks approval, Recycle Bin permanen, dan Audit Log sistem.
- **PIC**: dibatasi per PT/Perusahaan yang ditugaskan Admin (fail-closed); hanya dapat mengedit, mengarsipkan, menutup, serta memutasi dokumen pada proyek miliknya sendiri; dapat melihat proyek lain di PT yang sama dan berkomentar.
- **Approver**: dibatasi per PT/Perusahaan yang ditugaskan Admin; dapat melihat proyek dalam PT-nya serta mencatat approval AFCE, Evaluasi Vendor, dan Evaluasi Teknis.
- **Viewer**: dibatasi per PT/Perusahaan yang ditugaskan Admin; akses baca proyek dalam PT-nya dan dapat menulis komentar proyek beserta `@mention` (maksimal 20 mention).
- Audit Log bersifat immutable dan hanya dapat diakses penuh oleh Admin; mutasi kritis menggunakan penguncian baris transaksi (`FOR UPDATE`).

## Skala
- Pengguna aktif: < 20
- Proyek aktif: 50-200

## Keputusan Penting
- Validasi: field wajib (*), error inline, konfirmasi hapus, soft delete + restore
- Penyimpanan File: hybrid Cloudflare R2 (default terenkripsi via `/api/upload/presign` & `/api/files/[fileId]/...`) dan Google Drive API/link
- Hosting & CI: Vercel + GitHub Actions CI (`typecheck`, `lint`, `test`, `build`), Cron `/api/cron/check-deadlines` terproteksi `CRON_SECRET`
- Notifikasi: proyek terlambat, belum approval, tugas baru, reminder deadline; on/off per tipe
- Pencarian: pencarian universal `Ctrl+K` (terbatas sesuai cakupan PT user); filter status/PIC/tanggal; sorting; pagination
- MVP: SEMUA fitur masuk rilis pertama
- Bahasa: Indonesia
- Standar UI/UX: mengacu penuh pada `docs/DESIGN.md` (high-density operasional, Semantic Tokens Light/Dark Mode, bebas AI slop) dan `AGENTS.md`
- Open source, tanpa monetisasi
