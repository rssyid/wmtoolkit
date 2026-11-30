# Architecture - Arsitektur WM-Toolkit

## High-Level
```
[Browser] <-> [Next.js (Vercel)] <-> [PostgreSQL]
                     |
                     +--> [Google Drive API]
                     +--> [Vercel Cron] -> notifikasi/reminder
```

## Stack
| Layer | Teknologi |
|---|---|
| Frontend | Next.js 15 App Router, TypeScript, Tailwind CSS, Radix UI + Semantic Design Tokens (`docs/DESIGN.md`) |
| Backend | Server Actions + API Routes |
| Database | PostgreSQL (Neon/Supabase) |
| ORM | Prisma |
| Auth | NextAuth (Credentials) |
| File | Google Drive API |
| Deploy | Vercel + GitHub Actions |
| Cron | Vercel Cron |

## Pola
- Monolith Next.js
- Server Components (read) + Server Actions (mutasi)
- Zod validasi
- Audit log immutable

## Alur Data Utama (Dua Cabang setelah AFCE)
```
AFCE approved
   ├── Jalur Barang:
   │     PR → Evaluasi Vendor → PO (1:N) → Serah Terima Barang
   │
   └── Jalur Jasa:
         USPK → Evaluasi Teknis → SPK (1:1) → Pelaksanaan Proyek (progress)
```
Satu proyek bisa menjalankan kedua jalur sekaligus.

## Notifikasi
Cron harian cek proyek terlambat & deadline → buat notifikasi.

## Arsitektur Frontend & Design System
Seluruh lapisan antarmuka mengacu pada `docs/DESIGN.md` dan `AGENTS.md` dengan pemisahan ketat antara presentasi UI dan logic bisnis:
- **Token Layer (`src/app/globals.css`, `tailwind.config.ts`)**: Menyediakan CSS Variables semantik untuk Light Mode dan Dark Mode (`--bg-canvas`, `--bg-sidebar`, `--bg-surface`, `--text-primary`, `--border-subtle`, `--accent-primary`, serta token `status-*` dan `priority-*`).
- **Primitives Layer (`src/components/ui/`)**: Komponen dasar aksesibel berbasis Radix UI (`Button`, `Input`, `Select`, `Tabs`, `Table`, `Sheet`, `Avatar`, `Dialog`).
- **Shared Operational Layer (`src/components/shared/`)**: Komponen operasional siap pakai bernuansa high-density (`StatusPill`, `PriorityFlag`, `AvatarGroup`, `CompactTable`, `TaskRow`, `TaskGroupHeader`, `SlideOverDrawer`, `ThemeToggle`, `EmptyState`, `CurrencyText`).
- **Shell & View Pattern**: Sidebar kiri hierarkis (`240px`), Topbar global (`48px`), View-Switcher bar (`44px`), baris daftar padat (`38px`), dan Slide-Over Drawer detail.
- **Isolasi Logic**: Lapisan frontend hanya mengonsumsi data dari Server Components, Server Actions (`src/server/`), dan API Routes (`src/app/api/`) tanpa mengubah skema database Prisma maupun aturan validasi backend.
