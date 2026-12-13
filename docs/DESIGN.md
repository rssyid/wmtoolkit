# Design System - WM-Toolkit (Single Source of Truth)

Dokumen ini adalah acuan tunggal resmi untuk seluruh desain antarmuka, token warna, tipografi, tata letak, dan komponen UI/UX di **WM-Toolkit** (aplikasi pencatatan dan pemantauan proyek teknis perkebunan kelapa sawit). Seluruh perubahan antarmuka wajib mematuhi spesifikasi ini serta aturan pada [AGENTS.md](../AGENTS.md).

---

## 1. Design Direction & Prinsip Anti-Slop

### Design Read
> Reading this as: High-density Enterprise Technical Operations Workspace untuk tim teknik sipil, pengadaan, dan manajemen perkebunan kelapa sawit (`Admin`, `PIC`, `Approver`, `Viewer`), dalam gaya visual ClickUp-inspired structured density + Estate Engineering Forest precision, dial `ENERGY 1 / RHYTHM 2 / MOTION 1`.

### Dial Visual
- **ENERGY 1 (Tenang & Fungsional):** Fokus pada keterbacaan data operasional, nomor dokumen SAP, anggaran, dan deviasi jadwal tanpa hiasan berlebihan.
- **RHYTHM 2 (Konsisten dengan Variasi Terukur):** Shell navigasi dan pola tabel seragam agar operator cepat memindai baris, diselingi variasi komposisi antara KPI ringkas, view-switcher, daftar padat, dan slide-over drawer.
- **MOTION 1 (Mikro-interaksi Terbatas):** Hanya transisi hover, focus ring, collapse/expand, dan buka-tutup drawer (`<= 150ms`), menghormati `prefers-reduced-motion: reduce`.

### Keputusan Utama & Alasan (R-31)
1. **Arah Referensi (ClickUp Operational Precision):** Mengadopsi kepadatan baris `36px-40px`, status pill kompak, hierarki navigasi kiri (`Workspace -> Space/Area -> List`), top view-switcher bar (`44px`), dan slide-over drawer detail karena operator kebun perlu memindai puluhan proyek, WBS, PR/PO, dan SPK tanpa banyak perpindahan halaman penuh.
2. **Satu Aksen Tunggal Tajam (Forest Emerald):** Mempertahankan identitas teknik sipil perkebunan dengan satu aksen hijau emerald (`#0F7653` pada Light Mode, `#22C58B` pada Dark Mode) yang hanya dipakai pada CTA primer, item navigasi aktif, dan focus ring agar hierarki perhatian tidak terpecah.
3. **Permukaan Netral Tajam & Batas 1px:** Mengganti shadow tebal, gradient dekoratif, dan sudut membulat ekstrem dengan permukaan solid berlapis dan garis batas `1px solid` (`--border-subtle` / `--border-default`) agar kepadatan tinggi tetap rapi dan mudah dipindai.
4. **Tipografi Fungsional (`Plus Jakarta Sans` + `IBM Plex Mono`):** `Plus Jakarta Sans` dipilih karena x-height tinggi dan proporsi geometris bersih untuk label padat Bahasa Indonesia; `IBM Plex Mono` dipakai khusus untuk kode proyek, nomor AFCE, PR, PO, SPK, dan WBS agar karakter `0`/`O` dan `1`/`l` tidak tertukar.
5. **Angka Tabular Wajib (`tabular-nums`):** Seluruh nominal Rupiah, persentase progres, bobot WBS, durasi hari, dan tanggal wajib menggunakan `tabular-nums` agar kolom angka sejajar vertikal.

### Larangan Keras (Anti-Slop)
- **Dilarang** menggunakan gradient dekoratif (terutama biru-ungu/merah muda), glassmorphism berlebihan (`backdrop-blur` di banyak elemen sekaligus), shadow tebal melayang, glow neon, dan sudut pill ekstrem pada card/input/button.
- **Dilarang** menggunakan hardcoded color (seperti `bg-emerald-50`, `text-slate-600`, atau nilai `#hex` langsung) di dalam komponen atau halaman. Semua warna wajib berasal dari Semantic Tokens.
- **Dilarang** menggunakan em-dash, en-dash, atau raw unicode emoji pada seluruh teks UI, label, tooltip, badge, dan dokumentasi. Gunakan ikon SVG dari `lucide-react` atau komponen `StatusPill` / `PriorityFlag`.
- **Dilarang** membuat tombol atau tautan tanpa aksi nyata, serta **wajib** menyertakan state `loading`, `empty`, dan `error` yang informatif pada setiap tampilan data.

---

## 2. Typography & Design Primitives

### A. Typography Scale
- **Font Sans (`--font-sans`):** `"Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, sans-serif`
- **Font Mono (`--font-mono`):** `"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`

| Peran | Token / Kelas | Ukuran / Line Height | Bobot | Catatan |
|---|---|---|---|---|
| Page Title | `text-page-title` | `18px / 24px` | `600` | `tracking-tight`, maks 1 `<h1>` per layar |
| Section Header | `text-section` | `14px / 20px` | `600` | Judul blok, header drawer, grup tabel |
| Group Label | `text-group` | `11px / 16px` | `600` | Uppercase terukur (`tracking-[0.04em]`) untuk header kolom/sidebar |
| Body / Row Cell | `text-body` | `13px / 18px` | `400-500` | Ukuran baku baris tabel 38px & form |
| Compact Meta / Pill | `text-meta` | `12px / 16px` | `500` | Subjudul, metadata tanggal, filter |
| Micro Badge / Count | `text-micro` | `11px / 14px` | `500-600` | Pill status `sm`, count item, keyboard hint |
| ID / Kode Dokumen | `font-mono tabular-nums` | `12px / 16px` | `500` | `PRJ-2026-001`, `AFCE`, `PR`, `PO`, `SPK`, `WBS` |
| Nilai Nominal / KPI | `tabular-nums` | `13px-22px` | `600-700` | Wajib `font-variant-numeric: tabular-nums` |

### B. Spacing Scale (Compact Operational)
Skala dasar kelipatan `4px`:
- `4px` (`gap-1`, `p-1`): Jarak ikon dengan label dalam badge, jarak antar-aksi kecil di baris.
- `8px` (`gap-2`, `p-2`): Padding sel tabel vertikal, jarak antar-kontrol toolbar, jarak antar-item sidebar.
- `12px` (`gap-3`, `p-3`): Padding horizontal sel tabel, gap antar-field form rapat, padding header grup.
- `16px` (`gap-4`, `p-4`): Padding standar panel, body drawer, dan jarak antar-seksi halaman.
- `20px` (`p-5`): Padding kartu ringkasan atau dialog menengah.
- `24px` (`gap-6`, `p-6`): Pemisah antar-blok utama pada halaman analitik/laporan.

### C. Border Radius Scale
- `4px` (`rounded-xs` / `rounded-sm`): `StatusPill`, `PriorityFlag`, tag kode dokumen, indicator item, scrollbar thumb.
- `6px` (`rounded-md`): `Button`, `Input`, `SelectTrigger`, `TabsTrigger`, menu item dropdown/sidebar.
- `8px` (`rounded-lg`): Card panel, `CompactTable` wrapper, `Popover`/`SelectContent`, `Dialog`, `SlideOverDrawer` inner panels.
- `9999px` (`rounded-full`): Khusus `AvatarGroup` (foto/inisial personel) dan dot status 6px.

### D. Elevation & Border Rules
- **Lapisan Datar (Default):** Gunakan kontras latar (`--bg-canvas` vs `--bg-surface`) ditambah `1px solid var(--border-subtle)` atau `var(--border-default)`. Tanpa `box-shadow`.
- **Lapisan Mengambang (Popover / Dropdown / SelectContent):** `bg-surface-elevated`, `1px solid var(--border-default)`, `box-shadow: var(--shadow-elevated)`.
- **Lapisan Slide-Over Drawer / Modal:** `bg-surface-elevated`, `border-l border-line`, `box-shadow: var(--shadow-drawer)`.

### E. Iconography Rules
- Sumber ikon: `lucide-react` (konsisten `strokeWidth={1.75}` untuk garis tajam di ukuran kecil).
- Ukuran baku:
  - `14px` (`w-3.5 h-3.5`): Ikon di dalam `StatusPill`, `PriorityFlag`, baris tabel `38px`, input/select, dan view switcher tab.
  - `16px` (`w-4 h-4`): Ikon tombol standar, item navigasi sidebar, dan aksi toolbar.
  - `18px` (`w-[18px] h-[18px]`): Ikon topbar global dan header drawer/modal.
- Setiap ikon dekoratif atau pendamping teks wajib diberi `aria-hidden="true"`. Tombol ikon tanpa teks wajib memiliki `aria-label`.

### F. Layout Grid Constants
| Token CSS | Nilai | Fungsi |
|---|---|---|
| `--sidebar-width` | `240px` | Lebar sidebar kiri desktop mode terbuka |
| `--sidebar-collapsed-width` | `56px` | Lebar sidebar mode ikon ringkas |
| `--topbar-height` | `48px` | Tinggi bar navigasi global atas |
| `--toolbar-height` | `44px` | Tinggi view-switcher bar & filter toolbar |
| `--row-height` | `38px` | Tinggi target baris compact (rentang `36px-40px`) |

---

## 3. Colors & Semantic Tokens (Light & Dark Mode)

Seluruh pasangan teks dan latar pada tabel di bawah telah diverifikasi memenuhi standar kontras minimum **WCAG AA** (`>= 4.5:1` untuk teks normal, `>= 3.0:1` untuk batas komponen non-teks).

### A. Surface, Text, Brand, & Border Tokens

| CSS Variable | Tailwind Class | Light Mode | Dark Mode | Rasio Kontras Terverifikasi |
|---|---|---|---|---|
| `--bg-canvas` | `bg-canvas` | `#F7F8F9` | `#0F1115` | Latar utama area konten |
| `--bg-sidebar` | `bg-sidebar` | `#F1F3F5` | `#14171D` | Latar navigasi kiri & header tabel |
| `--bg-surface` | `bg-surface` | `#FFFFFF` | `#181C23` | Latar card, baris tabel, input, view bar |
| `--bg-surface-hover` | `hover:bg-surface-hover` | `#F3F5F7` | `#202631` | Hover baris tabel & item menu |
| `--bg-surface-active` | `bg-surface-active` | `#EAECEF` | `#272E3B` | Item terpilih / pressed state |
| `--bg-elevated` | `bg-surface-elevated` | `#FFFFFF` | `#1F242D` | Latar drawer, modal, dropdown |
| `--text-primary` | `text-ink-primary` | `#111827` | `#F3F4F6` | Light 17.74:1 / Dark 15.52:1 (vs surface) |
| `--text-secondary` | `text-ink-secondary` | `#4B5563` | `#B6C0CE` | Light 7.56:1 / Dark 9.29:1 (vs surface) |
| `--text-muted` | `text-ink-muted` | `#596370` | `#94A0B2` | Light 6.10:1 / Dark 6.45:1 (vs surface) |
| `--text-on-accent` | `text-ink-on-accent` | `#FFFFFF` | `#061A12` | Light 5.62:1 / Dark 8.10:1 (vs accent) |
| `--accent-primary` | `bg-brand` / `text-brand` | `#0F7653` | `#22C58B` | Aksen utama tunggal |
| `--accent-primary-hover` | `hover:bg-brand-hover` | `#0B5E42` | `#34D399` | Hover CTA primer |
| `--accent-subtle` | `bg-brand-subtle` | `#E8F5F0` | `#112E24` | Highlight aktif sidebar / selected row |
| `--accent-subtle-text` | `text-brand-subtle-text` | `#0B5E42` | `#6EE7B7` | Light 6.96:1 / Dark 9.57:1 (vs subtle) |
| `--accent-border` | `border-brand-border` | `#A7DFC8` | `#1B5A42` | Batas elemen aksen aktif |
| `--border-subtle` | `border-line-subtle` | `#E5E7EB` | `#242A35` | Pemisah baris tabel (`38px` row) |
| `--border-default` | `border-line` | `#D1D5DB` | `#2F3746` | Batas card, sidebar, topbar, panel |
| `--border-strong` | `border-line-strong` | `#76808F` | `#6B778C` | Light 4.00:1 / Dark 3.78:1 (batas input/control) |
| `--focus-ring` | `ring-[var(--focus-ring)]` | `#0F7653` | `#34D399` | Indikator fokus keyboard `:focus-visible` |

### B. Status Semantic Tokens

| Status Tone | Pemetaan Domain WM-Toolkit | Light (`bg` / `text` / `border` / `dot`) | Dark (`bg` / `text` / `border` / `dot`) | Kontras |
|---|---|---|---|---|
| `neutral` | `PLANNED`, `DRAFT`, `INACTIVE`, `CLOSED` | `#F1F5F9` / `#334155` / `#CBD5E1` / `#64748B` | `#232934` / `#CBD5E1` / `#384152` / `#94A3B8` | 9.45:1 / 9.83:1 |
| `info` | `IN_PROGRESS`, `RELEASED`, `SUBMITTED`, `ORDERED`, `IN_REVIEW` | `#EFF6FF` / `#1D4ED8` / `#BFDBFE` / `#2563EB` | `#172640` / `#93C5FD` / `#264373` / `#60A5FA` | 6.16:1 / 8.39:1 |
| `success` | `COMPLETED`, `APPROVED`, `ACTIVE`, `RECOMMENDED`, `RECEIVED` | `#ECFDF5` / `#0F6A49` / `#A7F3D0` / `#059669` | `#102C22` / `#6EE7B7` / `#1B5A42` / `#34D399` | 6.27:1 / 9.80:1 |
| `warning` | `ON_HOLD`, `PENDING`, `PENDING_APPROVAL`, `PARTIALLY_RECEIVED`, `NEEDS_REVISION` | `#FFF7ED` / `#9A3412` / `#FED7AA` / `#D97706` | `#332114` / `#FDBA74` / `#633D1F` / `#F59E0B` | 6.88:1 / 9.10:1 |
| `danger` | `CANCELLED`, `REJECTED`, `NOT_RECOMMENDED`, `DELAYED`, `CRITICAL` | `#FEF2F2` / `#B91C1C` / `#FECACA` / `#DC2626` | `#36181B` / `#FCA5A5` / `#6E282F` / `#F87171` | 5.91:1 / 8.49:1 |

### C. Priority Semantic Tokens

| Level | Label Baku (ID) | Light (`bg` / `text` / `border` / `icon`) | Dark (`bg` / `text` / `border` / `icon`) |
|---|---|---|---|
| `urgent` | `Kritis` | `#FEF2F2` / `#B91C1C` / `#FECACA` / `#DC2626` | `#36181B` / `#FCA5A5` / `#6E282F` / `#F87171` |
| `high` | `Tinggi` | `#FFF7ED` / `#9A3412` / `#FED7AA` / `#D97706` | `#332114` / `#FDBA74` / `#633D1F` / `#F59E0B` |
| `normal` | `Normal` | `#EFF6FF` / `#1D4ED8` / `#BFDBFE` / `#2563EB` | `#172640` / `#93C5FD` / `#264373` / `#60A5FA` |
| `low` | `Rendah` | `#F1F5F9` / `#334155` / `#CBD5E1` / `#64748B` | `#232934` / `#CBD5E1` / `#384152` / `#94A3B8` |

---

## 4. Arsitektur Navigasi & Pola Tampilan Operasional

### A. Hierarki Shell (`240px` Sidebar + `48px` Topbar + `44px` View Bar)
1. **Sidebar Kiri (`240px` terbuka, `56px` collapsed, Sheet drawer di mobile):**
   - Struktur hierarki bergaya ClickUp disesuaikan dengan domain kebun sawit:
     - **Workspace:** Identitas organisasi (`WM-Toolkit` / `Estate Eng. Ops`).
     - **Spaces (Grup Utama):**
       - *Operasional Utama*: `Dashboard` (`/dashboard`), `Notifikasi & EWS` (`/notifications`), `Laporan` dengan 4 submenu (`/reports?tab=portfolio`, `/reports?tab=wm-summary`, `/reports?tab=weekly-outlook`, `/reports?tab=weekly-matrix`).
       - *Portofolio Proyek (Space -> List)*: `Semua Proyek` (`/workspace`), `Buat Proyek Baru` (`/workspace/new`), serta daftar proyek aktif atau sub-halaman proyek terpilih (`Ringkasan`, `Otorisasi AFCE`, `Pengadaan Barang & Jasa`, `Pelaksanaan & Kurva-S`).
       - *Tata Kelola & Master Data (Admin)*: `Hub Master Data` (`/master-data`) beserta 10 sub-modul (`/master-data/locations`, `/materials`, `/suppliers`, `/approval-matrix`, `/rbac`, `/users`, `/project-categories`, `/project-types`, `/procurement-types`, `/reporting-calendar`).
       - *Sistem*: `Panduan PIC` (`/guide`), `Pengaturan` (`/settings`).
   - Penanda menu aktif memakai kombinasi latar `--accent-subtle`, teks `--accent-subtle-text` font `600`, dan indikator tepi aksen aktif yang tetap terlihat saat sidebar menciut ke mode ikon (`56px`).
2. **Topbar Global (`48px`):**
   - Kiri: Tombol collapse/menu (`aria-expanded`), breadcrumb lokasi & konteks proyek aktif.
   - Kanan: Tombol Global Search (`Ctrl+K`), dropdown notifikasi EWS, `ThemeToggle`, dan menu profil pengguna.
3. **Top View-Switcher Bar (`44px`):**
   - Menggunakan komponen `TabsList variant="view-switcher"` untuk berpindah tampilan di dalam satu konteks tanpa memuat ulang shell:
     - Pada `/dashboard`: `Ringkasan`, `Linimasa Gantt`, `Jejak Audit`.
     - Pada `/workspace`: `Daftar (List)`, `Papan Status (Board)`, `Linimasa (Timeline)`.
     - Pada `/workspace/[projectId]`: `Ringkasan`, `Otorisasi AFCE`, `Pengadaan (Barang/Jasa)`, `Pelaksanaan & Progres`.
     - Pada `/reports`: `Portofolio dan anggaran`, `Ringkasan proyek WM`, `Laporan mingguan`, `Matriks progres mingguan`.
     - Pada `/settings`: 5 sub-tab terkelompok (`Profil Pengguna`, `Keamanan & Akses`, `Tampilan & Antarmuka`, `Notifikasi & Peringatan`, `Pemeliharaan Sistem` khusus Admin).
4. **Compact List Row (`36px-40px`, target `38px`) & Slide-Over Drawer:**
   - Baris tabel/tugas menampilkan informasi penentu keputusan lebih awal: Kode Monospace (`PRJ-2026-001`), Nama Tugas/Proyek, `StatusPill`, `PriorityFlag`, `AvatarGroup` PIC/Approver, nilai anggaran/progres `tabular-nums`, dan menu aksi kontekstual.
   - Klik baris membuka `SlideOverDrawer` di sisi kanan untuk inspeksi detail cepat, pencatatan komentar/berkas, atau riwayat audit tanpa meninggalkan daftar.

---

## 5. Spesifikasi Shared Components (Fase 1)

Seluruh komponen di bawah menggunakan 100% Semantic Tokens (zero hardcoded color), mendukung keyboard navigation (`Tab`, `Enter`, `Space`, `Escape`), dan berfungsi penuh di Light maupun Dark Mode.

1. **`Button` (`src/components/ui/button.tsx`)**
   - Varian: `default` (brand accent), `outline` (`border-line-strong`), `secondary`, `ghost`, `destructive`, `link`.
   - Ukuran: `xs` (`h-7`), `sm` (`h-7`), `default` (`h-8`), `lg` (`h-9`), `icon` (`h-8 w-8`), `icon-sm` (`h-7 w-7`).
   - Props tambahan: `isLoading?: boolean` (menampilkan spinner `Loader2`, men-disable klik, menjaga lebar stabil).
2. **`StatusPill` (`src/components/shared/status-pill.tsx`)**
   - Memetakan status mentah dari database (`PLANNED`, `IN_PROGRESS`, `APPROVED`, `REJECTED`, `PARTIALLY RECEIVED`, dll.) secara otomatis melalui `resolveStatusMeta` ke label Bahasa Indonesia dan token warna `status-{tone}`.
   - Props: `status?: string`, `tone?: StatusTone`, `label?: string`, `size?: "sm" | "md"`, `showDot?: boolean`.
3. **`PriorityFlag` (`src/components/shared/priority-flag.tsx`)**
   - Menampilkan tingkat prioritas / urgensi EWS atau pekerjaan (`urgent` / Kritis, `high` / Tinggi, `normal` / Normal, `low` / Rendah) dengan ikon `Flag` 14px dan token `priority-{level}`.
   - Mendukung varian `inline` (untuk baris tabel 38px) dan `pill` (untuk header drawer), serta mode `showLabel={false}` dengan `aria-label` lengkap.
4. **`AvatarGroup` (`src/components/shared/avatar-group.tsx`)**
   - Menampilkan tumpukan avatar PIC/approver/evaluator maksimal `max` (default `3`) dengan chip `+N` overflow dan daftar nama pada `title` serta `aria-label`.
   - Ukuran: `xs` (`24px`), `sm` (`28px`), `md` (`32px`). Gambar menggunakan `width`/`height` eksplisit dan fallback inisial memakai `bg-brand-subtle`.
5. **`CompactTable`, `TaskRow`, & `TaskGroupHeader` (`src/components/shared/compact-table.tsx`)**
   - `TaskGroupHeader`: header grup collapsible dengan `aria-expanded`, `StatusPill` opsional, dan penghitung jumlah item `tabular-nums`.
   - `TaskRow`: baris list bergaya ClickUp tinggi `38px` (`min-h-[38px]`) dengan slot `code`, `title`, `status`, `priority`, `assignees`, `meta`, dan `actions`. Mendukung klik dan aktivasi keyboard `Enter`/`Space`.
   - `CompactTable<T>`: tabel generik dengan density `compact` (`38px`) dan `comfortable` (`44px`), sticky header, sorting header, serta state bawaan lengkap untuk `isLoading`, `error` (dengan tombol Coba Lagi), dan `emptyState` (R-27).
6. **`Tabs` & View Switcher (`src/components/ui/tabs.tsx`)**
   - Varian `default` (segmented compact) dan `view-switcher` (bar horizontal `44px` dengan garis bawah aktif `2px` warna `--accent-primary`).
7. **`Input` (`src/components/ui/input.tsx`) & `Select` (`src/components/ui/select.tsx`)**
   - Tinggi standar compact `h-8` (`32px`), border `--border-strong` (`>= 3:1` kontras), state `error` dengan border danger dan `aria-invalid`, serta dropdown `SelectContent` memakai `--bg-elevated` dan `--shadow-elevated`.
8. **`SlideOverDrawer` (`src/components/shared/slide-over-drawer.tsx`)**
   - Berbasis `@radix-ui/react-dialog`: overlay scrim solid-transparan, panel kanan lebar `sm` (`420px`), `md` (`520px`), atau `lg` (`680px`), header sticky dengan kode monospace + status + tombol tutup (`Escape`), body scrollable, dan footer sticky opsional.
9. **`ThemeToggle` (`src/components/shared/theme-toggle.tsx`)**
   - Pengalih Light / Dark Mode berbasis `next-themes` dengan guard `mounted`, tersedia dalam 3 varian: `icon` (untuk topbar), `segmented` (untuk halaman Settings), dan `labeled`.
10. **Komponen Input & Visualisasi Standar Tambahan**
    - `DatePickerInput` (`src/components/ui/date-picker-input.tsx`): Pemilih kalender interaktif berbahasa Indonesia untuk seluruh input tanggal.
    - `MultiSelectPopover` (`src/components/ui/multi-select-popover.tsx`) & `SearchableSelect` (`src/components/ui/searchable-select.tsx`): Kontrol pilihan multi-PT, multi-lokasi, dan pencarian cepat.
    - `Timeline` (`src/components/ui/timeline.tsx`): Digunakan pada vertical milestone timeline otorisasi AFCE (`AFCEStepper`).
    - `AfceBudgetBar`, `AttachmentPreview`, `AvatarPickerDialog`, `EmptyState`, `CurrencyText` (`src/components/shared/`) serta modul shared Master Data (`src/components/master-data/`).

---

## 6. Rencana Migrasi Halaman (Fase 2) & Gate Pengiriman

### Peta Migrasi Halaman (Tanpa Mengubah Logic Bisnis/API)
- **`/dashboard`:** Konversi menjadi shell dengan view-switcher 3 tab (`Ringkasan`, `Linimasa Gantt`, `Audit Log`), KPI ringkas 1 baris tanpa memakan area above-the-fold berlebih, dan tabel aksi EWS/AFCE memakai `CompactTable`.
- **`/workspace`:** Gunakan view-switcher (`List`, `Board`, `Timeline`), `TaskGroupHeader` per status proyek, baris `38px` (`TaskRow` / `CompactTable`), dan klik proyek bisa membuka preview cepat di `SlideOverDrawer` atau masuk ke halaman detail.
- **`/workspace/[projectId]/*`:** Sticky header compact `44px`, view-switcher 4 hub (`Ringkasan`, `AFCE`, `Pengadaan`, `Pelaksanaan`), dan `CollaborationDrawer` menggunakan `SlideOverDrawer`.
- **`/master-data/*`, `/reports`, `/notifications`, `/settings`, `/login`:** Seluruhnya bermigrasi menggunakan Semantic Tokens, `CompactTable`, `Input`, `Select`, `Button`, dan `StatusPill`.

### Checklist Delivery Gate Anti-Slop (Wajib Lulus Sebelum Rilis)
- **Hard Gate:** Bebas em-dash/emoji (R-02, R-04), responsif mobile tanpa overflow horizontal & tap target >= 44px di mobile (R-03), semua data nyata atau placeholder eksplisit (R-17, R-38), kontras WCAG AA >= 4.5:1 / >= 3:1 (R-25), seluruh kontrol bekerja (R-26), state empty/loading/error lengkap (R-27), navigasi keyboard + `:focus-visible` (R-32), Light & Dark Mode teruji keduanya (R-34), semantik HTML & `cursor: pointer` benar (R-39).
- **Quality Locks:** Maksimal 2-3 warna inti + 1 aksen (R-29), radius konsisten `4px`/`6px`/`8px` (R-11), CTA spesifik operasional kebun sawit (R-15), dan seluruh keputusan visual dapat dijelaskan dalam satu baris (R-31).

### Status Penyelesaian Migrasi Fase 2
- **Modul 1 (App Shell & Navigasi Global):** Selesai dan terverifikasi (`src/components/layout/`, sidebar collapsible, sticky topbar `48px`, `Ctrl+K`, `ThemeToggle`).
- **Modul 2 (Dashboard, Laporan, Notifikasi):** Selesai dan terverifikasi (`/dashboard` 3-tab view-switcher, KPI ringkas, pipeline Barang vs Jasa, `CompactTable`, `/reports`, `/notifications`).
- **Modul 3 (Workspace Portofolio Proyek):** Selesai dan terverifikasi (`/workspace` view-switcher `Daftar`/`Papan`/`Linimasa`, `TaskGroupHeader`, `TaskRow` / `CompactTable`, `SlideOverDrawer`).
- **Modul 4 (Detail Proyek & Form Baru):** Selesai dan terverifikasi (`/workspace/[projectId]/*` 4 hub + `/workspace/new`, `SlideOverDrawer`, `CompactTable`, kurva-S token CSS vars).
- **Modul 5 (Master Data, Pengaturan, Panduan, Login & Error):** Selesai dan terverifikasi (`/master-data/*`, `/settings`, `/guide`, `/login`, `/error`, `/global-error`, `/not-found`).
- **Pembaruan UI Lanjutan (Desember 2026):** Redesign halaman `/login` dengan kartu editorial ilustrasi lahan gambut, perombakan menyeluruh `/settings` menjadi 5 sub-tab terkelompok, peningkatan komponen shared seluruh halaman `/master-data/*` (termasuk 4 tab Lokasi dan `/master-data/reporting-calendar`), tampilan `Laporan mingguan` dan `Matriks progres mingguan` (`?tab=weekly-matrix`) + filter Multi-PT di `/reports`, serta `ApprovalSheetDownloadButton` dan timeline vertikal AFCE scrollable dengan `Salin Gambar`.
- **Gate Pengiriman:** Seluruh kode aplikasi `src/` teraudit 0 hardcoded Tailwind palette colors, 0 `#hex`/`rgb()`, 0 `backdrop-blur`, 0 em-dash/en-dash, 0 emoji Unicode UI, lulus `pnpm run build` serta `pnpm exec tsc --noEmit`, dan terverifikasi di browser Light Mode & Dark Mode (Desktop & Mobile).
