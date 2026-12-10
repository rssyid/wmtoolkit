# WM-Toolkit - Aplikasi Pencatatan & Monitoring Proyek Teknis Perkebunan

Aplikasi internal berbasis web untuk pencatatan dan pemantauan proyek teknis perkebunan sawit (infrastruktur air, tanggul, drainase, jembatan, jalan, dan pengadaan barang/jasa), dibangun dengan Next.js 15 App Router (React 19, TypeScript 5.7), Tailwind CSS 3.4, Radix UI + Semantic Design Tokens ([docs/DESIGN.md](docs/DESIGN.md)), Prisma 7 (`@prisma/adapter-pg`), PostgreSQL (Neon), NextAuth v5, serta penyimpanan berkas hybrid **Cloudflare R2 (default)** dan **Google Drive API**.

---

## Konsep Kunci Operasional

- **Aplikasi Pencatatan (Bukan Approval Otomatis):** WM-Toolkit mendokumentasikan progres dan bukti transaksi secara tertib. Persetujuan resmi AFCE tetap diproses di SAP perusahaan, lalu realisasi approval per level dicatat secara manual disertai nomor dokumen dan bukti SAP.
- **Dua Cabang Pengadaan Paralel:** Setelah AFCE berstatus `Approved`, satu proyek dapat menjalankan cabang **Barang** (`PR -> Evaluasi Vendor -> PO -> Goods Receipt (GR) -> BAST Barang`) dan cabang **Jasa** (`USPK -> Evaluasi Teknis -> SPK -> Pelaksanaan Fisik -> BAST Jasa PHO/FHO`) secara bersamaan.
- **Kontrol Akses 4 Peran & Isolasi PT Fail-Closed:** Hak akses dibagi menjadi `ADMIN`, `PIC`, `APPROVER`, dan `VIEWER`. Seluruh akun non-Admin dibatasi fail-closed sesuai daftar PT/Perusahaan pada `assignedCompanyIds`, sedangkan `PIC` hanya dapat memutasi dokumen pada proyek miliknya sendiri.

---

## Fitur Utama

1. **Inisiasi Proyek & Otorisasi AFCE Berjenjang:**
   - Wizard 4 langkah (`/workspace/new`) mencakup informasi proyek, multi-lokasi (wilayah/PT/kebun/blok tanam), jadwal baseline dengan pemilih kalender interaktif Indonesia (`DatePickerInput`), rincian item pekerjaan (WBS) dengan validasi total bobot `100%`, serta inisiasi dokumen AFCE.
   - **Matriks Approval AFCE 9 Level** (`WM -> EM -> GEM -> RH -> PH -> MCA -> CFO -> COO -> Chairman`) sesuai rentang tier anggaran, dilengkapi pencatatan manual nomor dan bukti SAP pada `/workspace/[projectId]/afce`, aksi `Approve` / `Revise` (`NEED_REVISION`) / `Reject`, timeline vertikal scrollable (`AFCEStepper`) dengan tombol **Salin Gambar** PNG, serta unduh **Lembar Persetujuan Proyek** format **PDF** (`jsPDF`) dan **Word** (`.docx`).

2. **Hub Pengadaan Barang & Jasa (`/workspace/[projectId]/procurement`):**
   - **Jalur Barang (`?track=barang`):** `PR -> Evaluasi Vendor (RECOMMENDED) -> PO Multi-Item -> Goods Receipt (GR Parsial/Penuh) -> BAST Barang`.
     - Dialog PR menyaring item pekerjaan non-`Physical Execution` dan mendukung pencatatan `poDeadlineDate` serta `materialDeadlineDate` pada PO.
     - Progres item Material (`type === "Material"` / fase `Supporting Materials`) dihitung otomatis dari realisasi PO/GR/BAST sehingga tidak diinput manual pada form progres fisik.
   - **Jalur Jasa (`?track=jasa`):** `USPK -> Evaluasi Teknis -> Kontrak SPK (1 USPK : 1 SPK) -> BAST Jasa (PHO / FHO)`.
     - Dialog USPK khusus menampilkan item pekerjaan fisik dan menyediakan pilihan **`Swakelola (Tim Internal Kebun)`** di samping daftar supplier/kontraktor.
     - Kontrak SPK terikat ketat pada masing-masing `workItemId` fisik terkait, dan serah terima pekerjaan jasa dicatat melalui `ServiceHandover` untuk tahapan **`PHO`** maupun **`FHO`**.

3. **Hub Pelaksanaan & Kurva-S Otomatis (`/workspace/[projectId]/execution`):**
   - **Input Realisasi Khusus Pekerjaan Fisik:** Form *Input Progres Harian Cepat*, *Dialog Harian*, dan *Dialog Mingguan* hanya menampilkan item pekerjaan fisik (`Physical` / `Physical Execution`).
   - **Sumber Target Wajib USPK/SPK & Satu Kolam Volume Terpadu:** Target volume dan satuan wajib ditarik dari SPK aktif atau USPK item terkait (termasuk Swakelola). Input volume tambahan baik melalui Harian maupun Mingguan masuk ke satu kolam volume yang sama, memotong sisa terhadap target secara langsung, dan menghitung persentase progres otomatis (`Auto` / `readOnly`) beserta penguncian transaksi (`SELECT ... FOR UPDATE`) di sisi server.
   - **Kurva-S Otomatis, Gantt, BOQ, & Penutupan Proyek:** Grafik Kurva-S mengagregasi garis Rencana Baseline tertimbang bobot WBS dan Realisasi Aktual mingguan. Tersedia pula pengelolaan WBS (`?tab=wbs`), Matriks Jadwal Gantt & Adendum (`?tab=schedule`), Survey & BOQ (`?tab=boq`), serta penutupan proyek resmi (`ProjectClosingDialog`).
   - **Kolaborasi & Penyimpanan Berkas Hybrid:** Panel `CollaborationDrawer` di header proyek untuk komentar tim dengan `@mention` (maks 20), unggah berkas hingga `15 MB` ke **Cloudflare R2** via presigned URL (`/api/upload/presign`), fallback **Google Drive API** (`/api/upload`), penautan tautan Google Drive, pratinjau aman (`ETag`/`304`), serta unduhan terotorisasi per PT.

4. **Dashboard, Portofolio, Laporan 3 Tab, & Tata Kelola:**
   - `/login`: Halaman autentikasi dengan kartu editorial ilustrasi lahan gambut, validasi form inline, dan rate limit login.
   - `/dashboard`: 3 tab (`Ringkasan`, `Linimasa Gantt`, `Audit Log`) dengan ringkasan KPI, pipeline Jalur Barang vs Jalur Jasa, indikator Early Warning System (`Normal`, `Warning`, `Critical`), `UnifiedGantt`, serta konsol Audit Log + JSON Diff Inspector khusus Admin.
   - `/workspace`: Portofolio proyek dalam tampilan `Daftar`, `Papan Status`, dan `Linimasa`, lengkap dengan `SlideOverDrawer` preview cepat dan `Recycle Bin` pemulihan soft delete.
   - `/reports` (terintegrasi dengan submenu lipat *Laporan* di sidebar):
     - `Portofolio & Anggaran` (`?tab=portfolio`): Filter Multi-PT, kebun, status, EWS, tanggal; grafik Recharts; ekspor Excel (`.xlsx`), CSV, dan Cetak.
     - `Summary Project WM` (`?tab=wm-summary`): Breakdown item pekerjaan per nomor PO dan tenggat PR/PO, drawer edit catatan/risiko, serta ekspor `.xlsx`, PNG (unduh/salin clipboard), dan PDF berbasis PNG capture (`jsPDF`).
     - `Weekly Report` (`?tab=weekly-outlook`): Pemantauan mingguan proyek, proyek perhatian khusus, kendala, tindakan korektif, drawer edit inline, serta ekspor `.xlsx`, PNG, dan PDF berbasis PNG capture (`jsPDF`).
   - `/notifications` & `/guide`: Pusat notifikasi EWS (terhubung Vercel Cron harian `/api/cron/check-deadlines`) serta Panduan Operasional & Onboarding PIC 7 tahap.
   - `/settings`: 5 sub-tab terkelompok (`Profil Pengguna`, `Keamanan & Akses`, `Tampilan & Antarmuka`, `Notifikasi & Peringatan`, dan `Pemeliharaan Sistem` khusus `ADMIN` untuk ekspor snapshot JSON, seed 8 proyek demo, hapus data demo, reset produksi kosong, serta reset onboarding pengguna).
   - `/master-data/*`: 9 sub-modul khusus `ADMIN` (Lokasi 4 tab Region/PT/Kebun/Blok, Material SAP, Supplier, Kategori Proyek, Tipe Proyek, Tipe Pengadaan, Matriks Approval 9 Level, RBAC, dan Manajemen Pengguna).

5. **Sistem Desain, Keamanan, & Performa:**
   - Antarmuka high-density berbasis Semantic Tokens (`docs/DESIGN.md`), mendukung Light Mode dan Dark Mode penuh, angka `tabular-nums`, format Rupiah (`Rp 120.000.000`), dan tanggal Indonesia (`23 Okt 2026`).
   - Arsitektur state klien terpecah ke 5 domain context (`src/context/domains/*`) dengan sinkronisasi multi-tab (`BroadcastChannel`), dynamic import pada grafik Recharts & `UnifiedGantt`, Security Headers + CSP di `next.config.ts`, rate limiter (`src/server/rate-limit.ts`), serta observabilitas `Server-Timing` (`src/server/perf-logger.ts`).

---

## Struktur Folder & Rute Utama

- `src/app/dashboard` - Ringkasan KPI eksekutif, Gantt multi-proyek, dan log audit.
- `src/app/workspace` - Daftar portofolio proyek, wizard proyek baru (`/workspace/new`), dan ruang kerja proyek (`/workspace/[projectId]/*` dengan 4 hub utama, 3 rute kolaborasi, dan 10 redirect kanonik).
- `src/app/reports` - Laporan 3 tab (`Portofolio & Anggaran`, `Summary Project WM`, `Weekly Report`) dan ekspor Excel/CSV/PNG/PDF.
- `src/app/notifications` - Pusat notifikasi EWS, AFCE tertunda, dan pengingat tenggat proyek/PR/PO.
- `src/app/guide` - Halaman Panduan Operasional & Onboarding PIC interaktif 7 tahap.
- `src/app/master-data/*` - Manajemen data induk 9 sub-modul dan RBAC (khusus `ADMIN`).
- `src/app/settings` - Pengaturan 5 sub-tab (profil, keamanan & akses, tampilan, notifikasi, pemeliharaan sistem Admin).
- `src/app/api/auth/[...nextauth]` - Handler autentikasi NextAuth v5 Credentials & sesi JWT 8 jam.
- `src/app/api/health` - Endpoint pengecekan koneksi database PostgreSQL (`{"status":"sehat"}`) beserta `Server-Timing`.
- `src/app/api/cron/check-deadlines` - Handler Vercel Cron harian (`0 1 * * *`) untuk sinkronisasi `ewsStatus`, deteksi keterlambatan proyek, AFCE tertunda, dan tenggat PR/PO (dilindungi `CRON_SECRET` timing-safe atau sesi `ADMIN`).
- `src/app/api/upload/presign` & `src/app/api/upload` - Penerbit Presigned PUT URL Cloudflare R2 (hingga 15 MB) dan fallback proxy unggah Google Drive/R2 dengan validasi MIME + magic bytes.
- `src/app/api/files/[fileId]/preview` & `download` - Pratinjau inline (`ETag` / `304`) serta unduhan terotorisasi PT (HTTP `307` presigned redirect untuk R2 atau stream proxy untuk Drive).
- `src/components/`, `src/context/`, `src/lib/`, `src/server/`, `prisma/`, `scripts/`, `tests/`, `docs/`, `.github/workflows/ci.yml` - Komponen UI/shared, 5 domain context klien, utilitas klien/ekspor, Server Actions modular & Prisma client (`34` model, `11` enum), skema & seed DB, skrip utilitas/demo, `24` suite unit test, dokumen arsitektur/desain, dan pipeline CI.

---

## Grafik Arsitektur Kode (Graphify)

Peta keterhubungan modul, komponen UI, Server Actions, utilitas, dan dokumentasi WM-Toolkit dibuat menggunakan [Graphify](https://github.com/Graphify-Labs/graphify) (`graphifyy`) berbasis ekstraksi AST lokal (`tree-sitter`) dan pengelompokan komunitas Leiden tanpa ketergantungan LLM eksternal.

![Pratinjau Grafik Arsitektur Kode WM-Toolkit (Graphify)](docs/assets/wm-toolkit-graphify.png)
*(Pratinjau gambar statis di atas adalah ilustrasi struktur awal; grafik interaktif dan metrik di bawah telah diperbarui pada 10 Desember 2026 di `graphify-out/`.)*

### Ringkasan Metrik & Komunitas Utama (Pembaruan 10 Desember 2026)

| Metrik Graphify | Hasil Pemindaian |
| --- | --- |
| Cakupan Berkas | `329` berkas kode & dokumentasi (`~318.062` kata, mengecualikan `.agents/`, `node_modules`, `.next`, `.venv-graphify`, dan `src/generated/prisma`) |
| Total Node & Relasi (`Edge`) | `2.512` node, `10.141` relasi (`edge`), `108` komunitas modul (`74` utama ditampilkan di laporan) |
| Akurasi Ekstraksi | `99% EXTRACTED`, `1% INFERRED` (`116` relasi inferensi, rata-rata *confidence* `0.91`), `0% AMBIGUOUS` |
| Siklus Impor (`Import Cycles`) | Tidak ada (`0` siklus terdeteksi) |

**10 Abstraksi Paling Terhubung (*God Nodes*):**

1. `cn()` (`214` relasi) - Utilitas penggabungan kelas Tailwind UI
2. `Button` (`179` relasi) - Komponen tombol standar `src/components/ui/button.tsx`
3. `react` (`146` relasi) - Pustaka antarmuka React 19
4. `formatActionError()` (`140` relasi) - Penyeragam format galat Server Actions
5. `recordServerAuditLog()` (`117` relasi) - Pencatat log audit transaksi server
6. `requireRole()` (`116` relasi) - Penjaga otorisasi peran pada Server Actions
7. `lucide-react` (`110` relasi) - Ikon SVG resmi aplikasi
8. `Input` (`106` relasi) - Komponen input standar beserta gaya fokus aksesibel
9. `useAppState()` (`104` relasi) - Hook utama konteks state aplikasi
10. `StatusPill()` (`96` relasi) - Komponen lencana status semantik `src/components/shared/status-pill.tsx`

**Komunitas Modul Utama:** `DialogContent`, `formatErrorMessage`, `app-state-context.tsx`, `rbac/page.tsx`, `slices.ts`, `StatusPill`, `reports/page.tsx`, `actions/master-data.ts`, `google-drive.ts`, `auth-guard.ts`, `gantt-matrix-utils.ts`, `afce-stepper.tsx`, `unified-gantt.tsx`, `cloudflare-r2.ts`, dan `check-deadlines/route.ts`.

- **Grafik Interaktif:** Buka [graphify-out/graph.html](graphify-out/graph.html) di browser untuk menelusuri node, mencari simbol, dan menyaring tiap komunitas secara interaktif (mendukung tema Light/Dark).
- **Laporan Lengkap:** Lihat rincian seluruh node sentral, relasi silang dokumen-kode, dan daftar komunitas pada [graphify-out/GRAPH_REPORT.md](graphify-out/GRAPH_REPORT.md) (serta data mentah [graphify-out/graph.json](graphify-out/graph.json)).

### Memperbarui Grafik Secara Lokal (PowerShell)

Apabila struktur kode atau dokumentasi berubah, Anda dapat membangun ulang grafik di `graphify-out/` (konfigurasi pengecualian di `graphify-out/.graphify_build.json` akan dipertahankan otomatis):

```powershell
# 1. Buat virtual environment terisolasi (sekali di awal, pada Python 3.12)
py -3.12 -m venv .venv-graphify
.venv-graphify\Scripts\python.exe -m pip install graphifyy

# 2. Bangun ulang knowledge graph tanpa API key LLM eksternal
.venv-graphify\Scripts\graphify.exe update . --force
```

---

## Prasyarat & Menjalankan Secara Lokal

### Prasyarat

- Node.js `24.x` (sesuai `engines.node` pada `package.json` dan pipeline CI)
- `pnpm` (versi `12`)
- Akses database PostgreSQL (misalnya Neon) sesuai konfigurasi `.env`

### Instalasi, Seed, & Pengembangan

1. Pasang dependensi:
   ```powershell
   pnpm install
   ```
2. Salin `.env.example` menjadi `.env` dan lengkapi variabel lingkungan (`DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, kredensial Google Drive opsional, `CRON_SECRET`, dan `DEFAULT_USER_PASSWORD`).
3. Terapkan skema Prisma ke database dan isi data induk awal:
   ```powershell
   pnpm run db:push
   pnpm run db:seed
   ```
   *(Opsional untuk lingkungan lokal/staging saja: jalankan `pnpm run db:seed:demo` untuk mengisi 8 proyek demo beserta data pengadaan dan progres.)*
4. Jalankan server pengembangan:
   ```powershell
   pnpm run dev
   ```
   Buka `http://localhost:3000` di browser (halaman awal akan mengarahkan ke `/login` atau `/dashboard`).

### Pengujian, Typecheck, Lint, & Build Produksi

```powershell
# Verifikasi TypeScript strict
pnpm run typecheck

# Pemeriksaan ESLint
pnpm run lint

# Menjalankan seluruh unit test di tests/*.test.ts (24 suite via node:test + tsx)
pnpm run test

# Build produksi Next.js (prisma generate && next build)
pnpm run build
```

### Menjalankan Build Produksi Lokal

Apabila `.env` Anda menyetel `NEXTAUTH_URL` atau `AUTH_URL` ke domain deployment produksi (misalnya Vercel) dan Anda ingin menguji `pnpm run start` secara lokal di `http://localhost:3000`, jalankan dengan override variabel lingkungan sesi sementara:

```powershell
$env:AUTH_TRUST_HOST="true"; $env:AUTH_URL="http://localhost:3000"; $env:NEXTAUTH_URL="http://localhost:3000"; pnpm run start
```

---

## Ringkasan Alur Uji Operasional End-to-End

1. **Inisiasi Proyek (`/workspace/new`):** Isi identitas proyek, multi-lokasi kebun, jadwal baseline menggunakan pemilih kalender, serta item WBS fisik (`Physical Execution`) dan/atau material (`Supporting Materials`) dengan total bobot tepat `100%`.
2. **Otorisasi AFCE (`/afce`):** Ajukan AFCE dan catat persetujuan manual SAP tiap level wajib hingga status menjadi `Disetujui` (`Approved`). Uji tombol `Salin Gambar` pada timeline vertikal serta unduh **Lembar Persetujuan** (PDF/DOCX).
3. **Jalur Barang (`/procurement?track=barang`):** Catat PR untuk item pengadaan material, lengkapi Evaluasi Vendor (`RECOMMENDED`), terbitkan PO multi-item, lalu catat penerimaan barang (`GR` parsial/penuh) serta `BAST Barang`. Progres item Material terhitung otomatis dari realisasi PO/GR/BAST.
4. **Jalur Jasa (`/procurement?track=jasa`):** Buat USPK untuk item pekerjaan fisik (pilih kontraktor master atau `Swakelola (Tim Internal Kebun)`), catat Evaluasi Teknis, terbitkan dan aktifkan kontrak SPK (`ACTIVE`), serta catat serah terima **`PHO`/`FHO`** setelah pelaksanaan selesai.
5. **Pelaksanaan, Kurva-S, & Laporan (`/execution` & `/reports`):** Catat realisasi volume pekerjaan fisik melalui Input Harian Cepat, Dialog Harian, atau Dialog Mingguan. Sisa target volume, persentase progres item, progres proyek keseluruhan, dan grafik Kurva-S diperbarui otomatis secara terpadu, lalu tinjau hasilnya pada 3 tab `/reports` (`Portofolio & Anggaran`, `Summary Project WM`, dan `Weekly Report`).
