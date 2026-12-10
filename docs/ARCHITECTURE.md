# Architecture - Arsitektur WM-Toolkit

## High-Level
```
[Browser] <-> [Next.js 15 App Router (Vercel, region sin1)] <-> [PostgreSQL (Neon)]
                               |
                               +--> [Cloudflare R2 (Default Presigned Storage)]
                               +--> [Google Drive API (Alternatif / Tautan Lama)]
                               +--> [Vercel Cron (/api/cron/check-deadlines)]
```

## Stack
| Layer | Teknologi |
|---|---|
| Frontend | Next.js 15.1.0 App Router, React 19, TypeScript 5.7, Tailwind CSS 3.4, Radix UI + Semantic Design Tokens (`docs/DESIGN.md`), Lucide Icons, Recharts 2.15, Sonner, `cmdk` |
| Backend | Server Actions (`src/server/actions/*`), API Routes (`src/app/api/*`), Zod 4.6 |
| Database | PostgreSQL (Neon) dengan indeks non-destruktif |
| ORM | Prisma 7 (`@prisma/adapter-pg`, output client ke `src/generated/prisma`) |
| Auth | NextAuth v5 (`5.0.0-beta.32`, Credentials + `bcryptjs`, sesi JWT 8 jam, `trustHost: true`) |
| File Storage | Hybrid: Cloudflare R2 (`@aws-sdk/client-s3` + presigned URL hingga 15 MB) sebagai default + Google Drive API (`googleapis`) sebagai alternatif/tautan |
| Ekspor Klien | `jspdf` + `jspdf-autotable` (PDF & PDF capture), `docx` (Word Lembar Persetujuan), `xlsx-writer.ts` (Excel `.xlsx`), Canvas API (PNG capture) |
| Deploy & CI | Vercel (`vercel.json`, region `sin1`) + GitHub Actions CI (Node `24.x`, `pnpm` 12: `typecheck`, `lint`, `test`, `build`) |
| Cron | Vercel Cron (`0 1 * * *` ke `/api/cron/check-deadlines`) |

## Pola Arsitektur & Optimasi
- **Monolith Terstruktur:** Server Components untuk hidrasi awal + Server Actions tervalidasi Zod & RBAC di `src/server/actions/` (modul proyek dipecah ke `src/server/actions/projects/`: `crud.ts`, `wbs.ts`, `boq.ts`, `schedule.ts`, `wm-summary.ts`, `weekly-outlook.ts`, `shared.ts`).
- **Scoping & Mapping Server (`src/server/state/`):** Dipisah menjadi `scoping.ts` (isolasi PT/PIC), `slices.ts` (query batch/paralel), `mappers.ts`, dan `pure-helpers.ts`.
- **Konkurensi Transaksi:** Penguncian baris (`SELECT ... FOR UPDATE`) pada approval AFCE, penerimaan barang (GR), pencatatan progres fisik (kolam volume terpadu), dan revisi jadwal.
- **Pemecahan State Klien (`src/context/domains/`):** `AppStateProvider` mengoordinasikan 5 domain context (`master-data-context.tsx`, `user-ui-context.tsx`, `projects-workflow-context.tsx`, `notifications-context.tsx`, `project-collaboration-context.tsx`) beserta `onboarding-context.tsx`, penyegaran anti-balapan (`refreshSeqRef`), dan sinkronisasi multi-tab (`sync-channel.ts` via `BroadcastChannel` + `localStorage`).
- **Dynamic Imports & Skeletons:** Komponen berat `PortfolioCharts`, `WeeklyOutlookCharts`, `SCurveChart`, dan `UnifiedGantt` dimuat dengan `next/dynamic` (`ssr: false`), didukung 5 `loading.tsx` skeleton dan 3 error/404 boundary.
- **Observabilitas Performa (`src/server/perf-logger.ts`):** `measureServerTiming` menulis header `Server-Timing` dan mencatat peringatan `[PERF-SLOW]` apabila durasi melampaui `PERF_WARN_THRESHOLD_MS` (default `500` ms).

## API Routes (`src/app/api/`)
1. `/api/auth/[...nextauth]` - Handler NextAuth v5 Credentials & sesi JWT.
2. `/api/health` - Pemeriksaan koneksi database (`SELECT 1`), mengembalikan `{"status":"sehat"}` beserta header `Server-Timing`.
3. `/api/cron/check-deadlines` - Pemeriksaan harian proyek terlambat, AFCE tertunda, `poDeadlineDate` PR, dan `materialDeadlineDate` PO, sinkronisasi `ewsStatus`, serta pembuatan notifikasi batch (deduplikasi 24 jam tanpa N+1). Dilindungi `CRON_SECRET` (`timingSafeEqual`) atau sesi `ADMIN`.
4. `/api/upload/presign` - Menghasilkan Presigned PUT URL Cloudflare R2 (maks 15 MB, berlaku 5 menit) setelah memeriksa sesi, role non-`VIEWER`, rate limit, tipe MIME/ekstensi kanonik, dan akses PT proyek.
5. `/api/upload` - Fallback upload server-proxy (Google Drive API atau R2) dengan validasi magic bytes (`validateUploadMagicBytes`) dan batas payload serverless Vercel 4,5 MB.
6. `/api/files/[fileId]/preview` - Pratinjau inline aman (`PDF`, `PNG`, `JPEG`, `WEBP`, `TXT`), otorisasi PT proyek, mendukung validasi `ETag` dan `304 Not Modified` (`Cache-Control: private, max-age=300, must-revalidate`).
7. `/api/files/[fileId]/download` - Otorisasi PT proyek; untuk objek R2 melakukan HTTP `307` redirect ke Presigned GET URL berdurasi 60 detik, sedangkan berkas Google Drive dialirkan melalui stream proxy.

## Keamanan & Kontrol Akses
- **Fail-Closed PT/Company Scoping:** Akun non-Admin (`PIC`, `APPROVER`, `VIEWER`) hanya dapat mengakses proyek dan berkas untuk PT pada `User.assignedCompanyIds`.
- **Isolasi Kepemilikan PIC:** PIC hanya dapat mengubah, mengarsipkan, memulihkan, menutup, dan memutasi dokumen pada proyek miliknya sendiri (`picId` / fallback `createdById`).
- **Middleware (`src/middleware.ts`) & Header Keamanan (`next.config.ts`):** Memproteksi seluruh rute aplikasi privat serta endpoint `/api/*` non-publik; menerapkan `Strict-Transport-Security`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, dan `Content-Security-Policy` (termasuk `connect-src 'self' https://*.r2.cloudflarestorage.com`).
- **Rate Limiting (`src/server/rate-limit.ts`):** Pembatasan in-memory pada login (`10` percobaan per `15` menit per email) dan permintaan unggah (`30` permintaan per `5` menit per pengguna).
- **Keamanan Berkas & Ekspor:** Validasi ekstensi-MIME + magic bytes, sanitasi URL aman (`https://` atau `/api/files/...`), proteksi CSV Formula Injection, dan XML control character stripping pada ekspor `.xlsx`.
- **Audit Log Immutable:** Seluruh mutasi tercatat otomatis di `audit_logs` dengan diff JSON dan hanya tampil penuh untuk `ADMIN`.

## Alur Data Utama (Dua Cabang setelah AFCE)
```
AFCE Approved
   |-- Jalur Barang:
   |     PR -> Evaluasi Vendor (RECOMMENDED) -> PO (1:N) -> Goods Receipt (GR) -> BAST Barang
   |
   +-- Jalur Jasa:
         USPK (Kontraktor/Swakelola) -> Evaluasi Teknis (RECOMMENDED) -> SPK (1:1) -> Pelaksanaan Fisik -> BAST Jasa (PHO/FHO)
```
Satu proyek dapat menjalankan kedua jalur sekaligus hingga penutupan resmi (`ProjectClosingDialog`).

## Arsitektur Frontend & Design System
Seluruh lapisan antarmuka mengacu pada `docs/DESIGN.md` dan `AGENTS.md` dengan pemisahan ketat antara presentasi UI dan logic bisnis:
- **Token Layer (`src/app/globals.css`, `tailwind.config.ts`):** CSS Variables semantik Light Mode dan Dark Mode (`--bg-canvas`, `--bg-sidebar`, `--bg-surface`, `--text-primary`, `--border-subtle`, `--accent-primary`, serta token `status-*` dan `priority-*`).
- **Primitives Layer (`src/components/ui/`):** 22 komponen dasar berbasis Radix UI termasuk `DatePickerInput` dan `MultiSelectPopover`.
- **Shared Operational Layer (`src/components/shared/`):** Komponen high-density (`StatusPill`, `StatusBadge`, `PriorityFlag`, `AvatarGroup`, `AvatarPickerDialog`, `CompactTable`, `TaskRow`, `TaskGroupHeader`, `SlideOverDrawer`, `ThemeToggle`, `EmptyState`, `CurrencyText`, `AfceBudgetBar`, `AttachmentPreview`).
- **Shell & View Pattern:** Sidebar kiri hierarkis (`240px`, submenu lipat *Laporan* dan *Master Data*), Topbar global (`48px`), View-Switcher bar (`44px`), baris daftar padat (`38px`), loading skeleton per rute (`loading.tsx`), dan `SlideOverDrawer` detail.
