# Architecture - Arsitektur WM-Toolkit

## High-Level
```
[Browser] <-> [Next.js (Vercel)] <-> [PostgreSQL]
                     |
                     +--> [Cloudflare R2 / Google Drive API]
                     +--> [Vercel Cron] -> notifikasi/reminder
```

## Stack
| Layer | Teknologi |
|---|---|
| Frontend | Next.js 15 App Router, React 19, TypeScript 5.7, Tailwind CSS, Radix UI + Semantic Design Tokens (`docs/DESIGN.md`) |
| Backend | Server Actions + API Routes |
| Database | PostgreSQL (Neon) |
| ORM | Prisma 7 (`@prisma/adapter-pg`) |
| Auth | NextAuth v5 (Credentials, sesi JWT 8 jam) |
| File | Cloudflare R2 (default) + Google Drive API (hybrid) |
| Deploy & CI | Vercel + GitHub Actions CI (`typecheck`, `lint`, `test`, `build`) |
| Cron | Vercel Cron (`/api/cron/check-deadlines`) |

## Pola
- Monolith Next.js
- Server Components (read awal) + Server Actions (mutasi tervalidasi Zod & RBAC)
- Penguncian baris transaksi (`SELECT ... FOR UPDATE`) pada approval AFCE, penerimaan barang (GR), pencatatan progres fisik, dan revisi jadwal
- Penyegaran state klien anti-balapan (`refreshSeqRef`) & sinkronisasi multi-tab via `BroadcastChannel`
- Audit log immutable (hanya tampil penuh untuk Admin)
- Optimasi bundel via `next/dynamic` pada komponen grafik Recharts (`PortfolioCharts`, `SCurveChart`) dan `UnifiedGantt`

## Keamanan & Kontrol Akses
- **Fail-Closed PT/Company Scoping:** Akun non-Admin hanya dapat melihat dan mengakses proyek serta berkas untuk PT/Perusahaan yang ditugaskan di `User.assignedCompanyIds`.
- **Isolasi Kepemilikan PIC:** PIC hanya dapat mengubah, mengarsipkan, memulihkan, menutup, dan memutasi dokumen pada proyek miliknya sendiri (`picId` / fallback `createdById`).
- **Keamanan API & Berkas:** Validasi ekstensi-MIME + magic bytes, sanitasi URL aman (`https://` atau `/api/files/...`), otorisasi unduhan berkas per PT proyek, Security Headers global di `next.config.ts`, serta proteksi CSV Formula Injection & XML control char pada modul ekspor.

## Alur Data Utama (Dua Cabang setelah AFCE)
```
AFCE approved
   |-- Jalur Barang:
   |     PR -> Evaluasi Vendor -> PO (1:N) -> Serah Terima Barang (GR & BAST)
   |
   +-- Jalur Jasa:
         USPK -> Evaluasi Teknis -> SPK (1:1) -> Pelaksanaan Proyek (progress & PHO/FHO)
```
Satu proyek bisa menjalankan kedua jalur sekaligus.

## Notifikasi
Cron harian cek proyek terlambat & deadline -> buat notifikasi (endpoint dilindungi `CRON_SECRET` dengan `timingSafeEqual` di sisi server dan batas eksekusi manual UI khusus `ADMIN`).

## Arsitektur Frontend & Design System
Seluruh lapisan antarmuka mengacu pada `docs/DESIGN.md` dan `AGENTS.md` dengan pemisahan ketat antara presentasi UI dan logic bisnis:
- **Token Layer (`src/app/globals.css`, `tailwind.config.ts`)**: Menyediakan CSS Variables semantik untuk Light Mode dan Dark Mode (`--bg-canvas`, `--bg-sidebar`, `--bg-surface`, `--text-primary`, `--border-subtle`, `--accent-primary`, serta token `status-*` dan `priority-*`).
- **Primitives Layer (`src/components/ui/`)**: Komponen dasar aksesibel berbasis Radix UI (`Button`, `Input`, `Select`, `Tabs`, `Table`, `Sheet`, `Avatar`, `Dialog`).
- **Shared Operational Layer (`src/components/shared/`)**: Komponen operasional siap pakai bernuansa high-density (`StatusPill`, `PriorityFlag`, `AvatarGroup`, `CompactTable`, `TaskRow`, `TaskGroupHeader`, `SlideOverDrawer`, `ThemeToggle`, `EmptyState`, `CurrencyText`).
- **Shell & View Pattern**: Sidebar kiri hierarkis (`240px`), Topbar global (`48px`), View-Switcher bar (`44px`), baris daftar padat (`38px`), loading skeleton per rute (`loading.tsx`), dan Slide-Over Drawer detail.
- **Isolasi Logic**: Lapisan frontend hanya mengonsumsi data dari Server Components, Server Actions (`src/server/`), dan API Routes (`src/app/api/`) tanpa mengubah skema database Prisma maupun aturan validasi backend.
