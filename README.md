<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme-hero-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/readme-hero-light.svg">
  <img alt="WM-Toolkit - Aplikasi pencatatan dan monitoring proyek teknis perkebunan" src="docs/assets/readme-hero-light.svg" width="100%">
</picture>

<div align="center">

[![CI Quality & Build](https://github.com/rssyid/wmtoolkit/actions/workflows/ci.yml/badge.svg)](https://github.com/rssyid/wmtoolkit/actions/workflows/ci.yml)
![Next.js 15.5.29](https://img.shields.io/badge/Next.js-15.5.29-111827?style=flat-square)
![React 19](https://img.shields.io/badge/React-19-1D4ED8?style=flat-square)
![Prisma 7.10.1](https://img.shields.io/badge/Prisma-7.10.1-0F7653?style=flat-square)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-0F7653?style=flat-square)
![Cloudflare R2](https://img.shields.io/badge/Storage-Cloudflare_R2_%2B_GDrive-0B5E42?style=flat-square)
![Node 24.x](https://img.shields.io/badge/Node.js-24.x-334155?style=flat-square)
![pnpm 12](https://img.shields.io/badge/pnpm-12-9A3412?style=flat-square)

[Konsep dan alur](#konsep-dan-alur-dual-track) | [Peran RBAC](#eksplorator-peran-rbac) | [Etalase fitur](#etalase-fitur-modular) | [Arsitektur dan Graphify](#arsitektur-sistem-dan-peta-kode-graphify) | [Setup lokal](#setup-lokal-dan-troubleshooting) | [Referensi developer](#referensi-cepat-developer) | [Checklist uji E2E](#checklist-uji-operasional-end-to-end)

</div>

---

> [!IMPORTANT]
> Aplikasi pencatatan (bukan approval otomatis): WM-Toolkit mendokumentasikan proyek teknis perkebunan kelapa sawit (infrastruktur air, tanggul, drainase, jembatan, jalan, serta pengadaan barang dan jasa) dari inisiasi sampai penutupan. Persetujuan resmi AFCE tetap berjalan di SAP perusahaan, lalu tim mencatat realisasi tiap level secara manual lengkap dengan nomor dokumen dan bukti SAP.

---

## Konsep dan alur dual-track

Setelah dokumen AFCE berstatus `Approved`, satu proyek dapat menjalankan dua cabang pengadaan secara paralel: Jalur barang dan Jalur jasa.

```mermaid
flowchart LR
    Init["1. Inisiasi proyek\nWizard 4 langkah (/workspace/new)\nMulti-lokasi dan WBS 100%"] --> Afce["2. Otorisasi AFCE\nMatriks 9 level manual SAP\n(/workspace/[id]/afce)"]
    Afce --> Gate{"Status AFCE\nApproved?"}

    Gate -->|Cabang barang| PR["PR SAP\n(+ poDeadlineDate)"]
    PR --> EvalV["Evaluasi vendor\n(Guardrail RECOMMENDED)"]
    EvalV --> PO["PO multi-item\n(1 PR : N PO + materialDeadlineDate)"]
    PO --> GR["Goods Receipt (GR)\ndan BAST barang"]

    Gate -->|Cabang jasa| USPK["USPK fisik\n(Kontraktor atau Swakelola)"]
    USPK --> EvalT["Evaluasi teknis\n(Guardrail RECOMMENDED)"]
    EvalT --> SPK["Kontrak SPK\n(1 USPK : 1 SPK)"]
    SPK --> Exec["Pelaksanaan fisik\nKolam volume harian dan mingguan\n+ Kurva-S dan Adendum"]
    Exec --> BASTJ["BAST jasa\n(PHO dan FHO)"]

    GR --> Close["Penutupan proyek\n(ProjectClosingDialog)"]
    BASTJ --> Close
    Close --> Reports["Laporan 4 tab (/reports)\nPortofolio | Ringkasan proyek WM | Laporan mingguan | Matriks progres mingguan"]
```

### Perbandingan cepat dua cabang pengadaan

| Aspek operasional | Jalur barang (`?track=barang`) | Jalur jasa (`?track=jasa`) |
|---|---|---|
| Filter item WBS | Non-`Physical Execution` (`Material` atau `Supporting Materials`) | Khusus item fisik (`Physical` atau `Physical Execution`) |
| Pelaksana atau rekanan | Vendor atau supplier dari master data | Kontraktor master atau `Swakelola (Tim Internal Kebun)` |
| Guardrail kontrak | PO mewajibkan PR `Released` dan Evaluasi vendor `RECOMMENDED` | SPK (1:1 per USPK) mewajibkan USPK `APPROVED` atau Evaluasi teknis `RECOMMENDED` |
| Perhitungan progres | Dihitung otomatis dari realisasi PO, GR, dan BAST | Diinput harian atau mingguan pada satu kolam volume bersumber target SPK atau USPK |
| Dokumen serah terima | `GoodsReceipt` (parsial atau penuh) dan `GoodsHandover` (BAST barang) | `ServiceHandover` tahapan `PHO` dan `FHO` |

<details>
<summary><strong>Pratinjau identitas visual dan sistem desain (klik untuk membuka)</strong></summary>

Antarmuka WM-Toolkit mengacu pada spesifikasi tunggal di [docs/DESIGN.md](docs/DESIGN.md) dengan kepadatan baris tabel `38px`, batas tipis `1px`, angka `tabular-nums` (`Plus Jakarta Sans` dan `IBM Plex Mono`), serta dukungan penuh Light Mode dan Dark Mode sesuai standar kontras WCAG AA.

| Halaman login (editorial lahan gambut) | Panduan sistem desain |
|---|---|
| <img src="public/images/login-peatland-illustration.webp" alt="Ilustrasi lahan gambut halaman login WM-Toolkit" width="380" /> | Lihat seluruh token warna, tipografi, dan spesifikasi komponen pada [docs/DESIGN.md](docs/DESIGN.md) serta aturan kualitas pada [AGENTS.md](AGENTS.md). |

</details>

---

## Eksplorator peran RBAC

WM-Toolkit menerapkan kontrol akses 4 peran RBAC dengan isolasi perusahaan secara fail-closed (`User.assignedCompanyIds`). Buka rincian tiap peran untuk melihat batasan akses dan tugas hariannya.

| Peran | Cakupan perusahaan (PT) | Mutasi dokumen dan proyek | Approval atau evaluasi | Audit log sistem |
|---|---|---|---|---|
| `ADMIN` | Semua PT | Penuh (termasuk Recycle Bin permanen) | Penuh | Akses penuh (JSON Diff) |
| `PIC` | Terbatas `assignedCompanyIds` | Proyek miliknya (`picId` atau `createdById`) | Input dan ajukan dokumen proyek | Ringkasan aktivitas proyek |
| `APPROVER` | Terbatas `assignedCompanyIds` | Baca proyek dalam PT | Catat approval AFCE, Vendor, dan Teknis | Ringkasan aktivitas proyek |
| `VIEWER` | Terbatas `assignedCompanyIds` | Baca dan komentar (`@mention` dan `#dokumen`) | Tidak tersedia | Tidak tersedia |

<details>
<summary><strong>Peran ADMIN - Tata kelola sistem, master data, dan Audit Log penuh</strong></summary>

- Akses perusahaan: melihat dan mengelola seluruh proyek lintas PT tanpa batasan `assignedCompanyIds`.
- Pengelolaan master data (`/master-data/*`): mengelola 10 sub-modul tata kelola, yaitu Lokasi 4 tab (Wilayah, PT, Kebun, dan Blok), Material SAP, Supplier, Kategori proyek, Tipe proyek, Tipe pengadaan, Matriks approval 9 level, Matriks RBAC (`/master-data/rbac`), Manajemen pengguna (penugasan `assignedCompanyIds` dan reset kata sandi), serta Kalender pelaporan mingguan (`/master-data/reporting-calendar`).
- Pemeliharaan dan audit: membuka tab `Audit Log` lengkap beserta JSON Diff Inspector, memicu cron EWS manual di `/notifications`, memulihkan atau menghapus permanen item Recycle Bin, serta menjalankan utilitas `Pemeliharaan sistem` di `/settings?tab=maintenance` (ekspor backup JSON, seed 8 proyek demo, hapus data demo dengan konfirmasi frasa `"HAPUS DATA DEMO"` dan pengaman `ALLOW_PROD_DEMO_RESET`, reset produksi kosong, dan reset onboarding).

</details>

<details>
<summary><strong>Peran PIC - Eksekutor proyek teknis kebun</strong></summary>

- Isolasi kepemilikan: PIC dapat melihat proyek dalam PT pada `assignedCompanyIds`, tetapi mutasi proyek, AFCE, PR, PO, GR, BAST, USPK, SPK, PHO atau FHO, progres fisik, serta arsip dan penutupan proyek hanya berlaku bagi proyek miliknya (`picId` atau fallback `createdById`). Proyek PIC lain di PT yang sama bersifat baca dan komentar.
- Alur harian utama:
  1. Membuat proyek baru lewat Wizard 4 langkah (`/workspace/new`) dengan total bobot WBS tepat `100%`.
  2. Mengajukan AFCE (`/workspace/[projectId]/afce`) dan melampirkan bukti SAP.
  3. Menjalankan pengadaan barang dan jasa pada `/workspace/[projectId]/procurement`.
  4. Mencatat realisasi volume fisik harian atau mingguan di `/workspace/[projectId]/execution` serta memperbarui `Ringkasan proyek WM` dan `Laporan mingguan` di `/reports`.

</details>

<details>
<summary><strong>Peran APPROVER - Verifikator AFCE dan evaluasi pengadaan</strong></summary>

- Isolasi perusahaan: terbatas secara fail-closed pada proyek dalam daftar `assignedCompanyIds`.
- Wewenang pencatatan verifikasi:
  - Mencatat keputusan manual tiap level matriks AFCE (`Approve`, `Revise` menuju `NEED_REVISION`, atau `Reject`) lengkap dengan nomor dokumen SAP dan lampiran bukti.
  - Mencatat hasil Evaluasi vendor (`RECOMMENDED` atau `NOT_RECOMMENDED`) di Jalur barang dan Evaluasi teknis di Jalur jasa.
  - Memantau kepatuhan tenggat serta deviasi jadwal melalui `/dashboard` dan `/reports`.

</details>

<details>
<summary><strong>Peran VIEWER - Pemantau portofolio dan kolaborasi komentar</strong></summary>

- Akses baca terbatas PT: memantau daftar proyek, KPI dashboard, Kurva-S, serta laporan portofolio dan mingguan pada PT yang ditugaskan.
- Kolaborasi terkendali: menulis komentar Tiptap, menyebut hingga 20 rekan tim dengan `@mention`, serta menautkan nomor dokumen `#` di `CollaborationDrawer` maupun `/workspace/[projectId]/comments`.
- Pembatasan keamanan: tidak dapat mengubah proyek maupun mengunggah berkas ke server (`/api/upload/presign` dan `/api/upload` menolak `VIEWER` dengan kode `403`).

</details>

---

## Etalase fitur modular

Buka setiap panel berikut untuk melihat rincian modul yang tersedia di aplikasi.

<details>
<summary><strong>1. Workspace proyek terpadu (4 primary hubs dan Collaboration Drawer)</strong></summary>

Seluruh aktivitas detail proyek (`/workspace/[projectId]`) tergabung ke dalam 4 primary integrated tabs (dengan 10 sub-rute lama tetap aktif sebagai Server Component `redirect()`):

1. Ringkasan proyek (`/workspace/[projectId]`): menampilkan Smart Action Stepper kontekstual, metrik anggaran dan durasi, log harian terbaru, `ProjectClosingDialog` untuk penutupan resmi, serta `ApprovalSheetDownloadButton` untuk mengunduh Lembar Persetujuan Proyek dalam format PDF (`jsPDF`) atau Word (`.docx`).
2. Otorisasi AFCE (`/workspace/[projectId]/afce`): menyediakan matriks wewenang 9 level (`WM -> EM -> GEM -> RH -> PH -> MCA -> CFO -> COO -> Chairman`), timeline vertikal scrollable (`AFCEStepper`) dengan tombol `Salin Gambar` PNG ke clipboard, serta dialog pencatatan SAP.
3. Hub pengadaan dan kontrak (`/workspace/[projectId]/procurement`):
   - `?track=barang`: PR (`poDeadlineDate`), Evaluasi vendor, PO multi-item (`materialDeadlineDate`), Goods Receipt (GR parsial atau penuh), dan BAST barang.
   - `?track=jasa`: USPK (vendor master atau `Swakelola`), Evaluasi teknis, Kontrak SPK (`1:1`), serta BAST jasa `PHO` dan `FHO` (`ServiceHandoverDialog`).
4. Hub pelaksanaan dan progres (`/workspace/[projectId]/execution`): memuat grafik Kurva-S otomatis (`SCurveChart`), input progres fisik harian dan mingguan dalam satu kolam volume terpadu bersumber target SPK atau USPK, penguncian transaksi (`SELECT ... FOR UPDATE`), pengelolaan WBS (`?tab=wbs`), Matriks Gantt dan Adendum (`?tab=schedule`), serta BOQ (`?tab=boq`).
5. Universal Collaboration Drawer (`Sheet`): menggabungkan editor komentar Tiptap (`@mention`, pemilih referensi nomor dokumen `#`, dan chip navigasi), repositori berkas hybrid Cloudflare R2 dan Google Drive, serta jejak audit tingkat proyek.

</details>

<details>
<summary><strong>2. Dashboard 3 tab dan laporan 4 tab termasuk slide 16:9 (/dashboard dan /reports)</strong></summary>

- Pusat komando (`/dashboard`):
  - Tab `Ringkasan`: 4 Hero KPI, filter wilayah dan fokus, Dual-Track Pipeline Status Bar, `UnifiedGantt` multi-proyek (mingguan, bulanan, dan kuartalan), antrean AFCE, peringatan EWS (`Normal`, `Warning`, dan `Critical`), Kurva-S, serta Live Audit Feed.
  - Tab `Linimasa Gantt`: tampilan Gantt multi-proyek lebar penuh dengan garis penanda hari ini.
  - Tab `Audit Log`: konsol filter multi-kriteria, ekspor CSV ber-BOM UTF-8, dan JSON Diff Inspector (lazy-loaded).
- Hub pelaporan (`/reports` - terhubung submenu lipat sidebar):

| Tab laporan | Fokus data dan filter | Format ekspor |
|---|---|---|
| Portofolio dan anggaran (`?tab=portfolio`) | Rekap multi-proyek, rincian kebun, grafik Recharts, filter multi-PT, kebun, status, EWS, dan tanggal | Excel (`.xlsx`), CSV, Cetak |
| Ringkasan proyek WM (`?tab=wm-summary`) | Rincian per item pekerjaan dan nomor PO, tenggat PR serta PO, status risiko bulanan, drawer edit (`WmSummaryEditDrawer`) | Excel (`.xlsx`), Unduh atau salin PNG, PDF capture (`jsPDF`) |
| Laporan mingguan (`?tab=weekly-outlook`) | Capaian mingguan proyek, grafik outlook (`WeeklyOutlookCharts`), tabel perhatian khusus, kendala dan tindakan korektif, serta pratinjau deck slide 16:9 (`WeeklySlidePreview`) | Excel (`.xlsx`), Unduh atau salin PNG per slide maupun semua slide, PDF 16:9 (`jsPDF`) |
| Matriks progres mingguan (`?tab=weekly-matrix`) | Matriks rencana terhadap realisasi volume mingguan (MI) per item pekerjaan, pemilih tahun/bulan/minggu aktif, drawer edit (`WeeklyMatrixEditDrawer`) | Excel (`.xlsx`), CSV, Unduh atau salin PNG, PDF capture (`jsPDF`) |

</details>

<details>
<summary><strong>3. Pengaturan 5 sub-tab, master data 10 sub-modul, notifikasi EWS, dan panduan PIC</strong></summary>

- Pengaturan (`/settings`):
  - `Profil pengguna` (`?tab=profile`): nama, jabatan, unit kebun, bio, zona waktu, dan pemilih avatar.
  - `Keamanan dan akses` (`?tab=security`): ganti kata sandi aman dan ringkasan hak akses PT.
  - `Tampilan dan antarmuka` (`?tab=appearance`): Light atau Dark Mode, kepadatan tabel, dan format tampilan.
  - `Notifikasi dan peringatan` (`?tab=notifications`): sakelar per jenis (`LATE_PROJECT`, `PENDING_APPROVAL`, `NEW_TASK`, dan `DEADLINE_REMINDER`).
  - `Pemeliharaan sistem` (`?tab=maintenance`, khusus `ADMIN`): ekspor snapshot JSON lengkap, seed 8 proyek demo, hapus data demo dengan konfirmasi frasa `"HAPUS DATA DEMO"` dan pengaman produksi `ALLOW_PROD_DEMO_RESET`, reset produksi kosong, serta reset status onboarding pengguna.
- Master data (`/master-data/*`, khusus `ADMIN`): hub ringkasan ditambah 10 sub-modul (`locations` 4 tab Region, Company, Estate, dan Block, `materials`, `suppliers`, `project-categories`, `project-types`, `procurement-types`, `approval-matrix`, `rbac`, `users`, dan `reporting-calendar` untuk siklus minggu pelaporan serta kustomisasi minggu per bulan).
- Notifikasi (`/notifications`) dan Panduan (`/guide`): pusat peringatan EWS yang terhubung ke Vercel Cron harian (`0 1 * * *`), komponen `NotificationCenter` di Topbar, serta panduan onboarding interaktif 7 tahap dengan peta alur cabang pengadaan.

</details>

<details>
<summary><strong>4. Keamanan, penyimpanan hybrid, dan optimasi performa</strong></summary>

- Autentikasi dan rate limiting persisten: NextAuth v5 (Credentials dan `bcryptjs`, sesi JWT `8` jam), `middleware.ts` melindungi rute privat dan `/api/*`, serta rate limiter berbasis tabel `RateLimitBucket` di PostgreSQL (`10` percobaan login per `15` menit per email dan `30` unggahan per `5` menit per pengguna) dengan fallback in-memory saat pengujian lokal.
- Security Headers dan sanitasi (`next.config.ts`): menerapkan `Strict-Transport-Security`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, dan `Content-Security-Policy` (termasuk `connect-src` Cloudflare R2), proteksi CSV Formula Injection, serta pembersihan karakter kontrol XML pada `.xlsx`.
- Penyimpanan berkas hybrid dan `StorageObject`: Cloudflare R2 menjadi pilihan utama lewat presigned PUT URL (`/api/upload/presign`, batas `15 MB`, berlaku 5 menit), validasi magic bytes objek R2 sebelum pendaftaran lampiran, registri `StorageObject` untuk otorisasi berkas eksak per proyek dan PT (bebas celah substring IDOR), unduhan HTTP `307` ke Presigned GET URL (`60` detik), pratinjau inline dengan `ETag` dan `304 Not Modified`, serta alternatif Google Drive API (`/api/upload`, batas serverless `4,5 MB`).
- Performa klien dan server: pemecahan `AppStateProvider` ke 5 domain context (`src/context/domains/`), sinkronisasi multi-tab (`BroadcastChannel`), dynamic import (`PortfolioCharts`, `WeeklyOutlookCharts`, `SCurveChart`, dan `UnifiedGantt`), indeks database non-destruktif, batas koneksi `PG_POOL_MAX`, serta header `Server-Timing` (`src/server/perf-logger.ts`).

</details>

---

## Arsitektur sistem dan peta kode Graphify

```mermaid
flowchart TB
    Browser["Browser klien\n(5 Domain Contexts + BroadcastChannel + Dynamic Charts + Tiptap)"]
    NextApp["Next.js 15.5.29 App Router (Vercel sin1)\nServer Components + Server Actions (Zod/RBAC) + 7 API Routes"]
    DB["PostgreSQL (Neon)\nPrisma 7.10.1 (@prisma/adapter-pg) | 39 Model | 11 Enum"]
    R2["Cloudflare R2 (Utama)\nPresigned PUT/GET (<= 15 MB) + Magic Bytes + StorageObject"]
    GDrive["Google Drive API (Hybrid)\nAlternatif upload (< 4,5 MB) dan tautan URL"]
    Cron["Vercel Cron (0 1 * * *)\n/api/cron/check-deadlines + CRON_SECRET"]

    Browser <--> NextApp
    NextApp <--> DB
    Browser -.->|Presigned PUT/GET| R2
    NextApp <--> R2
    NextApp <--> GDrive
    Cron -->|Batch EWS dan pengingat deduplikasi 24 jam| NextApp
```

### Grafik arsitektur kode (Graphify)

Peta keterhubungan modul, komponen UI, Server Actions, utilitas, dan dokumentasi dibuat memakai [Graphify](https://github.com/Graphify-Labs/graphify) (`graphifyy`) berbasis ekstraksi AST lokal (`tree-sitter`) dan pengelompokan komunitas Leiden tanpa LLM eksternal.

![Pratinjau grafik arsitektur kode WM-Toolkit (Graphify)](docs/assets/wm-toolkit-graphify.png)
*(Gambar statis di atas adalah ilustrasi struktur; laporan metrik terbaru tersimpan di `graphify-out/GRAPH_REPORT.md`, sedangkan berkas lokal besar `graphify-out/graph.html` dan `graphify-out/graph.json` dikecualikan dari Git melalui `.gitignore`.)*

| Metrik Graphify (10 Desember 2026) | Hasil pemindaian |
|---|---|
| Cakupan berkas | `329` berkas kode dan dokumentasi (`~318.062` kata, mengecualikan `.agents/`, `node_modules`, `.next`, `.venv-graphify`, dan `src/generated/prisma`) |
| Total node dan relasi (`Edge`) | `2.512` node, `10.141` relasi (`edge`), `108` komunitas modul (`74` utama tampil di laporan) |
| Akurasi ekstraksi | `99% EXTRACTED`, `1% INFERRED` (`116` relasi inferensi, rata-rata confidence `0.91`), `0% AMBIGUOUS` |
| Siklus impor (`Import Cycles`) | Tidak ada (`0` siklus terdeteksi) |

- Laporan lengkap: buka [graphify-out/GRAPH_REPORT.md](graphify-out/GRAPH_REPORT.md).
- Grafik interaktif lokal: jalankan perintah rebuild Graphify di bawah untuk menghasilkan `graphify-out/graph.html` dan `graphify-out/graph.json` di mesin lokal Anda.

<details>
<summary><strong>10 abstraksi paling terhubung (God Nodes), komunitas utama, dan perintah rebuild Graphify</strong></summary>

1. `cn()` (`214` relasi) - Utilitas penggabungan kelas Tailwind UI
2. `Button` (`179` relasi) - Komponen tombol standar `src/components/ui/button.tsx`
3. `react` (`146` relasi) - Pustaka antarmuka React 19
4. `formatActionError()` (`140` relasi) - Penyeragam format galat Server Actions
5. `recordServerAuditLog()` (`117` relasi) - Pencatat log audit transaksi server
6. `requireRole()` (`116` relasi) - Penjaga otorisasi peran pada Server Actions
7. `lucide-react` (`110` relasi) - Ikon SVG resmi aplikasi
8. `Input` (`106` relasi) - Komponen input standar dengan gaya fokus aksesibel
9. `useAppState()` (`104` relasi) - Hook utama konteks state aplikasi
10. `StatusPill()` (`96` relasi) - Komponen lencana status semantik `src/components/shared/status-pill.tsx`

Komunitas modul utama: `DialogContent`, `formatErrorMessage`, `app-state-context.tsx`, `rbac/page.tsx`, `slices.ts`, `StatusPill`, `reports/page.tsx`, `actions/master-data.ts`, `google-drive.ts`, `auth-guard.ts`, `gantt-matrix-utils.ts`, `afce-stepper.tsx`, `unified-gantt.tsx`, `cloudflare-r2.ts`, dan `check-deadlines/route.ts`.

```powershell
# 1. Buat virtual environment terisolasi (sekali di awal, pada Python 3.12)
py -3.12 -m venv .venv-graphify
.venv-graphify\Scripts\python.exe -m pip install graphifyy

# 2. Bangun ulang knowledge graph tanpa API key LLM eksternal
.\.venv-graphify\Scripts\graphify.exe update . --force
```

</details>

---

## Setup lokal dan troubleshooting

### Quick start

```powershell
pnpm install
Copy-Item .env.example .env   # Lengkapi DATABASE_URL, AUTH_SECRET, NEXTAUTH_SECRET, dan kredensial storage
pnpm run db:push; pnpm run db:seed
pnpm run dev                  # Buka http://localhost:3000
```

<details>
<summary><strong>Langkah 1: Prasyarat dan daftar variabel lingkungan (.env)</strong></summary>

Prasyarat: Node.js `24.x`, `pnpm` versi `12`, dan akses database PostgreSQL (disarankan Neon).

| Grup | Variabel | Keterangan |
|---|---|---|
| Database | `DATABASE_URL`, `PG_POOL_MAX` | Connection string PostgreSQL utama (dibaca langsung oleh `prisma7.config.ts`) dan batas koneksi pool (`1` sampai `20`) |
| Autentikasi | `AUTH_SECRET`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | Kunci acak minimal 32 karakter dan URL domain aplikasi (`http://localhost:3000` di lokal) |
| Cloudflare R2 (utama) | `STORAGE_PROVIDER`, `R2_ACCOUNT_ID`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | Mengaktifkan presigned upload hingga `15 MB` ([docs/CLOUDFLARE-R2-SETUP.md](docs/CLOUDFLARE-R2-SETUP.md)) |
| Google Drive (opsional) | `GOOGLE_DRIVE_AUTH_MODE`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` atau Service Account, dan `GOOGLE_DRIVE_FOLDER_ID` | Jalur alternatif unggah `< 4,5 MB` atau tautan URL Drive ([docs/GOOGLE-DRIVE-SETUP.md](docs/GOOGLE-DRIVE-SETUP.md)) |
| Cron dan operasional | `CRON_SECRET`, `DEFAULT_USER_PASSWORD`, `PERF_WARN_THRESHOLD_MS`, `ALLOW_PROD_DEMO_RESET` | Pelindung `/api/cron/check-deadlines`, kata sandi awal akun baru, ambang batas `perf-logger.ts` (default `500` ms), dan pengaman reset demo produksi |

</details>

<details>
<summary><strong>Langkah 2: Sinkronisasi database, seed induk, dan seed demo</strong></summary>

```powershell
# Sinkronkan skema Prisma 7.10.1 (39 model, 11 enum) ke PostgreSQL
pnpm run db:push

# Isi akun Administrator dan data induk awal (seed dikonfigurasi di prisma7.config.ts)
pnpm run db:seed

# (Opsional khusus lokal atau staging, jangan jalankan di produksi aktif) Isi 8 proyek demo
pnpm run db:seed:demo
```

</details>

<details>
<summary><strong>Langkah 3: Pengujian, typecheck, lint, dan build produksi lokal</strong></summary>

```powershell
# Verifikasi TypeScript strict (aplikasi, pengujian, dan skrip) serta ESLint CLI Flat Config
pnpm run typecheck
pnpm run typecheck:scripts
pnpm run lint

# Jalankan seluruh berkas pengujian di tests/*.test.ts (44 berkas pengujian, 87 suite, 310 test case)
pnpm run test

# Build produksi Next.js (next build; prisma generate berjalan saat postinstall)
pnpm run build
```

Jika `.env` mengarahkan `NEXTAUTH_URL` atau `AUTH_URL` ke domain produksi (seperti Vercel) dan Anda ingin menguji `pnpm run start` secara lokal di `http://localhost:3000`:

```powershell
$env:AUTH_TRUST_HOST="true"; $env:AUTH_URL="http://localhost:3000"; $env:NEXTAUTH_URL="http://localhost:3000"; pnpm run start
```

</details>

<details>
<summary><strong>Langkah 4: Troubleshooting umum</strong></summary>

| Gejala atau masalah | Penyebab utama | Solusi cepat |
|---|---|---|
| Gagal login pada `pnpm run start` lokal | `NEXTAUTH_URL` di `.env` masih menunjuk URL produksi | Jalankan dengan override `$env:AUTH_TRUST_HOST="true"` dan `http://localhost:3000` |
| Unggah R2 lebih dari 4 MB gagal di browser | Kebijakan CORS bucket R2 belum menyertakan origin lokal atau Vercel | Tambahkan `AllowedOrigins` (`http://localhost:3000`, `https://*.vercel.app`) dan metode `PUT`, `GET`, `HEAD` di R2 CORS Policy |
| HTTP `413 FUNCTION_PAYLOAD_TOO_LARGE` di Vercel | Memakai jalur proxy `/api/upload` untuk berkas lebih dari `4,5 MB` | Aktifkan Cloudflare R2 presigned upload (`R2_*`) agar mendukung hingga `15 MB` |
| Galat `invalid_grant` Google Drive | OAuth Refresh Token masih berstatus Testing (kedaluwarsa 7 hari) | Ubah status OAuth Consent Screen ke `In production` atau beralih ke Cloudflare R2 |

</details>

---

## Referensi cepat developer

<details>
<summary><strong>Katalog 7 API routes (src/app/api/)</strong></summary>

| Endpoint | Metode | Proteksi dan fungsi |
|---|---|---|
| `/api/auth/[...nextauth]` | `GET`, `POST` | Handler NextAuth v5 Credentials (`bcryptjs`) dan sesi JWT 8 jam; login dibatasi 10 kali per 15 menit per email melalui `RateLimitBucket` |
| `/api/health` | `GET` | Ping database (`SELECT 1`), mengembalikan `{"status":"sehat"}` beserta header `Server-Timing` |
| `/api/cron/check-deadlines` | `GET`, `POST` | Cron harian `0 1 * * *` (cek terlambat, AFCE tertunda, tenggat PR dan PO, sinkronisasi `ewsStatus`, deduplikasi 24 jam); proteksi `CRON_SECRET` (`timingSafeEqual`) atau sesi `ADMIN` |
| `/api/upload/presign` | `POST` | Membuat Presigned PUT URL Cloudflare R2 (maksimal `15 MB`, berlaku 5 menit), rate limit 30 kali per 5 menit lewat `RateLimitBucket`, validasi MIME dan ekstensi, akses PT, serta pencatatan `StorageObject` |
| `/api/upload` | `POST` | Proxy server cadangan (Google Drive atau R2) dengan validasi magic bytes (`validateUploadMagicBytes`), pencatatan `StorageObject`, dan batas serverless Vercel `4,5 MB` |
| `/api/files/[fileId]/preview` | `GET` | Pratinjau inline aman (`PDF`, `PNG`, `JPEG`, `WEBP`, dan `TXT`), otorisasi berkas eksak melalui `StorageObject` dan PT proyek, mendukung `ETag`, `304 Not Modified`, dan `Server-Timing` |
| `/api/files/[fileId]/download` | `GET` | Otorisasi berkas eksak melalui `StorageObject` dan PT proyek; objek R2 diarahkan via HTTP `307` ke Presigned GET URL 60 detik, sedangkan berkas Google Drive dialirkan lewat stream proxy |

</details>

<details>
<summary><strong>Ringkasan skema database (39 model Prisma dan 11 enum)</strong></summary>

Skema lengkap didefinisikan pada `prisma/schema.prisma` dan dijelaskan rinci di [docs/DATA-MODEL.md](docs/DATA-MODEL.md):

- 27 model transaksional dan sistem: `User`, `Project`, `WorkItem`, `WorkItemWeeklyEntry`, `BoqItem`, `ScheduleRevision`, `Afce`, `AfceApprovalLevel`, `AfceApprovalRecord`, `PurchaseRequisition`, `VendorEvaluation`, `PurchaseOrder`, `PoItem`, `GoodsReceipt`, `GoodsHandover`, `Uspk`, `TechnicalEvaluation`, `Spk`, `ServiceHandover`, `ProgressLog`, `ProjectComment`, `ProjectAttachment`, `Notification`, `NotificationSetting`, `AuditLog`, `StorageObject`, `RateLimitBucket`.
- 12 model master data dan kalender pelaporan: `Region`, `Company`, `EstateLocation`, `EstateBlock`, `MaterialCatalogItem`, `Supplier`, `ApprovalMatrixRule`, `ProjectCategoryItem`, `ProjectTypeItem`, `ProcurementTypeItem`, `ReportingCalendarSetting`, `ReportingWeekDefinition`.
- 11 enum: `Role` (`ADMIN`, `PIC`, `APPROVER`, `VIEWER`), `ProjectStatus`, `AfceStatus` (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `NEED_REVISION`), `PrStatus`, `PoStatus`, `UspkStatus`, `SpkStatus`, `GoodsHandoverStatus`, `ServiceHandoverType` (`PHO`, `FHO`), `AuditLogAction`, `AuditEntityType`.

</details>

<details>
<summary><strong>Struktur folder, 5 domain context, dan indeks dokumentasi (14 berkas)</strong></summary>

- Struktur kode: `src/app/` (`37` halaman, `3` error/404 boundary, `5` loading skeleton, dan `7` API routes), `src/components/`, `src/context/domains/` (`master-data`, `user-ui`, `projects-workflow`, `notifications`, `project-collaboration`, dan `sync-channel.ts`), `src/lib/`, `src/server/` (`actions/projects/*`, `api-handlers/*`, `state/*`, `document-attachments.ts`, `rate-limit.ts`, dan `perf-logger.ts`), `prisma/`, `prisma7.config.ts`, `eslint.config.mjs`, `tsconfig.scripts.json`, `scripts/`, `tests/` (`44` berkas pengujian, `87` suite, `310` test case), dan `.github/workflows/ci.yml`.
- Indeks dokumentasi proyek:
  - Root: [README.md](README.md), [CONTEXT.md](CONTEXT.md), [AGENTS.md](AGENTS.md), [FLOW-MAPPING.md](FLOW-MAPPING.md), [AUDIT.md](AUDIT.md)
  - `docs/`: [docs/PRD.md](docs/PRD.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DATA-MODEL.md](docs/DATA-MODEL.md), [docs/WORKFLOW.md](docs/WORKFLOW.md), [docs/MVP-SCOPE.md](docs/MVP-SCOPE.md), [docs/DESIGN.md](docs/DESIGN.md), [docs/DEPLOYMENT-VERCEL.md](docs/DEPLOYMENT-VERCEL.md), [docs/CLOUDFLARE-R2-SETUP.md](docs/CLOUDFLARE-R2-SETUP.md), [docs/GOOGLE-DRIVE-SETUP.md](docs/GOOGLE-DRIVE-SETUP.md)

</details>

---

## Checklist uji operasional end-to-end

Gunakan daftar periksa ini saat menguji alur operasional lengkap atau membimbing anggota tim baru:

- [ ] 1. Inisiasi proyek (`/workspace/new`): isi identitas proyek, multi-lokasi kebun, jadwal baseline dengan pemilih kalender, serta item WBS fisik (`Physical Execution`) dan material (`Supporting Materials`) dengan total bobot tepat `100%`.
- [ ] 2. Otorisasi AFCE (`/afce`): ajukan AFCE dan catat persetujuan manual SAP tiap level wajib sampai status menjadi `Approved`, uji tombol `Salin Gambar` pada timeline vertikal, lalu unduh Lembar Persetujuan (PDF dan DOCX).
- [ ] 3. Jalur barang (`/procurement?track=barang`): catat PR, lengkapi Evaluasi vendor (`RECOMMENDED`), terbitkan PO multi-item, lalu catat `GR` parsial atau penuh serta `BAST barang` sampai progres item material terhitung otomatis.
- [ ] 4. Jalur jasa (`/procurement?track=jasa`): buat USPK untuk item pekerjaan fisik (pilih kontraktor master atau `Swakelola (Tim Internal Kebun)`), catat Evaluasi teknis, aktifkan kontrak SPK (`1:1`), lalu catat serah terima `PHO` dan `FHO`.
- [ ] 5. Pelaksanaan, diskusi, dan laporan (`/execution`, `/comments`, dan `/reports`): catat realisasi volume fisik lewat input harian atau mingguan, verifikasi Kurva-S otomatis, uji komentar Tiptap dengan `@mention` serta referensi dokumen `#`, lalu uji filter multi-PT, pratinjau slide 16:9, dan ekspor di 4 tab `/reports` (`Portofolio dan anggaran`, `Ringkasan proyek WM`, `Laporan mingguan`, dan `Matriks progres mingguan`).
