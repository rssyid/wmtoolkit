# Arsitektur WM-Toolkit

## Gambaran tingkat tinggi

```
[Browser] <-> [Next.js 15 App Router (Vercel, region sin1)] <-> [PostgreSQL (Neon)]
                               |
                               +--> [Cloudflare R2 (Penyimpanan Presigned Utama)]
                               +--> [Google Drive API (Alternatif dan Tautan Lama)]
                               +--> [Vercel Cron (/api/cron/check-deadlines)]
```

## Tumpukan teknologi

| Lapisan | Teknologi |
|---|---|
| Frontend | Next.js `15.5.29` App Router, React 19, TypeScript 5.7, Tailwind CSS 3.4, Radix UI dan Semantic Design Tokens (`docs/DESIGN.md`), Lucide Icons, Recharts 2.15, Tiptap 3 (`@tiptap/react`), Sonner (`ThemedToaster`), `cmdk` |
| Backend | Server Actions (`src/server/actions/*`), API Routes (`src/app/api/*`), Zod 4.6 |
| Database | PostgreSQL (Neon) dengan indeks non-destruktif dan batas pool adaptif (`PG_POOL_MAX`) |
| ORM | Prisma `7.10.1` (`@prisma/adapter-pg`, `39` model dan `11` enum, konfigurasi `prisma7.config.ts`, output client ke `src/generated/prisma`) |
| Autentikasi | NextAuth v5 (`5.0.0-beta.32`, Credentials + `bcryptjs`, sesi JWT 8 jam, `trustHost: true`) |
| Penyimpanan berkas | Hybrid: Cloudflare R2 (`@aws-sdk/client-s3`, presigned URL hingga 15 MB, validasi magic bytes, registri `StorageObject`) sebagai pilihan utama + Google Drive API (`googleapis`) sebagai alternatif |
| Ekspor klien | `jspdf` + `jspdf-autotable` (PDF dan PDF 16:9 PNG capture), `docx` (Lembar Persetujuan Word), `xlsx-writer.ts` (Excel `.xlsx`), Canvas API (PNG capture dan slide 16:9) |
| Deploy dan CI | Vercel (`vercel.json`, region `sin1`) + GitHub Actions CI (Node `24.x`, `pnpm` 12: 1 kali `prisma generate` lewat `postinstall`, `typecheck`, `typecheck:scripts`, `lint` ESLint CLI, `test`, dan `pnpm exec next build`) |
| Cron | Vercel Cron (`0 1 * * *` ke `/api/cron/check-deadlines`) |

## Pola arsitektur dan optimasi

- Monolith terstruktur: Server Components menghidrasi data awal, sedangkan Server Actions tervalidasi Zod dan RBAC di `src/server/actions/` menangani mutasi. Modul proyek terbagi di `src/server/actions/projects/` (`crud.ts`, `wbs.ts`, `boq.ts`, `schedule.ts`, `wm-summary.ts`, `weekly-outlook.ts`, `weekly-matrix.ts`, dan `shared.ts`) serta `src/server/actions/reporting-calendar.ts` untuk konfigurasi kalender pelaporan mingguan.
- Scoping dan pemetaan server (`src/server/state/`): kode server dipisah ke `scoping.ts` (isolasi PT dan kepemilikan PIC), `slices.ts` (query batch paralel), `mappers.ts`, dan `pure-helpers.ts`.
- Konkurensi transaksi: sistem mengunci baris (`SELECT ... FOR UPDATE`) saat mencatat approval AFCE, penerimaan barang (GR), pencatatan progres fisik pada kolam volume terpadu, dan revisi jadwal.
- Pemecahan state klien (`src/context/domains/`): `AppStateProvider` mengoordinasikan 5 domain context (`master-data-context.tsx`, `user-ui-context.tsx`, `projects-workflow-context.tsx`, `notifications-context.tsx`, dan `project-collaboration-context.tsx`) bersama `onboarding-context.tsx`. Penyegaran state memakai pelindung urutan (`refreshSeqRef`) dan sinkronisasi multi-tab (`sync-channel.ts` lewat `BroadcastChannel` dan `localStorage`).
- Dynamic import dan skeleton: komponen berat (`PortfolioCharts`, `WeeklyOutlookCharts`, `SCurveChart`, `UnifiedGantt`, dan `AuditLogViewer`) dimuat dengan `next/dynamic` (`ssr: false`), didukung 5 berkas `loading.tsx` dan 3 error atau 404 boundary.
- Observabilitas performa (`src/server/perf-logger.ts`): `measureServerTiming` menulis header `Server-Timing` dan mencatat peringatan `[PERF-SLOW]` jika durasi melampaui `PERF_WARN_THRESHOLD_MS` (default `500` ms).
- Kualitas lint dan skrip: konfigurasi ESLint 9 Flat Config di `eslint.config.mjs` menjalankan aturan `next/core-web-vitals` dan `@typescript-eslint/no-explicit-any` lewat ESLint CLI (`pnpm lint`) tanpa `next lint`. Skrip utilitas di `scripts/` diperiksa terpisah melalui `tsconfig.scripts.json` (`pnpm typecheck:scripts`).

## API routes (`src/app/api/`)

1. `/api/auth/[...nextauth]` - Handler NextAuth v5 Credentials dan sesi JWT 8 jam.
2. `/api/health` - Memeriksa koneksi database (`SELECT 1`), lalu mengembalikan `{"status":"sehat"}` beserta header `Server-Timing`.
3. `/api/cron/check-deadlines` - Memeriksa proyek terlambat, AFCE tertunda, `poDeadlineDate` PR, dan `materialDeadlineDate` PO setiap hari, menyinkronkan `ewsStatus`, lalu membuat notifikasi batch dengan deduplikasi 24 jam. Endpoint ini dilindungi `CRON_SECRET` (`timingSafeEqual`) atau sesi `ADMIN`.
4. `/api/upload/presign` - Membuat Presigned PUT URL Cloudflare R2 (maksimal 15 MB, berlaku 5 menit) setelah memeriksa sesi, peran non-`VIEWER`, rate limit, ekstensi dan MIME kanonik, serta akses PT proyek.
5. `/api/upload` - Menyediakan jalur unggah server-proxy (Google Drive API atau fallback R2) dengan validasi magic bytes (`validateUploadMagicBytes`), pencatatan registri `StorageObject`, dan batas payload serverless Vercel 4,5 MB.
6. `/api/files/[fileId]/preview` - Menampilkan pratinjau inline aman (`PDF`, `PNG`, `JPEG`, `WEBP`, dan `TXT`) setelah memverifikasi izin lewat registri `StorageObject` dan akses PT proyek, lengkap dengan `ETag` dan `304 Not Modified` (`Cache-Control: private, max-age=300, must-revalidate`).
7. `/api/files/[fileId]/download` - Memverifikasi otorisasi berkas eksak melalui `StorageObject` dan akses PT proyek; objek R2 diarahkan lewat HTTP `307` ke Presigned GET URL berdurasi 60 detik, sedangkan berkas Google Drive dialirkan lewat stream proxy.

## Keamanan dan kontrol akses

- Isolasi PT fail-closed: akun non-Admin (`PIC`, `APPROVER`, dan `VIEWER`) hanya dapat membuka proyek dan berkas untuk PT yang terdaftar di `User.assignedCompanyIds`.
- Isolasi kepemilikan PIC: PIC hanya dapat mengubah, mengarsipkan, memulihkan, menutup, dan memperbarui dokumen pada proyek miliknya sendiri (`picId` atau fallback `createdById`).
- Middleware (`src/middleware.ts`) dan header keamanan (`next.config.ts`): melindungi seluruh rute privat dan endpoint `/api/*` non-publik; memasang `Strict-Transport-Security`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, dan `Content-Security-Policy` (termasuk `connect-src` untuk Cloudflare R2).
- Rate limiting persisten (`src/server/rate-limit.ts` dan model `RateLimitBucket`): menyimpan penghitung percobaan di PostgreSQL (dengan fallback in-memory saat uji lokal) untuk membatasi login (`10` percobaan per `15` menit per email) dan permintaan unggah (`30` permintaan per `5` menit per pengguna) secara konsisten lintas instance serverless.
- Otorisasi berkas eksak (`StorageObject`) dan keamanan ekspor: mencocokkan ID berkas secara eksak tanpa pencarian substring `contains`, memverifikasi magic bytes baik pada jalur `/api/upload` maupun objek Cloudflare R2 sebelum pendaftaran lampiran, menyaring URL aman (`https://` atau `/api/files/...`), melindungi ekspor CSV dari Formula Injection, dan membersihkan karakter kontrol XML pada `.xlsx`.
- Pengaman pemeliharaan Admin (`src/server/admin-maintenance.ts`): pembersihan data demo mewajibkan frasa konfirmasi eksak `"HAPUS DATA DEMO"` dan otomatis dinonaktifkan di produksi kecuali `ALLOW_PROD_DEMO_RESET="true"`.
- Audit Log tetap (immutable): seluruh mutasi tercatat otomatis pada tabel `audit_logs` dengan diff JSON dan hanya tampil penuh untuk `ADMIN`.

## Alur data utama (dua cabang setelah AFCE)

```
AFCE Approved
   |-- Jalur barang:
   |     PR -> Evaluasi vendor (RECOMMENDED) -> PO (1:N) -> Goods Receipt (GR) -> BAST barang
   |
   +-- Jalur jasa:
         USPK (kontraktor atau swakelola) -> Evaluasi teknis (RECOMMENDED) -> SPK (1:1) -> Pelaksanaan fisik -> BAST jasa (PHO atau FHO)
```

Satu proyek dapat menjalankan kedua jalur secara bersamaan sampai penutupan resmi (`ProjectClosingDialog`).

## Arsitektur frontend dan design system

Seluruh lapisan antarmuka mengikuti `docs/DESIGN.md` dan `AGENTS.md` dengan pemisahan tegas antara tampilan dan logika bisnis:

- Lapisan token (`src/app/globals.css`, `tailwind.config.ts`): mendefinisikan CSS Variables semantik untuk Light Mode dan Dark Mode (`--bg-canvas`, `--bg-sidebar`, `--bg-surface`, `--text-primary`, `--border-subtle`, `--accent-primary`, serta token `status-*` dan `priority-*`).
- Lapisan primitives (`src/components/ui/`): 20 komponen dasar berbasis Radix UI, termasuk `DatePickerInput` dan `MultiSelectPopover`.
- Lapisan shared operasional (`src/components/shared/`): 13 berkas komponen padat operasional (`AfceBudgetBar`, `AttachmentPreview`, `AvatarGroup`, `AvatarPickerDialog`, `CompactTable`, `CurrencyText`, `EmptyState`, `PriorityFlag`, `SlideOverDrawer`, `StatusPill`, `ThemeToggle`, `ThemedToaster`, dan `index.ts`).
- Lapisan kolaborasi dan pelaporan: editor komentar Tiptap (`src/components/comments/*` dengan `DocumentSuggestionPopover`, `MentionSuggestionPopover`, dan `CommentContent`), pusat notifikasi (`src/components/notifications/notification-center.tsx`), serta pratinjau deck slide 16:9 (`src/components/reports/weekly-slide-preview.tsx`).
- Pola kerangka halaman: sidebar kiri hierarkis (`240px`, submenu lipat `Laporan` dan `Master Data`), Topbar global (`48px`), View-Switcher bar (`44px`), baris daftar padat (`38px`), loading skeleton per rute (`loading.tsx`), dan `SlideOverDrawer` detail.
