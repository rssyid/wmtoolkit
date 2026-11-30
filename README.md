# WM-Toolkit - Aplikasi Pencatatan & Monitoring Proyek Teknis Perkebunan

Aplikasi internal berbasis web untuk pencatatan dan pemantauan proyek teknis perkebunan sawit (infrastruktur air, tanggul, drainase, jembatan, jalan, dan pengadaan barang/jasa), dibangun dengan Next.js 15 App Router (TypeScript), Tailwind CSS, Radix UI + Semantic Design Tokens (`docs/DESIGN.md`), Prisma ORM, PostgreSQL (Neon), NextAuth, dan Google Drive API.

---

## Konsep Kunci Operasional

- **Aplikasi Pencatatan (Bukan Approval Otomatis):** WM-Toolkit mendokumentasikan progres dan bukti transaksi secara tertib. Persetujuan resmi AFCE tetap diproses di SAP perusahaan, lalu realisasi approval per level dicatat secara manual disertai nomor dokumen dan bukti SAP.
- **Dua Cabang Pengadaan Paralel:** Setelah AFCE berstatus `Approved`, satu proyek dapat menjalankan cabang **Barang** (`PR -> Evaluasi Vendor -> PO -> GR -> BAST`) dan cabang **Jasa** (`USPK -> Evaluasi Teknis -> SPK -> Pelaksanaan Fisik`) secara bersamaan.

---

## Fitur Utama

1. **Inisiasi Proyek & Otorisasi AFCE Berjenjang:**
   - Wizard 4 langkah (`/workspace/new`) mencakup informasi proyek, lokasi wilayah/PT/kebun/blok tanam, jadwal baseline dengan pemilih kalender interaktif, rincian item pekerjaan (WBS) dengan validasi total bobot 100%, serta inisiasi dokumen AFCE.
   - **Matriks Approval AFCE 9 Level** (`WM -> EM -> GEM -> RH -> PH -> MCA -> CFO -> COO -> Chairman`) sesuai rentang tier anggaran, dilengkapi pencatatan manual nomor & bukti SAP pada `/workspace/[projectId]/afce`.

2. **Hub Pengadaan Barang & Jasa (`/workspace/[projectId]/procurement`):**
   - **Jalur Barang (`?track=barang`):** `PR -> Evaluasi Vendor (RECOMMENDED) -> PO Multi-Item -> Goods Receipt (GR Parsial/Penuh) -> BAST`.
     - Dialog PR menyaring item pekerjaan non-`Physical Execution`.
     - Progres item Material (`type === "Material"` / fase `Supporting Materials`) dihitung otomatis dari realisasi PO/GR/BAST sehingga tidak diinput manual pada form progres fisik.
   - **Jalur Jasa (`?track=jasa`):** `USPK -> Evaluasi Teknis -> Kontrak SPK (1 USPK : 1 SPK)`.
     - Dialog USPK khusus menampilkan item pekerjaan fisik dan menyediakan pilihan **`Swakelola (Tim Internal Kebun)`** di samping daftar supplier/kontraktor.
     - Kontrak SPK terikat ketat pada masing-masing `workItemId` fisik terkait.

3. **Hub Pelaksanaan & Kurva-S Otomatis (`/workspace/[projectId]/execution`):**
   - **Input Realisasi Khusus Pekerjaan Fisik:** Form *Input Progres Harian Cepat*, *Dialog Harian*, dan *Dialog Mingguan* hanya menampilkan item pekerjaan fisik (`Physical` / `Physical Execution`).
   - **Sumber Target Wajib USPK/SPK & Satu Kolam Volume Terpadu:** Target volume dan satuan wajib ditarik dari SPK aktif atau USPK item terkait (termasuk Swakelola). Input volume tambahan baik melalui Harian maupun Mingguan masuk ke satu kolam volume yang sama, memotong sisa terhadap target secara langsung, dan menghitung persentase progres otomatis (`Auto` / `readOnly`) beserta validasi otoritatif di sisi server.
   - **Kurva-S Otomatis & Matriks Gantt:** Grafik Kurva-S mengagregasi garis Rencana Baseline (linear dari `startDate` sampai `endDate` tertimbang bobot WBS) dan Realisasi Aktual mingguan dari gabungan log Harian dan Mingguan. Tersedia pula pengelolaan WBS (`?tab=work-items`), Matriks Jadwal Gantt & Adendum (`?tab=schedule`), serta Survey & BOQ (`?tab=boq`).
   - **Kolaborasi & Dokumen Digital:** Panel `CollaborationDrawer` di header proyek untuk komentar tim dengan `@mention` serta unggah/tautan berkas Google Drive API.

4. **Dashboard, Portofolio, Laporan & Tata Kelola:**
   - `/dashboard`: 3 tab (`Ringkasan`, `Linimasa Gantt`, `Audit Log`) dengan ringkasan KPI, pipeline Jalur Barang vs Jalur Jasa, dan indikator Early Warning System (`Normal`, `Warning`, `Critical`).
   - `/workspace`: Portofolio proyek dalam tampilan `Daftar`, `Papan Status`, dan `Linimasa`, lengkap dengan `SlideOverDrawer` preview cepat dan `Recycle Bin` pemulihan soft delete.
   - `/reports`, `/notifications`, `/guide`, `/settings`: Laporan ekspor Excel (`.xlsx`), CSV, dan cetak A4 lanskap, pusat notifikasi deadline, panduan interaktif 7 tahap, serta preferensi pengguna.
   - `/master-data/*`: Pengelolaan wilayah/kebun/blok, katalog material SAP, supplier, kategori/tipe proyek, tipe pengadaan, matriks approval, RBAC, dan manajemen pengguna (khusus peran `ADMIN`).

5. **Sistem Desain & Aksesibilitas (`docs/DESIGN.md`):**
   - Antarmuka high-density berbasis Semantic Tokens (`bg-canvas`, `bg-surface`, `text-ink-primary`, `border-line`, aksen `bg-brand`), mendukung Light Mode dan Dark Mode penuh.
   - Seluruh field tanggal (`<Input type="date" />`) dilengkapi pemilih kalender interaktif berbahasa Indonesia (`DatePickerInput`), angka `tabular-nums`, format Rupiah (`Rp 120.000.000`), dan tanggal Indonesia (`23 Okt 2026`).

---

## Struktur Folder & Rute Utama

- `src/app/dashboard` - Ringkasan KPI eksekutif, Gantt multi-proyek, dan log audit.
- `src/app/workspace` - Daftar portofolio proyek, wizard proyek baru (`/workspace/new`), dan ruang kerja proyek (`/workspace/[projectId]/*`).
- `src/app/reports` - Laporan portofolio proyek, breakdown per kebun, dan ekspor Excel/CSV/Print.
- `src/app/notifications` - Pusat notifikasi EWS, AFCE tertunda, dan pengingat tenggat waktu.
- `src/app/guide` - Halaman Panduan Operasional & Onboarding PIC interaktif.
- `src/app/master-data/*` - Manajemen data induk dan kontrol akses (khusus `ADMIN`).
- `src/app/settings` - Pengaturan profil, kepadatan tabel, preferensi notifikasi, dan opsi tampilan.
- `src/app/api/health` - Endpoint pengecekan koneksi database PostgreSQL (`{"status":"sehat"}`).
- `src/app/api/cron/check-deadlines` - Handler Vercel Cron harian (`0 1 * * *`) untuk deteksi keterlambatan proyek & pengingat H-3/H-1 (dilindungi `CRON_SECRET` atau sesi `ADMIN`).
- `src/components/`, `src/lib/`, `src/server/`, `prisma/`, `tests/`, `docs/` - Komponen UI/shared, utilitas klien, Server Actions & Prisma client, skema DB, unit test, serta dokumen arsitektur/desain.

---

## Grafik Arsitektur Kode (Graphify)

Peta keterhubungan modul, komponen UI, Server Actions, utilitas, dan dokumentasi WM-Toolkit dibuat menggunakan [Graphify](https://github.com/Graphify-Labs/graphify) (`graphifyy`) berbasis ekstraksi AST lokal (`tree-sitter`) dan pengelompokan komunitas Leiden tanpa ketergantungan LLM eksternal.

![Grafik Arsitektur Kode WM-Toolkit (Graphify)](docs/assets/wm-toolkit-graphify.png)

### Ringkasan Metrik & Komunitas Utama

| Metrik Graphify | Hasil Pemindaian |
| --- | --- |
| Cakupan Berkas | `208` berkas kode & dokumentasi (`~194.487` kata, mengecualikan `node_modules`, `.next`, `.venv-graphify`, `.agents`, dan `src/generated/prisma`) |
| Total Node & Relasi (`Edge`) | `1.620` node, `6.424` relasi (`edge`), `72` komunitas modul |
| Akurasi Ekstraksi | `99% EXTRACTED`, `1% INFERRED` (`47` relasi inferensi, rata-rata *confidence* `0.87`), `0% AMBIGUOUS` |
| Siklus Impor (`Import Cycles`) | Tidak ada (`0` siklus terdeteksi) |

**10 Abstraksi Paling Terhubung (*God Nodes*):**

1. `cn()` (`160` relasi) - Utilitas penggabungan kelas Tailwind UI
2. `Button` (`138` relasi) - Komponen tombol standar `src/components/ui/button.tsx`
3. `react` (`113` relasi) - Pustaka antarmuka React 19
4. `useAppState()` (`111` relasi) - Hook utama konteks state aplikasi
5. `formatActionError()` (`102` relasi) - Penyeragam format galat Server Actions
6. `safeRevalidatePath()` (`99` relasi) - Pembungkus revalidasi cache rute Next.js
7. `AppStateProvider()` (`96` relasi) - Provider state terpusat proyek & master data
8. `recordServerAuditLog()` (`94` relasi) - Pencatat log audit transaksi server
9. `lucide-react` (`90` relasi) - Ikon SVG resmi aplikasi
10. `Input` (`86` relasi) - Komponen input standar beserta pemilih kalender terintegrasi

**Komunitas Modul Utama:** `AppStateProvider`, `app-state-context.tsx`, `useAppState`, `DialogContent`, `server/initial-state.ts`, `actions/master-data.ts`, `db.ts`, `google-drive.ts`, `reports/page.tsx`, `gantt-matrix-utils.ts`, dan `UnifiedExecutionHubContent`.

- **Grafik Interaktif:** Buka [graphify-out/graph.html](graphify-out/graph.html) di browser untuk menelusuri node, mencari simbol, dan menyaring tiap komunitas secara interaktif (mendukung tema Light/Dark).
- **Laporan Lengkap:** Lihat rincian seluruh node sentral, relasi silang dokumen-kode, dan daftar 72 komunitas pada [graphify-out/GRAPH_REPORT.md](graphify-out/GRAPH_REPORT.md) (serta data mentah [graphify-out/graph.json](graphify-out/graph.json)).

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

- Node.js 18+ (diuji pada Node v24)
- `pnpm`
- Akses database PostgreSQL (misalnya Neon) sesuai konfigurasi `.env`

### Instalasi & Pengembangan

1. Pasang dependensi:
   ```bash
   pnpm install
   ```
2. Salin `.env.example` menjadi `.env` dan lengkapi variabel lingkungan (`DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, kredensial Google Drive bila dipakai, dan `CRON_SECRET`).
3. Sinkronkan skema Prisma bila diperlukan dan jalankan server pengembangan:
   ```bash
   pnpm run dev
   ```
   Buka `http://localhost:3000` di browser (halaman awal akan mengarahkan ke `/login` atau `/dashboard`).

### Pengujian, Lint, & Build Produksi

```powershell
# Menjalankan seluruh unit test di tests/*.test.ts (node:test + tsx)
pnpm run test

# Pemeriksaan ESLint
pnpm run lint

# Build produksi Next.js dan verifikasi TypeScript strict
pnpm run build; if ($?) { pnpm exec tsc --noEmit }
```

### Menjalankan Build Produksi Lokal

Apabila `.env` Anda menyetel `NEXTAUTH_URL` atau `AUTH_URL` ke domain deployment produksi (misalnya Vercel) dan Anda ingin menguji `pnpm run start` secara lokal di `http://localhost:3000`, jalankan dengan override variabel lingkungan sesi sementara:

```powershell
$env:AUTH_TRUST_HOST="true"; $env:AUTH_URL="http://localhost:3000"; $env:NEXTAUTH_URL="http://localhost:3000"; pnpm run start
```

---

## Ringkasan Alur Uji Operasional End-to-End

1. **Inisiasi Proyek (`/workspace/new`):** Isi identitas proyek, jadwal baseline menggunakan pemilih kalender, serta item WBS fisik (`Physical Execution`) dan/atau material (`Supporting Materials`) dengan total bobot tepat `100%`.
2. **Otorisasi AFCE (`/afce`):** Ajukan AFCE dan catat persetujuan manual SAP tiap level wajib hingga status menjadi `Disetujui` (`Approved`).
3. **Jalur Barang (`/procurement?track=barang`):** Catat PR untuk item pengadaan material, lengkapi Evaluasi Vendor (`RECOMMENDED`), terbitkan PO, lalu catat penerimaan barang (`GR`) serta `BAST`. Progres item Material terhitung otomatis dari realisasi PO/GR/BAST.
4. **Jalur Jasa (`/procurement?track=jasa`):** Buat USPK untuk item pekerjaan fisik (pilih kontraktor master atau `Swakelola (Tim Internal Kebun)`), catat Evaluasi Teknis, lalu terbitkan dan aktifkan kontrak SPK (`ACTIVE`).
5. **Pelaksanaan & Kurva-S (`/execution`):** Catat realisasi volume pekerjaan fisik melalui Input Harian Cepat, Dialog Harian, atau Dialog Mingguan. Sisa target volume, persentase progres item, progres proyek keseluruhan, dan grafik Kurva-S diperbarui otomatis secara terpadu.
