<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme-hero-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/readme-hero-light.svg">
  <img alt="WM-Toolkit - Aplikasi Pencatatan dan Monitoring Proyek Teknis Perkebunan" src="docs/assets/readme-hero-light.svg" width="100%">
</picture>

<div align="center">

[![CI Quality & Build](https://github.com/rssyid/wmtoolkit/actions/workflows/ci.yml/badge.svg)](https://github.com/rssyid/wmtoolkit/actions/workflows/ci.yml)
![Next.js 15.1](https://img.shields.io/badge/Next.js-15.1-111827?style=flat-square)
![React 19](https://img.shields.io/badge/React-19-1D4ED8?style=flat-square)
![Prisma 7](https://img.shields.io/badge/Prisma-7-0F7653?style=flat-square)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-0F7653?style=flat-square)
![Cloudflare R2](https://img.shields.io/badge/Storage-Cloudflare_R2_%2B_GDrive-0B5E42?style=flat-square)
![Node 24.x](https://img.shields.io/badge/Node.js-24.x-334155?style=flat-square)
![pnpm 12](https://img.shields.io/badge/pnpm-12-9A3412?style=flat-square)

[Konsep & Alur](#konsep--alur-dual-track) | [Eksplorator Peran](#eksplorator-peran-rbac) | [Etalase Fitur](#etalase-fitur-modular) | [Arsitektur & Graphify](#arsitektur-sistem--peta-kode-graphify) | [Setup Lokal](#setup-lokal--troubleshooting) | [Referensi Developer](#referensi-cepat-developer) | [Checklist Uji E2E](#checklist-uji-operasional-end-to-end)

</div>

---

> [!IMPORTANT]
> **Aplikasi Pencatatan (Bukan Approval Otomatis):** WM-Toolkit mendokumentasikan proyek teknis perkebunan kelapa sawit (infrastruktur air, tanggul, drainase, jembatan, jalan, dan pengadaan) secara tertib dari inisiasi hingga penutupan. Persetujuan resmi AFCE tetap diproses di SAP perusahaan, lalu realisasi tiap level dicatat manual disertai nomor dokumen dan bukti SAP.

---

## Konsep & Alur Dual-Track

Setelah dokumen **AFCE** berstatus `Approved`, satu proyek dapat menjalankan dua cabang pengadaan secara paralel: **Jalur Barang** dan **Jalur Jasa**. Diagram di bawah dapat di-zoom dan digeser langsung di GitHub.

```mermaid
flowchart LR
    Init["1. Inisiasi Proyek\nWizard 4 Langkah (/workspace/new)\nMulti-Lokasi & WBS 100%"] --> Afce["2. Otorisasi AFCE\nMatriks 9 Level Manual SAP\n(/workspace/[id]/afce)"]
    Afce --> Gate{"Status AFCE\nApproved?"}

    Gate -->|Cabang Barang| PR["PR SAP\n(+ poDeadlineDate)"]
    PR --> EvalV["Evaluasi Vendor\n(Guardrail RECOMMENDED)"]
    EvalV --> PO["PO Multi-Item\n(1 PR : N PO + materialDeadlineDate)"]
    PO --> GR["Goods Receipt (GR)\n& BAST Barang"]

    Gate -->|Cabang Jasa| USPK["USPK Fisik\n(Kontraktor / Swakelola)"]
    USPK --> EvalT["Evaluasi Teknis\n(Guardrail RECOMMENDED)"]
    EvalT --> SPK["Kontrak SPK\n(1 USPK : 1 SPK)"]
    SPK --> Exec["Pelaksanaan Fisik\nKolam Volume Harian & Mingguan\n+ Kurva-S & Adendum"]
    Exec --> BASTJ["BAST Jasa\n(PHO / FHO)"]

    GR --> Close["Penutupan Proyek\n(ProjectClosingDialog)"]
    BASTJ --> Close
    Close --> Reports["Laporan 3 Tab (/reports)\nPortofolio | Summary WM | Weekly"]
```

### Perbandingan Cepat Dua Cabang Pengadaan

| Aspek Operasional | Jalur Barang (`?track=barang`) | Jalur Jasa (`?track=jasa`) |
|---|---|---|
| Filter Item WBS | Non-`Physical Execution` (`Material` / `Supporting Materials`) | Khusus item fisik (`Physical` / `Physical Execution`) |
| Pelaksana / Rekanan | Vendor / Supplier dari master data | Kontraktor master atau **`Swakelola (Tim Internal Kebun)`** |
| Guardrail Kontrak | PO mewajibkan PR `Released` + Evaluasi Vendor `RECOMMENDED` | SPK (1:1 per USPK) mewajibkan USPK `APPROVED` atau Eval Teknis `RECOMMENDED` |
| Kalkulasi Progres | Dihitung otomatis dari realisasi PO/GR/BAST | Diinput Harian/Mingguan dalam satu kolam volume bersumber target SPK/USPK |
| Dokumen Serah Terima | `GoodsReceipt` (parsial/penuh) + `GoodsHandover` (BAST Barang) | `ServiceHandover` tahapan **`PHO`** dan **`FHO`** |

<details>
<summary><strong>Pratinjau Identitas Visual & Sistem Desain (Klik untuk membuka)</strong></summary>

Antarmuka WM-Toolkit mengikuti spesifikasi tunggal di [docs/DESIGN.md](docs/DESIGN.md) dengan dial `ENERGY 1 / RHYTHM 2 / MOTION 1`: kepadatan baris tabel `38px`, batas tipis `1px`, angka `tabular-nums` (`Plus Jakarta Sans` + `IBM Plex Mono`), serta dukungan penuh Light Mode dan Dark Mode sesuai standar kontras WCAG AA.

| Halaman Login (Editorial Lahan Gambut) | Panduan Sistem Desain |
|---|---|
| <img src="public/images/login-peatland-illustration.webp" alt="Ilustrasi Lahan Gambut Halaman Login WM-Toolkit" width="380" /> | Lihat seluruh token warna, tipografi, dan spesifikasi komponen shared pada [docs/DESIGN.md](docs/DESIGN.md) serta aturan kualitas pada [AGENTS.md](AGENTS.md). |

</details>

---

## Eksplorator Peran RBAC

WM-Toolkit menerapkan kontrol akses berbasis **4 peran RBAC** dengan isolasi akses **fail-closed per PT/Perusahaan** (`User.assignedCompanyIds`). Klik peran Anda di bawah untuk melihat cakupan akses dan tugas harian.

| Peran | Cakupan Perusahaan (PT) | Mutasi Dokumen & Proyek | Approval / Evaluasi | Audit Log Sistem |
|---|---|---|---|---|
| `ADMIN` | Semua PT | Penuh (termasuk Recycle Bin permanen) | Penuh | Akses penuh (JSON Diff) |
| `PIC` | Terbatas `assignedCompanyIds` | Proyek miliknya (`picId` / `createdById`) | Input/ajukan dokumen proyek | Ringkasan aktivitas proyek |
| `APPROVER` | Terbatas `assignedCompanyIds` | Baca proyek dalam PT | Catat approval AFCE, Vendor, Teknis | Ringkasan aktivitas proyek |
| `VIEWER` | Terbatas `assignedCompanyIds` | Baca + komentar (`@mention` maks 20) | Tidak tersedia | Tidak tersedia |

<details>
<summary><strong>Peran ADMIN - Tata Kelola Sistem, Master Data, & Audit Log Penuh</strong></summary>

- **Akses Perusahaan:** Melihat dan mengelola seluruh proyek lintas PT tanpa batasan `assignedCompanyIds`.
- **Pengelolaan Master Data (`/master-data/*`):** Mengelola 9 sub-modul tata kelola: Lokasi 4 tab (Wilayah, PT, Kebun, Blok), Material SAP, Supplier, Kategori Proyek, Tipe Proyek, Tipe Pengadaan, Matriks Approval 9 Level, Matriks RBAC (`/master-data/rbac`), dan Manajemen Pengguna (termasuk penugasan `assignedCompanyIds` dan reset kata sandi).
- **Pemeliharaan & Audit:** Mengakses tab *Audit Log* lengkap beserta *JSON Diff Inspector*, memicu Cron EWS manual di `/notifications`, memulihkan atau menghapus permanen item Recycle Bin, serta menjalankan utilitas *Pemeliharaan Sistem* di `/settings?tab=maintenance` (ekspor backup JSON, seed 8 proyek demo, hapus data demo, reset produksi kosong, reset onboarding).

</details>

<details>
<summary><strong>Peran PIC - Eksekutor Proyek Teknis Kebun</strong></summary>

- **Isolasi Kepemilikan:** Dapat melihat proyek dalam PT pada `assignedCompanyIds`, namun mutasi proyek, AFCE, PR/PO/GR/BAST, USPK/SPK/PHO-FHO, progres fisik, serta arsip/penutupan proyek hanya diizinkan untuk proyek miliknya (`picId` / fallback `createdById`). Proyek PIC lain dalam PT yang sama berstatus baca dan komentar.
- **Alur Harian Utama:**
  1. Membuat proyek baru lewat Wizard 4 langkah (`/workspace/new`) dengan total bobot WBS tepat `100%`.
  2. Mengajukan AFCE (`/workspace/[projectId]/afce`) dan melampirkan bukti SAP.
  3. Menjalankan pengadaan Barang dan/atau Jasa pada `/workspace/[projectId]/procurement`.
  4. Mencatat realisasi volume fisik harian/mingguan pada `/workspace/[projectId]/execution` serta mengisi *Summary Project WM* dan *Weekly Report* di `/reports`.

</details>

<details>
<summary><strong>Peran APPROVER - Verifikator AFCE & Evaluasi Pengadaan</strong></summary>

- **Isolasi Perusahaan:** Dibatasi fail-closed pada proyek yang berada di daftar `assignedCompanyIds`.
- **Wewenang Pencatatan Verifikasi:**
  - Mencatat keputusan manual tiap level matriks AFCE (`Approve`, `Revise` -> `NEED_REVISION`, atau `Reject`) disertai nomor dokumen SAP dan lampiran bukti.
  - Mencatat hasil **Evaluasi Vendor** (`RECOMMENDED` / `NOT_RECOMMENDED`) pada Jalur Barang dan **Evaluasi Teknis** pada Jalur Jasa.
  - Memantau kepatuhan tenggat dan deviasi jadwal melalui `/dashboard` dan `/reports`.

</details>

<details>
<summary><strong>Peran VIEWER - Pemantau Portofolio & Kolaborasi Komentar</strong></summary>

- **Akses Baca Terbatas PT:** Dapat memantau daftar proyek, KPI dashboard, Kurva-S, serta laporan portofolio/mingguan untuk PT yang ditugaskan.
- **Kolaborasi Terkendali:** Dapat menulis komentar dan `@mention` rekan tim (maksimal `20` mention per komentar) pada `CollaborationDrawer` maupun `/workspace/[projectId]/comments`.
- **Pembatasan Keamanan:** Tidak dapat membuat/mengubah proyek maupun mengunggah berkas ke server (`/api/upload/presign` dan `/api/upload` menolak `VIEWER` dengan `403`).

</details>

---

## Etalase Fitur Modular

Klik setiap panel untuk menelusuri rincian modul yang sudah tersedia di aplikasi.

<details>
<summary><strong>1. Workspace Proyek Terpadu (4 Primary Hubs + Collaboration Drawer)</strong></summary>

Seluruh aktivitas detail proyek (`/workspace/[projectId]`) dikonsolidasikan ke dalam **4 Primary Integrated Tabs** (dengan 10 sub-rute kompatibilitas lama tetap aktif sebagai Server Component `redirect()`):

1. **Ringkasan Proyek (`/workspace/[projectId]`):** *Smart Action Stepper* kontekstual, metrik anggaran dan durasi, log harian terbaru, `ProjectClosingDialog` untuk penutupan resmi, serta `ApprovalSheetDownloadButton` untuk mengunduh **Lembar Persetujuan Proyek** dalam format **PDF (`jsPDF`)** atau **Word (`.docx`)**.
2. **Otorisasi AFCE (`/workspace/[projectId]/afce`):** Matriks wewenang 9 level (`WM -> EM -> GEM -> RH -> PH -> MCA -> CFO -> COO -> Chairman`), vertical milestone timeline scrollable (`AFCEStepper`) dengan tombol **Salin Gambar** PNG ke clipboard, dan modal pencatatan SAP.
3. **Hub Pengadaan & Kontrak (`/workspace/[projectId]/procurement`):**
   - `?track=barang`: PR (`poDeadlineDate`), Evaluasi Vendor, PO multi-item (`materialDeadlineDate`), Goods Receipt (GR parsial/penuh), dan BAST Barang.
   - `?track=jasa`: USPK (vendor master atau `Swakelola`), Evaluasi Teknis, Kontrak SPK (`1:1`), dan BAST Jasa **`PHO` / `FHO`** (`ServiceHandoverDialog`).
4. **Hub Pelaksanaan & Progres (`/workspace/[projectId]/execution`):** Grafik Kurva-S otomatis (`SCurveChart`), input progres fisik Harian/Mingguan dalam satu kolam volume terpadu bersumber target SPK/USPK, penguncian transaksi (`SELECT ... FOR UPDATE`), pengelolaan WBS (`?tab=wbs`), Matriks Gantt & Adendum (`?tab=schedule`), serta BOQ (`?tab=boq`).
5. **Universal Collaboration Drawer (`Sheet`):** Komentar `@mention`, repositori berkas hybrid **Cloudflare R2** + **Google Drive API/Link**, dan jejak audit tingkat proyek.

</details>

<details>
<summary><strong>2. Dashboard 3 Tab & Laporan 3 Tab (/dashboard & /reports)</strong></summary>

- **Pusat Komando (`/dashboard`):**
  - Tab `Ringkasan`: 4 Hero KPI, filter wilayah/fokus, *Dual-Track Pipeline Status Bar*, `UnifiedGantt` multi-proyek (Weekly/Monthly/Quarterly), antrean AFCE, peringatan EWS (`Normal`, `Warning`, `Critical`), Kurva-S, dan Live Audit Feed.
  - Tab `Linimasa Gantt`: Tampilan Gantt multi-proyek lebar penuh dengan garis penanda hari ini.
  - Tab `Audit Log`: Konsol filter multi-kriteria, ekspor CSV ber-BOM UTF-8, dan *JSON Diff Inspector*.
- **Hub Pelaporan (`/reports` - Terintegrasi Submenu Lipat Sidebar):**

| Tab Laporan | Fokus Data & Filter | Format Ekspor |
|---|---|---|
| **Portofolio & Anggaran** (`?tab=portfolio`) | Rekap multi-proyek, breakdown kebun, grafik Recharts, filter Multi-PT, kebun, status, EWS, tanggal | Excel (`.xlsx`), CSV, Cetak |
| **Summary Project WM** (`?tab=wm-summary`) | Rincian per item pekerjaan & nomor PO, tenggat PR/PO, status risiko bulanan, drawer edit (`WmSummaryEditDrawer`) | Excel (`.xlsx`), Unduh/Salin PNG, **PDF Capture (`jsPDF`)** |
| **Weekly Report** (`?tab=weekly-outlook`) | Capaian mingguan proyek, grafik outlook (`WeeklyOutlookCharts`), tabel perhatian khusus, kendala & tindakan korektif | Excel (`.xlsx`), Unduh/Salin PNG, **PDF Capture (`jsPDF`)** |

</details>

<details>
<summary><strong>3. Pengaturan 5 Sub-Tab, Master Data 9 Sub-Modul, Notifikasi EWS, & Panduan PIC</strong></summary>

- **Pengaturan (`/settings`):**
  - `Profil Pengguna` (`?tab=profile`): Nama, jabatan, unit kebun, bio, zona waktu, avatar picker.
  - `Keamanan & Akses` (`?tab=security`): Ganti kata sandi aman dan ringkasan hak akses PT.
  - `Tampilan & Antarmuka` (`?tab=appearance`): Light/Dark Mode, kepadatan tabel, format tampilan.
  - `Notifikasi & Peringatan` (`?tab=notifications`): Sakelar per tipe (`LATE_PROJECT`, `PENDING_APPROVAL`, `NEW_TASK`, `DEADLINE_REMINDER`).
  - `Pemeliharaan Sistem` (`?tab=maintenance`, khusus `ADMIN`): Ekspor snapshot JSON lengkap, seed 8 proyek demo, hapus transaksi demo, reset produksi kosong, dan reset status onboarding pengguna.
- **Master Data (`/master-data/*`, khusus `ADMIN`):** Hub ringkasan + 9 sub-modul (`locations` 4 tab Region/Company/Estate/Block, `materials`, `suppliers`, `project-categories`, `project-types`, `procurement-types`, `approval-matrix`, `rbac`, `users`).
- **Notifikasi (`/notifications`) & Panduan (`/guide`):** Pusat alarm EWS terhubung Vercel Cron harian (`0 1 * * *`) serta panduan onboarding interaktif 7 tahap dengan peta alur cabang pengadaan.

</details>

<details>
<summary><strong>4. Keamanan, Penyimpanan Hybrid, & Optimasi Performa</strong></summary>

- **Autentikasi & Perlindungan API:** NextAuth v5 (Credentials + `bcryptjs`, sesi JWT `8` jam), `middleware.ts` memproteksi rute privat dan `/api/*`, serta rate limiter in-memory (`10` percobaan login/`15` menit per email; `30` unggahan/`5` menit per user).
- **Security Headers & Sanitasi (`next.config.ts`):** Menerapkan `Strict-Transport-Security`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, dan `Content-Security-Policy` (termasuk `connect-src` Cloudflare R2); sanitasi formula injection CSV dan kontrol karakter XML pada `.xlsx`.
- **Penyimpanan Berkas Hybrid:** Prioritas **Cloudflare R2** via presigned PUT URL (`/api/upload/presign`, maks `15 MB`, berlaku 5 menit), unduhan HTTP `307` redirect ke Presigned GET URL (`60` detik), pratinjau inline dengan `ETag` + `304 Not Modified`, serta fallback/kompatibilitas **Google Drive API** (`/api/upload`, batas serverless `4,5 MB`) disertai validasi MIME, ekstensi, dan magic bytes.
- **Performa Klien & Server:** Pemecahan `AppStateProvider` menjadi 5 domain context (`src/context/domains/`), sinkronisasi multi-tab (`BroadcastChannel`), dynamic import (`PortfolioCharts`, `WeeklyOutlookCharts`, `SCurveChart`, `UnifiedGantt`), indeks database non-destruktif, serta header `Server-Timing` (`src/server/perf-logger.ts`).

</details>

---

## Arsitektur Sistem & Peta Kode Graphify

```mermaid
flowchart TB
    Browser["Browser Klien\n(5 Domain Contexts + BroadcastChannel + Dynamic Charts)"]
    NextApp["Next.js 15 App Router (Vercel sin1)\nServer Components + Server Actions (Zod/RBAC) + 7 API Routes"]
    DB["PostgreSQL (Neon)\nPrisma 7 (@prisma/adapter-pg) | 34 Model | 11 Enum"]
    R2["Cloudflare R2 (Default)\nPresigned PUT/GET (<= 15 MB) + ETag Preview"]
    GDrive["Google Drive API (Hybrid)\nFallback Upload (< 4,5 MB) & Tautan URL"]
    Cron["Vercel Cron (0 1 * * *)\n/api/cron/check-deadlines + CRON_SECRET"]

    Browser <--> NextApp
    NextApp <--> DB
    Browser -.->|Presigned PUT/GET| R2
    NextApp <--> R2
    NextApp <--> GDrive
    Cron -->|Batch EWS & Reminder 24h Dedup| NextApp
```

### Grafik Arsitektur Kode (Graphify)

Peta keterhubungan modul, komponen UI, Server Actions, utilitas, dan dokumentasi WM-Toolkit dibuat menggunakan [Graphify](https://github.com/Graphify-Labs/graphify) (`graphifyy`) berbasis ekstraksi AST lokal (`tree-sitter`) dan pengelompokan komunitas Leiden tanpa ketergantungan LLM eksternal.

![Pratinjau Grafik Arsitektur Kode WM-Toolkit (Graphify)](docs/assets/wm-toolkit-graphify.png)
*(Pratinjau gambar statis di atas adalah ilustrasi struktur awal; grafik interaktif dan metrik di bawah telah diperbarui pada 10 Desember 2026 di `graphify-out/`.)*

| Metrik Graphify (10 Desember 2026) | Hasil Pemindaian |
|---|---|
| Cakupan Berkas | `329` berkas kode & dokumentasi (`~318.062` kata, mengecualikan `.agents/`, `node_modules`, `.next`, `.venv-graphify`, dan `src/generated/prisma`) |
| Total Node & Relasi (`Edge`) | `2.512` node, `10.141` relasi (`edge`), `108` komunitas modul (`74` utama ditampilkan di laporan) |
| Akurasi Ekstraksi | `99% EXTRACTED`, `1% INFERRED` (`116` relasi inferensi, rata-rata *confidence* `0.91`), `0% AMBIGUOUS` |
| Siklus Impor (`Import Cycles`) | Tidak ada (`0` siklus terdeteksi) |

- **Grafik Interaktif:** Buka [graphify-out/graph.html](graphify-out/graph.html) di browser untuk menelusuri node, mencari simbol, dan menyaring tiap komunitas secara interaktif (Light/Dark).
- **Laporan Lengkap:** Lihat [graphify-out/GRAPH_REPORT.md](graphify-out/GRAPH_REPORT.md) dan data mentah [graphify-out/graph.json](graphify-out/graph.json).

<details>
<summary><strong>10 Abstraksi Paling Terhubung (God Nodes), Komunitas Utama, & Perintah Rebuild Graphify</strong></summary>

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

```powershell
# 1. Buat virtual environment terisolasi (sekali di awal, pada Python 3.12)
py -3.12 -m venv .venv-graphify
.venv-graphify\Scripts\python.exe -m pip install graphifyy

# 2. Bangun ulang knowledge graph tanpa API key LLM eksternal
.\.venv-graphify\Scripts\graphify.exe update . --force
```

</details>

---

## Setup Lokal & Troubleshooting

### Quick Start

```powershell
pnpm install
Copy-Item .env.example .env   # Lengkapi DATABASE_URL, AUTH_SECRET, NEXTAUTH_SECRET, dan kredensial storage
pnpm run db:push; pnpm run db:seed
pnpm run dev                  # Buka http://localhost:3000
```

<details>
<summary><strong>Langkah 1: Prasyarat & Daftar Variabel Lingkungan (.env)</strong></summary>

**Prasyarat:** Node.js `24.x`, `pnpm` versi `12`, dan akses database PostgreSQL (disarankan Neon).

| Grup | Variabel | Keterangan |
|---|---|---|
| Database | `DATABASE_URL`, `DIRECT_URL` | Connection string PostgreSQL pooled (`-pooler`) dan direct untuk `prisma db push` |
| Autentikasi | `AUTH_SECRET`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | Secret acak minimal 32 karakter dan URL domain aplikasi (`http://localhost:3000` di lokal) |
| Cloudflare R2 (Utama) | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | Mengaktifkan presigned upload hingga `15 MB` ([docs/CLOUDFLARE-R2-SETUP.md](docs/CLOUDFLARE-R2-SETUP.md)) |
| Google Drive (Opsional) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` / Service Account + `GOOGLE_DRIVE_FOLDER_ID` | Alternatif unggah `< 4,5 MB` atau tautan URL Drive ([docs/GOOGLE-DRIVE-SETUP.md](docs/GOOGLE-DRIVE-SETUP.md)) |
| Cron & Operasional | `CRON_SECRET`, `DEFAULT_USER_PASSWORD`, `PERF_WARN_THRESHOLD_MS` | Pelindung `/api/cron/check-deadlines`, password awal user baru, dan ambang batas warning `perf-logger.ts` (default `500` ms) |

</details>

<details>
<summary><strong>Langkah 2: Sinkronisasi Database, Seed Induk, & Seed Demo</strong></summary>

```powershell
# Sinkronkan skema Prisma 7 (34 model, 11 enum) ke PostgreSQL
pnpm run db:push

# Isi akun Administrator dan data induk awal
pnpm run db:seed

# (Opsional khusus lokal/staging, JANGAN jalankan di produksi aktif) Isi 8 proyek demo
pnpm run db:seed:demo
```

</details>

<details>
<summary><strong>Langkah 3: Pengujian, Typecheck, Lint, & Menjalankan Build Produksi Lokal</strong></summary>

```powershell
# Verifikasi TypeScript strict & ESLint
pnpm run typecheck
pnpm run lint

# Jalankan seluruh 24 suite (118 unit test) di tests/*.test.ts
pnpm run test

# Build produksi Next.js (prisma generate && next build)
pnpm run build
```

Jika `.env` mengarahkan `NEXTAUTH_URL` / `AUTH_URL` ke domain produksi (misalnya Vercel) dan Anda ingin menguji `pnpm run start` secara lokal di `http://localhost:3000`:

```powershell
$env:AUTH_TRUST_HOST="true"; $env:AUTH_URL="http://localhost:3000"; $env:NEXTAUTH_URL="http://localhost:3000"; pnpm run start
```

</details>

<details>
<summary><strong>Langkah 4: Troubleshooting Umum</strong></summary>

| Gejala / Masalah | Penyebab Utama | Solusi Cepat |
|---|---|---|
| Gagal login pada `pnpm run start` lokal | `NEXTAUTH_URL` di `.env` masih menunjuk URL produksi | Jalankan dengan override `$env:AUTH_TRUST_HOST="true"` dan `http://localhost:3000` |
| Unggah R2 > 4 MB gagal di browser | Kebijakan CORS bucket R2 belum menyertakan origin lokal/Vercel | Tambahkan `AllowedOrigins` (`http://localhost:3000`, `https://*.vercel.app`) dan `PUT`/`GET`/`HEAD` di R2 CORS Policy |
| HTTP `413 FUNCTION_PAYLOAD_TOO_LARGE` di Vercel | Memakai fallback server `/api/upload` untuk berkas > `4,5 MB` | Aktifkan Cloudflare R2 presigned upload (`R2_*`) agar mendukung hingga `15 MB` |
| Galat `invalid_grant` Google Drive | OAuth Refresh Token masih berstatus *Testing* (kedaluwarsa 7 hari) | Ubah status OAuth Consent Screen ke **In production** atau beralih ke Cloudflare R2 |

</details>

---

## Referensi Cepat Developer

<details>
<summary><strong>Katalog 7 API Routes (src/app/api/)</strong></summary>

| Endpoint | Metode | Proteksi & Fungsi |
|---|---|---|
| `/api/auth/[...nextauth]` | `GET`, `POST` | Handler NextAuth v5 Credentials (`bcryptjs`) + sesi JWT 8 jam; login dibatasi 10x/15 menit per email |
| `/api/health` | `GET` | Ping database (`SELECT 1`), mengembalikan `{"status":"sehat"}` beserta header `Server-Timing` |
| `/api/cron/check-deadlines` | `GET`, `POST` | Cron harian `0 1 * * *` (cek terlambat, AFCE tertunda, deadline PR/PO, sinkronisasi `ewsStatus`, deduplikasi 24 jam); proteksi `CRON_SECRET` (`timingSafeEqual`) atau sesi `ADMIN` |
| `/api/upload/presign` | `POST` | Menghasilkan Presigned PUT URL Cloudflare R2 (maks `15 MB`, berlaku 5 menit), rate limit 30x/5 menit per user, validasi MIME/ekstensi & akses PT |
| `/api/upload` | `POST` | Proxy server fallback (Google Drive / R2) dengan validasi magic bytes (`validateUploadMagicBytes`) dan batas serverless Vercel `4,5 MB` |
| `/api/files/[fileId]/preview` | `GET` | Pratinjau inline aman (`PDF`, `PNG`, `JPEG`, `WEBP`, `TXT`), otorisasi PT proyek, mendukung `ETag` + `304 Not Modified` dan `Server-Timing` |
| `/api/files/[fileId]/download` | `GET` | Otorisasi PT proyek; objek R2 diarahkan via HTTP `307` ke Presigned GET URL 60 detik, berkas Google Drive dialirkan lewat stream proxy |

</details>

<details>
<summary><strong>Ringkasan Skema Database (34 Model Prisma & 11 Enum)</strong></summary>

Skema lengkap didefinisikan pada `prisma/schema.prisma` dan didokumentasikan rinci di [docs/DATA-MODEL.md](docs/DATA-MODEL.md):
- **24 Model Transaksional & Sistem:** `User`, `Project`, `WorkItem`, `BoqItem`, `ScheduleRevision`, `Afce`, `AfceApprovalLevel`, `AfceApprovalRecord`, `PurchaseRequisition`, `VendorEvaluation`, `PurchaseOrder`, `PoItem`, `GoodsReceipt`, `GoodsHandover`, `Uspk`, `TechnicalEvaluation`, `Spk`, `ServiceHandover`, `ProgressLog`, `ProjectComment`, `ProjectAttachment`, `Notification`, `NotificationSetting`, `AuditLog`.
- **10 Model Master Data:** `Region`, `Company`, `EstateLocation`, `EstateBlock`, `MaterialCatalogItem`, `Supplier`, `ApprovalMatrixRule`, `ProjectCategoryItem`, `ProjectTypeItem`, `ProcurementTypeItem`.
- **11 Enum:** `Role` (`ADMIN`, `PIC`, `APPROVER`, `VIEWER`), `ProjectStatus`, `AfceStatus` (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `NEED_REVISION`), `PrStatus`, `PoStatus`, `UspkStatus`, `SpkStatus`, `GoodsHandoverStatus`, `ServiceHandoverType` (`PHO`, `FHO`), `AuditLogAction`, `AuditEntityType`.

</details>

<details>
<summary><strong>Struktur Folder, 5 Domain Context, & Indeks Dokumentasi (14 Berkas)</strong></summary>

- **Struktur Kode:** `src/app/` (`36` halaman + `3` error/404 boundary + `5` loading skeleton + `7` API routes), `src/components/`, `src/context/domains/` (`master-data`, `user-ui`, `projects-workflow`, `notifications`, `project-collaboration` + `sync-channel.ts`), `src/lib/`, `src/server/` (`actions/projects/*`, `state/*`, `rate-limit.ts`, `perf-logger.ts`), `prisma/`, `scripts/`, `tests/` (`24` berkas pengujian), `.github/workflows/ci.yml`.
- **Indeks Dokumentasi Proyek:**
  - Root: [README.md](README.md), [CONTEXT.md](CONTEXT.md), [AGENTS.md](AGENTS.md), [FLOW-MAPPING.md](FLOW-MAPPING.md), [AUDIT.md](AUDIT.md)
  - `docs/`: [docs/PRD.md](docs/PRD.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DATA-MODEL.md](docs/DATA-MODEL.md), [docs/WORKFLOW.md](docs/WORKFLOW.md), [docs/MVP-SCOPE.md](docs/MVP-SCOPE.md), [docs/DESIGN.md](docs/DESIGN.md), [docs/DEPLOYMENT-VERCEL.md](docs/DEPLOYMENT-VERCEL.md), [docs/CLOUDFLARE-R2-SETUP.md](docs/CLOUDFLARE-R2-SETUP.md), [docs/GOOGLE-DRIVE-SETUP.md](docs/GOOGLE-DRIVE-SETUP.md)

</details>

---

## Checklist Uji Operasional End-to-End

Gunakan daftar periksa interaktif di bawah ini saat melakukan uji alur operasional lengkap atau *onboarding* tim baru:

- [ ] **1. Inisiasi Proyek (`/workspace/new`):** Isi identitas proyek, multi-lokasi kebun, jadwal baseline dengan pemilih kalender, serta item WBS fisik (`Physical Execution`) dan/atau material (`Supporting Materials`) dengan total bobot tepat `100%`.
- [ ] **2. Otorisasi AFCE (`/afce`):** Ajukan AFCE dan catat persetujuan manual SAP tiap level wajib hingga status menjadi `Approved`, uji tombol `Salin Gambar` pada timeline vertikal, serta unduh **Lembar Persetujuan** (PDF/DOCX).
- [ ] **3. Jalur Barang (`/procurement?track=barang`):** Catat PR, lengkapi Evaluasi Vendor (`RECOMMENDED`), terbitkan PO multi-item, lalu catat `GR` parsial/penuh serta `BAST Barang` hingga progres item Material terhitung otomatis.
- [ ] **4. Jalur Jasa (`/procurement?track=jasa`):** Buat USPK untuk item pekerjaan fisik (pilih kontraktor master atau `Swakelola (Tim Internal Kebun)`), catat Evaluasi Teknis, aktifkan kontrak SPK (`1:1`), lalu catat serah terima **`PHO` / `FHO`**.
- [ ] **5. Pelaksanaan, Kurva-S, & Laporan (`/execution` & `/reports`):** Catat realisasi volume fisik lewat Input Harian Cepat / Dialog Harian / Dialog Mingguan, verifikasi Kurva-S otomatis, lalu uji filter Multi-PT dan ekspor pada 3 tab `/reports` (`Portofolio & Anggaran`, `Summary Project WM`, dan `Weekly Report`).
