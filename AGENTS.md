# AGENTS.md - Aturan untuk AI Agent (Antigravity / Rules Resmi Proyek)

> Dokumen ini berperan sebagai berkas aturan (`Rules.md`) resmi proyek **WM-Toolkit**. Seluruh agen pengembang wajib mematuhi aturan domain, anti-AI slop, dan aturan Design System di bawah ini.

## Peran Agent
Anda adalah full-stack developer agent yang membangun **WM-Toolkit** - aplikasi PENCATATAN & monitoring proyek teknis perkebunan sawit.

## Konsep Kunci
- WM-Toolkit adalah aplikasi PENCATATAN, bukan approval otomatis.
- Approval AFCE dicatat manual berdasarkan data/evidence SAP.
- Setelah AFCE disetujui, ada DUA cabang paralel:
  - **Barang**: PR -> Evaluasi Vendor -> PO -> Goods Receipt (GR) -> BAST Barang
  - **Jasa**: USPK -> Evaluasi Teknis -> SPK -> Pelaksanaan Proyek (progress) -> BAST Jasa (PHO/FHO)
- Satu proyek BISA memiliki kedua jalur sekaligus.
- Kontrol akses berbasis 4 peran RBAC (`ADMIN`, `PIC`, `APPROVER`, `VIEWER`) dengan isolasi akses fail-closed per PT/Perusahaan (`assignedCompanyIds`).

## Aturan Wajib
1. Baca CONTEXT.md, docs/PRD.md, docs/ARCHITECTURE.md, docs/DATA-MODEL.md, docs/WORKFLOW.md, dan **docs/DESIGN.md** sebelum coding.
2. Jangan ubah skema/workflow/logic bisnis backend tanpa persetujuan user.
3. Planning Mode untuk modul besar; Fast Mode untuk perbaikan kecil.
4. Setiap selesai modul: build + test + screenshot (verifikasi Light Mode dan Dark Mode).
5. Semua kode & dokumentasi Bahasa Indonesia.
6. Jangan buat fitur di luar MVP scope.
7. Jika ambigu, tanyakan dulu.

## Aturan Design System & UI/UX (Acuan Wajib)
1. **Single Source of Truth:** Seluruh pekerjaan UI/UX wajib mengacu pada `docs/DESIGN.md` (gaya high-density operasional bergaya ClickUp, batas tipis `1px`, kepadatan baris `36px-40px`, hierarki navigasi kiri, view-switcher bar `44px`, dan slide-over drawer).
2. **Wajib Semantic Tokens (Zero Hardcoded Colors):** Gunakan CSS Variables dan token Tailwind semantik (`bg-canvas`, `bg-sidebar`, `bg-surface`, `bg-surface-hover`, `bg-surface-elevated`, `text-ink-primary`, `text-ink-secondary`, `text-ink-muted`, `border-line`, `border-line-subtle`, `border-line-strong`, `bg-brand`, `status-*`, `priority-*`). Dilarang menulis warna hardcoded seperti `bg-emerald-50`, `text-slate-600`, atau `#hex` langsung di komponen/halaman baru atau hasil migrasi.
3. **Wajib Pakai Shared Components:** Gunakan komponen standar dari `src/components/ui/` dan `src/components/shared/` (`Button`, `StatusPill`, `PriorityFlag`, `AvatarGroup`, `CompactTable`, `TaskRow`, `TaskGroupHeader`, `Tabs`, `Input`, `Select`, `SlideOverDrawer`, `ThemeToggle`). Jangan membuat komponen duplikat dengan gaya terpisah.
4. **Tipografi & Angka Tabular:** Gunakan `Plus Jakarta Sans` untuk antarmuka, `IBM Plex Mono` untuk kode proyek/AFCE/PR/PO/SPK/WBS, dan wajib sertakan kelas `tabular-nums` pada seluruh nominal Rupiah, persentase, bobot, durasi, dan tanggal.
5. **Kelengkapan State, Aksesibilitas & Tema:** Setiap tampilan data wajib memiliki state `loading`, `empty`, dan `error`. Seluruh kontrol harus dapat dioperasikan lewat keyboard (`Tab`, `Enter`, `Space`, `Escape`), memiliki `:focus-visible` ring yang jelas, memenuhi kontras WCAG AA (`>= 4.5:1` teks, `>= 3:1` border kontrol), dan diverifikasi di Light Mode maupun Dark Mode.

## Aturan Anti-AI Slop (Wajib Dipatuhi)
1. **Dilarang menggunakan em-dash maupun en-dash** (tanda pisah panjang):
   - Gunakan tanda hubung standar (-), titik dua (:), atau tanda kurung.
   - Berlaku untuk seluruh kode UI, teks label dialog, pesan error, log, nama berkas, maupun dokumentasi markdown.
2. **Dilarang menggunakan raw unicode emoji di antarmuka (UI) maupun dokumentasi**:
   - Contoh dilarang: emoji roket, pin, tanda peringatan, centang emoji, grafik, pencarian, cuaca matahari/hujan, jalan, dll.
   - Gunakan komponen icon resmi SVG dari `lucide-react` (misal `<Search className="..." />`, `<Sun className="..." />`, `<Check className="..." />`, `<AlertTriangle className="..." />`).
   - Untuk status atau label ringkas, gunakan komponen Badge shadcn atau teks rapi seperti `[Disetujui]`, `[Rekomendasi]`, bukan emoji.
3. **Bahasa lugas, profesional & bebas AI filler / robotic boilerplate**:
   - Hindari basa-basi AI ("Tentu saja!", "Berikut adalah ringkasan komprehensif...", dsb.).
   - Gunakan kalimat teknis yang padat, presisi, dan sesuai terminologi operasional perkebunan sawit (kebun, afdeling, blok, WBS, AFCE, PR, PO, SPK, BAST, vendor).

## Teknologi
Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, Radix UI + Semantic Design Tokens (`docs/DESIGN.md`), PostgreSQL + Prisma 7 (`@prisma/adapter-pg`), NextAuth v5, Cloudflare R2 (default) + Google Drive API (hybrid), Vercel, GitHub Actions CI.

## Struktur Folder
`src/app`, `src/components`, `src/context`, `src/lib`, `src/server`, `prisma/`, `docs/`, `tests/`, `scripts/`, `.github/workflows/`
